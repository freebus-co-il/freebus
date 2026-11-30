import type { TimetableIndex } from "../../transit/index.js";
import type { RealtimeStore } from "../../realtime/store.js";
import { toIso } from "../../transit/calendar.js";
import type { RailLegRealtime, RawLeg } from "./types.js";

const SAME_INSTANCE_SECONDS = 12 * 3600;

/**
 * A leg's live block, or null when realtime is off or the train has no
 * fresh resolved journey. Today every leg is null: neither keyless source
 * carries rail. Same derivation as `realtimeForDeparture` in
 * `routes/departures.ts` (delay against the scheduled arrival at the board
 * station, applied to the scheduled departure), but through
 * `unambiguousPredictionFor`, as `/plan` does, because a leg boards at one
 * specific visit of its station.
 */
export function railLegRealtime(
  realtime: RealtimeStore | null, ix: TimetableIndex, tz: string, leg: RawLeg,
): RailLegRealtime | null {
  if (realtime === null) return null;
  const at = ix.tripTimeOffset[leg.tripIdx]! + leg.boardPos;
  // A timetable lists the same trip id on up to three service days, while
  // the store tracks one running instance per trip. Instances are a day
  // apart, so only the one within half a day of now can be that instance.
  const scheduledDeparture = leg.baseEpoch + ix.departureTime[at]!;
  if (Math.abs(scheduledDeparture - realtime.nowSeconds()) > SAME_INSTANCE_SECONDS) return null;
  if (realtime.journeyFor(leg.tripIdx) === null) return null;

  const stopIdx = ix.patternStops[ix.patternStopOffset[ix.patternOfTrip[leg.tripIdx]!]! + leg.boardPos]!;
  const predicted = realtime.unambiguousPredictionFor(leg.tripIdx, stopIdx);
  const delaySeconds = predicted === null ? null : predicted - (leg.baseEpoch + ix.arrivalTime[at]!);
  return {
    delaySeconds,
    predictedDeparture: delaySeconds === null
      ? null
      : toIso(scheduledDeparture + delaySeconds, tz),
    source: realtime.feedSource,
  };
}
