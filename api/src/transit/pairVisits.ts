import type { TimetableIndex } from "./index.js";

/** One pattern that serves `fromIdx` and then `toIdx`, with the positions. */
export interface PairVisit {
  pattern: number;
  fromPos: number;
  toPos: number;
}

/**
 * Every (pattern, boarding position, alighting position) that rides from
 * `fromIdx` to `toIdx` in that order. Shared by `/segments` (`findSegments`)
 * and `/rail/timetable` (`rail/timetable/scan.ts`).
 *
 * Each visit of `fromIdx` is its own candidate, because a loop pattern can
 * call at the same stop twice. A visit pairs with the nearest later visit of
 * `toIdx` in the same pattern: never an earlier one, and never a farther one
 * when a nearer one exists. A pattern with no such pair contributes nothing.
 */
export function pairVisits(ix: TimetableIndex, fromIdx: number, toIdx: number): PairVisit[] {
  const out: PairVisit[] = [];
  // Entries of `ix.stopPatterns`/`stopPatternPos` for the FROM stop, one per
  // (pattern, visit) pair.
  const visitsStart = ix.stopPatternOffset[fromIdx]!;
  const visitsEnd = ix.stopPatternOffset[fromIdx + 1]!;

  for (let i = visitsStart; i < visitsEnd; i++) {
    const pattern = ix.stopPatterns[i]!;
    const fromPos = ix.stopPatternPos[i]!;
    const patStopFrom = ix.patternStopOffset[pattern]!;
    const patLen = ix.patternStopOffset[pattern + 1]! - patStopFrom;

    for (let j = fromPos + 1; j < patLen; j++) {
      if (ix.patternStops[patStopFrom + j]! === toIdx) {
        out.push({ pattern, fromPos, toPos: j });
        break;
      }
    }
  }
  return out;
}

/**
 * The first slot of `pattern`'s `ix.patternTrips` range whose departure at
 * `pos` is at or after `targetSeconds` (service-day seconds), or the range's
 * end when none is. A binary search: valid because a pattern's trips are
 * ordered at every stop (see `PatternSet.patternTrips`). The slot it returns
 * may hold a trip that does not run today; callers skip inactive trips.
 */
export function firstSlotAtOrAfter(
  ix: TimetableIndex, pattern: number, pos: number, targetSeconds: number,
): number {
  let lo = ix.patternTripOffset[pattern]!;
  let hi = ix.patternTripOffset[pattern + 1]!;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const trip = ix.patternTrips[mid]!;
    const dep = ix.departureTime[ix.tripTimeOffset[trip]! + pos]!;
    if (dep >= targetSeconds) hi = mid; else lo = mid + 1;
  }
  return lo;
}
