import { test } from "node:test";
import assert from "node:assert/strict";
import { paretoFront } from "./select.js";
import type { RawJourney } from "./types.js";

/** A journey reduced to what Pareto reads; `tag` rides in `legs[0].tripIdx`. */
function j(tag: number, departEpoch: number, arrivalEpoch: number, transfers: number, minSlack = Infinity): RawJourney {
  return {
    legs: [{ tripIdx: tag, boardPos: 0, alightPos: 1, baseEpoch: 0, dayYmd: 20260824 }],
    departEpoch, arrivalEpoch, transfers, minSlack,
  };
}
const tags = (js: RawJourney[]): number[] => js.map((x) => x.legs[0]!.tripIdx).sort((a, b) => a - b);

// 1 is beaten by 2 (later, earlier, same changes); 3 arrives first but with a
// change, so it beats neither 2 nor the slow direct 4 (it leaves later).
test("dominated journeys go, fewer changes survive a faster journey", () => {
  assert.deepEqual(tags(paretoFront([
    j(1, 100, 900, 0), j(2, 110, 800, 0), j(3, 120, 500, 1), j(4, 200, 1000, 0),
  ])), [2, 3, 4]);
});

// Equal on departure, arrival and changes: one row, the longer change kept.
test("equal journeys collapse to the one with the longest shortest change", () => {
  assert.deepEqual(tags(paretoFront([j(1, 100, 500, 1, 200), j(2, 100, 500, 1, 600)])), [2]);
});
