import type { TimetableIndex } from "../../transit/index.js";
import type { CalendarRow } from "../../transit/calendar.js";
import type { RailNetwork } from "./network.js";
import { railDays, serviceDatesFor } from "./days.js";
import { RAIL_TRANSFER_MAX_SECONDS, scanJourneys } from "./scan.js";
import { cachedScan, railCacheKey } from "./cache.js";
import { selectJourneys } from "./select.js";
import type { RailWindow } from "./window.js";
import type { RawJourney } from "./types.js";

export interface RailQuery {
  ix: TimetableIndex;
  net: RailNetwork;
  calendar: readonly CalendarRow[];
  tz: string;
  fromIdx: number;
  toIdx: number;
  window: RailWindow;
  results: number;
  maxTransfers: number;
}

/**
 * The journeys `/rail/timetable` answers with, before shaping: the service
 * dates the window touches decide the scan (cached per pair and dates,
 * so the app's whole-day list and its widget share one), then the request's
 * own window, Pareto front and `results` pick from it.
 */
export function findRailJourneys(q: RailQuery): RawJourney[] {
  const dates = serviceDatesFor(q.window.start, q.window.end, q.tz);
  const all = cachedScan(q.ix, railCacheKey(q.fromIdx, q.toIdx, dates, q.maxTransfers), () =>
    scanJourneys({
      ix: q.ix, net: q.net, days: railDays(q.ix, q.net, q.calendar, dates, q.tz),
      fromIdx: q.fromIdx, toIdx: q.toIdx, maxTransfers: q.maxTransfers,
      maxTransferSeconds: RAIL_TRANSFER_MAX_SECONDS,
    }));
  return selectJourneys(all, q.window, q.results);
}
