import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveFixture, shutdown, type FixtureServer } from "../testing/planServer.js";
import { RAIL_SQL } from "../testing/railFixture.js";
import type { RailJourney, RailStation, RailTimetable } from "../rail/timetable/types.js";

// Stations from `testing/railFixture.ts`.
const A = "9001";
const C = "9003";
const D = "9004";
const E = "9005";

let server: FixtureServer;
before(async () => { server = await serveFixture({ prefix: "rail", sql: RAIL_SQL }); });
after(async () => { await shutdown(server); });

async function timetable(query: string): Promise<RailTimetable> {
  const res = await server.app.inject({ url: `/rail/timetable?${query}` });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as RailTimetable;
}

async function status(query: string): Promise<{ statusCode: number; code: string }> {
  const res = await server.app.inject({ url: `/rail/timetable?${query}` });
  return { statusCode: res.statusCode, code: (res.json() as { code: string }).code };
}

const ids = (journeys: RailJourney[]): string[] => journeys.map((j) => j.id);
const at = (iso: string): string => encodeURIComponent(iso);

// Rail stops: the five fixture stations plus the shared fixture's two rail
// stops (1000 "Central Station" and the untranslated platform 4000). Bus-only
// stop 2000 and parent station 3000 are not rail stations.
test("stations lists rail stops only, translated and sorted by name in lang", async () => {
  const res = await server.app.inject({ url: "/rail/stations?lang=en" });
  assert.equal(res.statusCode, 200);
  const { stations } = res.json() as { stations: RailStation[] };
  assert.deepEqual(stations.map((s) => s.name), [
    "Alon", "Binyamina", "Carmel", "Central Station", "Dimona", "Eilat", "תחנת השלום/רציף 1",
  ]);
  assert.deepEqual(stations[0], { stopId: A, name: "Alon", lat: 32.1, lon: 34.8 });
});

// Monday 2026-08-24: Line 1 leaves A at 08:00, 08:30, 09:00, 09:30 and 25:10.
test("direct results are ordered by departure and cut to results", async () => {
  const body = await timetable(`from=${A}&to=${C}&departAfter=${at("2026-08-24T07:00:00+03:00")}&results=2&lang=en`);
  assert.deepEqual(ids(body.journeys), ["RT301@20260824", "RT302@20260824"]);
  const [first] = body.journeys;
  assert.equal(first!.departureTime, "2026-08-24T08:00:00+03:00");
  assert.equal(first!.arrivalTime, "2026-08-24T08:20:00+03:00");
  assert.equal(first!.durationSeconds, 1200);
  assert.equal(first!.transfers, 0);
  assert.deepEqual(first!.legs[0], {
    tripId: "RT301", trainNumber: "301", headsign: "Carmel",
    from: { stopId: A, name: "Alon", arrivalTime: "2026-08-24T08:00:00+03:00", departureTime: "2026-08-24T08:00:00+03:00" },
    to: { stopId: C, name: "Carmel", arrivalTime: "2026-08-24T08:20:00+03:00", departureTime: "2026-08-24T08:20:00+03:00" },
    stops: [{ stopId: "9002", name: "Binyamina", arrivalTime: "2026-08-24T08:10:00+03:00", departureTime: "2026-08-24T08:10:00+03:00" }],
    durationSeconds: 1200,
    realtime: null,
  });
  assert.equal(body.from.name, "Alon");
  assert.equal(body.to.stopId, C);
});

// The 08:30 reaches C at 08:50 and Line 2 leaves at 08:52: 2 minutes, below
// the 3 minute margin. So nothing leaves A on Monday after 08:00, and the
// first journey is Tuesday's 07:55 slow train.
test("a connection under the transfer margin is not offered", async () => {
  const body = await timetable(`from=${A}&to=${D}&departAfter=${at("2026-08-24T08:01:00+03:00")}`);
  assert.equal(body.journeys[0]!.departureTime, "2026-08-25T07:55:00+03:00");
  assert.ok(body.journeys.every((j) => !j.id.includes("RT312")));
});

// A to E is Line 1 08:00, Line 2 08:24 (4 min), Line 3 08:45 (5 min).
test("a two-transfer journey is found, and excluded by maxTransfers=1", async () => {
  const query = `from=${A}&to=${E}&departAfter=${at("2026-08-24T07:00:00+03:00")}`;
  const two = await timetable(query);
  assert.deepEqual(ids(two.journeys), ["RT301+RT311+RT321@20260824"]);
  assert.equal(two.journeys[0]!.transfers, 2);
  assert.equal(two.journeys[0]!.arrivalTime, "2026-08-24T09:00:00+03:00");
  const one = await timetable(`${query}&maxTransfers=1`);
  assert.deepEqual(one.journeys, []);
});

