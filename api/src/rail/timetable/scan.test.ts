import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveFixture, shutdown, type FixtureServer } from "../../testing/planServer.js";
import { RAIL_SQL } from "../../testing/railFixture.js";
import { railNetworkOf } from "./network.js";
import { railDays } from "./days.js";
import { RAIL_TRANSFER_MAX_SECONDS, scanJourneys, type ScanContext } from "./scan.js";
import type { RawJourney } from "./types.js";

const TZ = "Asia/Jerusalem";
let server: FixtureServer;

before(async () => { server = await serveFixture({ prefix: "rail-scan", sql: RAIL_SQL }); });
after(async () => { await shutdown(server); });

/** A scan over Monday 2026-08-24 alone, between two fixture stations. */
function scanMonday(from: string, to: string, overrides: Partial<ScanContext> = {}): RawJourney[] {
  const ix = server.index.current()!;
  const net = railNetworkOf(ix, server.app.routeTypeByIdx);
  return scanJourneys({
    ix, net, days: railDays(ix, net, server.app.calendar, [20260824], TZ),
    fromIdx: ix.stopIdToIdx.get(from)!, toIdx: ix.stopIdToIdx.get(to)!,
    maxTransfers: 2, maxTransferSeconds: RAIL_TRANSFER_MAX_SECONDS, ...overrides,
  });
}

const tripIds = (j: RawJourney): string =>
  j.legs.map((l) => server.index.current()!.tripIds[l.tripIdx]).join("+");

// RT301 reaches C at 08:20; Line 2 leaves at 08:24 (to D 08:40) and 08:52
// (to D 09:08). Both are legal changes, but one boarding keeps only the
// earliest arrival, so RT301+RT312 never becomes a candidate.
test("one boarding yields one journey per transfer count, the earliest arriving", () => {
  const fromRt301 = scanMonday("9001", "9004").filter((j) => tripIds(j).startsWith("RT301"));
  assert.deepEqual(fromRt301.map(tripIds), ["RT301+RT311"]);
  assert.equal(fromRt301[0]!.minSlack, 240);
});

// Monday A to D: RT341 and RT331 direct, RT301+RT311 with one change. RT302
// has none (its change at C is 2 minutes) and no boarding gains from a second
// change. RT341 is beaten by RT331, but Pareto belongs to `select.ts`, per
// request, so the scan still returns it.
test("the scan returns every candidate, unfiltered by Pareto", () => {
  const ids = scanMonday("9001", "9004").map(tripIds).sort();
  assert.deepEqual(ids, ["RT301+RT311", "RT331", "RT341"]);
});

// A to E needs a 5 minute wait at D (RT311 arrives 08:40, RT321 leaves
// 08:45); a 4 minute cap removes the only journey.
test("a wait above maxTransferSeconds is not a connection", () => {
  assert.equal(scanMonday("9001", "9005").length, 1);
  assert.deepEqual(scanMonday("9001", "9005", { maxTransferSeconds: 4 * 60 }), []);
});
