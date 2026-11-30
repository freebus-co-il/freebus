import { DateTime } from "luxon";
import type { TimetableIndex } from "../../transit/index.js";
import type { DayContext } from "../../transit/raptor.js";
import { activeServiceIds, baseEpochOfYmd, type CalendarRow } from "../../transit/calendar.js";
import type { RailNetwork } from "./network.js";

/** The service dates a window touches, as YYYYMMDD, oldest first. */
export function serviceDatesFor(startEpoch: number, endEpoch: number, tz: string): number[] {
  // One date before the window's first: a trip of the previous service day
  // runs past midnight (GTFS times above 24:00), into the window.
  let day = DateTime.fromSeconds(startEpoch, { zone: tz }).startOf("day").minus({ days: 1 });
  const last = DateTime.fromSeconds(endEpoch, { zone: tz }).startOf("day");
  const out: number[] = [];
  while (day <= last) {
    out.push(day.year * 10000 + day.month * 100 + day.day);
    day = day.plus({ days: 1 });
  }
  return out;
}

/**
 * One `DayContext` per date, with `activeTrip` filled for rail trips only:
 * the scan never reads a bus trip, so marking the other ~260k is wasted work.
 * Calendar as the feed states it, with no holiday correction (see the root
 * AGENTS.md on `calendar_dates.txt`).
 */
export function railDays(
  ix: TimetableIndex, net: RailNetwork, calendar: readonly CalendarRow[],
  dates: readonly number[], tz: string,
): DayContext[] {
  return dates.map((dateYmd) => {
    const active = activeServiceIds(calendar, dateYmd, tz);
    const activeTrip = new Uint8Array(ix.nTrips);
    for (const t of net.railTrips) {
      const s = ix.tripServiceIdx[t]!;
      if (s >= 0 && active.has(ix.serviceIds[s]!)) activeTrip[t] = 1;
    }
    return { dateYmd, baseEpoch: baseEpochOfYmd(dateYmd, tz), activeTrip };
  });
}