// A to D on Monday: RL5 07:50 -> 09:35 is beaten by RL4 07:55 -> 09:30 (later,
// earlier, no more changes). RL4 itself survives the faster 08:00 -> 08:40
// with one change, because it has none.
test("Pareto keeps a slow direct train and drops a dominated one", async () => {
  const body = await timetable(`from=${A}&to=${D}&departAfter=${at("2026-08-24T07:00:00+03:00")}&results=2`);
  assert.deepEqual(ids(body.journeys), ["RT331@20260824", "RT301+RT311@20260824"]);
});

// Arrivals at C up to Monday 09:25: 08:20, 08:50, 09:20 (and Sunday's).
test("arriveBy takes the last results by arrival, ascending", async () => {
  const body = await timetable(`from=${A}&to=${C}&arriveBy=${at("2026-08-24T09:25:00+03:00")}&results=2`);
  assert.deepEqual(ids(body.journeys), ["RT302@20260824", "RT303@20260824"]);
});

// RT305 runs at 25:10 on Monday's service day: Tuesday 01:10.
test("a past-midnight trip belongs to the previous service day", async () => {
  const body = await timetable(`from=${A}&to=${C}&departAfter=${at("2026-08-25T01:00:00+03:00")}&results=1`);
  assert.deepEqual(ids(body.journeys), ["RT305@20260824"]);
  assert.equal(body.journeys[0]!.departureTime, "2026-08-25T01:10:00+03:00");
});

// Saturday 2026-08-29: S1 does not run; only the SR_SAT 12:00 does, and the
// 24 h horizon ends before Sunday's first train.
test("Saturday follows the calendar", async () => {
  const body = await timetable(`from=${A}&to=${C}&departAfter=${at("2026-08-29T06:00:00+03:00")}`);
  assert.deepEqual(ids(body.journeys), ["RT306@20260829"]);
});

test("from === to is 400 before either id is resolved", async () => {
  assert.deepEqual(await status("from=NOPE&to=NOPE"), { statusCode: 400, code: "bad_request" });
});

test("more than one of date, departAfter and arriveBy is 400", async () => {
  const dep = `departAfter=${at("2026-08-24T07:00:00+03:00")}`;
  const arr = `arriveBy=${at("2026-08-24T09:00:00+03:00")}`;
  for (const both of [`${dep}&${arr}`, `date=2026-08-24&${dep}`, `date=2026-08-24&${arr}`]) {
    assert.deepEqual(await status(`from=${A}&to=${C}&${both}`), { statusCode: 400, code: "bad_request" });
  }
});

test("a date that is not YYYY-MM-DD or not a real day is 400", async () => {
  for (const date of ["2026-8-24", "2026-02-30", "24/08/2026"]) {
    assert.deepEqual(await status(`from=${A}&to=${C}&date=${date}`), { statusCode: 400, code: "bad_request" });
  }
});

test("a date outside the feed is 422", async () => {
  assert.deepEqual(await status(`from=${A}&to=${C}&date=2026-12-01`), {
    statusCode: 422, code: "date_outside_service_window",
  });
});

// Monday 2026-08-24, midnight to midnight: Sunday's 24:20 (RT352) and 25:10
// (RT305) leave on Monday at 00:20 and 01:10, then Monday's own runs. Monday's
// own 24:20 and 25:10 leave on Tuesday, outside the day.
test("date lists every journey departing on that local day", async () => {
  const body = await timetable(`from=${A}&to=${C}&date=2026-08-24&results=150`);
  assert.deepEqual(ids(body.journeys), [
    "RT352@20260823", "RT305@20260823",
    "RT301@20260824", "RT302@20260824", "RT303@20260824", "RT304@20260824",
    "RT371@20260824", "RT372+RT371@20260824",
  ]);
  assert.equal(body.journeys[0]!.departureTime, "2026-08-24T00:20:00+03:00");
});

