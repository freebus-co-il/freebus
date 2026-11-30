import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveFixture, shutdown, type FixtureServer } from "../../testing/planServer.js";
import { RAIL_SQL } from "../../testing/railFixture.js";
import { railDirect, railNetworkOf, type RailNetwork } from "./network.js";
import type { TimetableIndex } from "../../transit/index.js";

let server: FixtureServer;
let ix: TimetableIndex;
let net: RailNetwork;
const idx = (id: string): number => ix.stopIdToIdx.get(id)!;

before(async () => {
  server = await serveFixture({ prefix: "rail-network", sql: RAIL_SQL });
  ix = server.index.current()!;
  net = railNetworkOf(ix, server.app.routeTypeByIdx);
});
after(async () => { await shutdown(server); });

// Rail stops: fixture stations 9001..9005 plus the shared fixture's rail
// stops 1000 and 4000; 1000 is also served by bus line R1, 2000 only by buses.
test("stations are exactly the stops a rail pattern calls at", () => {
  const ids = Array.from(net.stations, (s) => ix.stopIds[s]!).sort();
  assert.deepEqual(ids, ["1000", "4000", "9001", "9002", "9003", "9004", "9005"]);
  assert.equal(net.stationOf[idx("2000")], -1);
});

// Line 1 runs A, B, C; nothing runs C to A, and A to E needs two changes.
test("direct reachability follows pattern order", () => {
  assert.equal(railDirect(net, idx("9001"), idx("9003")), true);
  assert.equal(railDirect(net, idx("9003"), idx("9001")), false);
  assert.equal(railDirect(net, idx("9001"), idx("9005")), false);
  assert.equal(railDirect(net, idx("2000"), idx("9003")), false);
});

test("the network is built once per index", () => {
  assert.equal(railNetworkOf(ix, server.app.routeTypeByIdx), net);
});