// 2026-10-25 is 25 hours long. Saturday's 24:30 leaves at 00:30+03:00 and
// Sunday's 23:30 at 23:30+02:00, 24 h 59 min after midnight; the day's 24:30
// is Monday. A fixed 24 h from midnight ends at 23:00+02:00 and loses the
// 23:30.
test("date covers a 25 hour DST day, where midnight plus 24 h does not", async () => {
  const day = await timetable(`from=${A}&to=${C}&date=2026-10-25`);
  assert.deepEqual(ids(day.journeys), ["RT361@20261024", "RT362@20261025"]);
  assert.equal(day.journeys[0]!.departureTime, "2026-10-25T00:30:00+03:00");
  assert.equal(day.journeys[1]!.departureTime, "2026-10-25T23:30:00+02:00");
  const fixed = await timetable(`from=${A}&to=${C}&departAfter=${at("2026-10-25T00:00:00+03:00")}&results=150`);
  assert.deepEqual(ids(fixed.journeys), ["RT361@20261024"]);
});

// RT351 leaves A at 23:50 and reaches B at 24:00. From B, RT352 (24:10) rides
// back through A, and RT305 (25:20) left A itself at 25:10, after 23:50: a
// rider would board either at A instead. Both directs leave on Tuesday,
// outside Monday's window, so Pareto cannot see them; the rule drops RT351's
// journeys outright.
test("a journey whose later train called at the origin is not offered", async () => {
  const body = await timetable(`from=${A}&to=${C}&date=2026-08-24&results=150`);
  assert.ok(body.journeys.every((j) => !j.id.startsWith("RT351")), ids(body.journeys).join());
  for (const j of body.journeys) {
    const calls = j.legs.flatMap((l) => [l.from, ...l.stops, l.to]).map((c) => c.stopId);
    assert.equal(calls.filter((id) => id === A).length, 1, j.id);
  }
});

// RL8's local leaves A at 13:00 and reaches C at 13:50; RL9's express leaves
// at 13:05 and meets it at B (13:15, local 13:30). The local called at A
// before the rider left, so leaving 5 minutes later for the same arrival is
// a real option and stays.
test("meeting a train the rider overtook is kept", async () => {
  const body = await timetable(`from=${A}&to=${C}&departAfter=${at("2026-08-24T12:30:00+03:00")}&results=2`);
  assert.deepEqual(ids(body.journeys), ["RT371@20260824", "RT372+RT371@20260824"]);
});

test("an unsupported lang is 400", async () => {
  assert.deepEqual(await status(`from=${A}&to=${C}&lang=fr`), { statusCode: 400, code: "bad_request" });
});

test("results accepts 1..150 and maxTransfers 0..2", async () => {
  const base = `from=${A}&to=${C}&departAfter=${at("2026-08-24T07:00:00+03:00")}`;
  assert.equal((await status(`${base}&results=150`)).statusCode, 200);
  assert.equal((await status(`${base}&results=151`)).statusCode, 400);
  assert.equal((await status(`${base}&results=0`)).statusCode, 400);
  assert.equal((await status(`${base}&maxTransfers=3`)).statusCode, 400);
});

test("an unknown stop id is 404", async () => {
  assert.deepEqual(await status(`from=NOPE&to=${C}`), { statusCode: 404, code: "not_found" });
});

// Stop 2000 exists but only buses call there.
test("a bus stop is 404", async () => {
  assert.deepEqual(await status(`from=2000&to=${C}`), { statusCode: 404, code: "not_found" });
});

// The fixture's calendar ends 2026-10-25 (SR_DST).
test("a date outside the feed is 422 with the service window", async () => {
  const res = await server.app.inject({
    url: `/rail/timetable?from=${A}&to=${C}&departAfter=${at("2026-12-01T08:00:00+02:00")}`,
  });
  assert.equal(res.statusCode, 422);
  const body = res.json() as { code: string; details: { serviceWindow: { start: number; end: number } } };
  assert.equal(body.code, "date_outside_service_window");
  assert.deepEqual(body.details.serviceWindow, { start: 20260821, end: 20261025 });
});

test("both routes are a retryable 503 before the index is built", async () => {
  const cold = await serveFixture({ prefix: "rail-cold", sql: RAIL_SQL, build: false });
  try {
    for (const url of ["/rail/stations", `/rail/timetable?from=${A}&to=${C}`]) {
      const res = await cold.app.inject({ url });
      assert.equal(res.statusCode, 503);
      assert.equal((res.json() as { code: string }).code, "index_not_ready");
    }
  } finally { await shutdown(cold); }
});
