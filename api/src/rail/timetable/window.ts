import { DateTime } from "luxon";
import type { RawJourney } from "./types.js";

/** How far from a `departAfter`/`arriveBy` anchor a timetable looks. */
export const RAIL_HORIZON_SECONDS = 24 * 3600;

/**
 * Which journeys a request lists, in epoch seconds:
 * - `departure`: departing in [start, end), the first `results` taken;
 * - `arrival`: arriving in (start, end], the last `results` taken.
 */
export interface RailWindow {
  by: "departure" | "arrival";
  start: number;
  end: number;
}

export function departAfterWindow(t: number): RailWindow {
  return { by: "departure", start: t, end: t + RAIL_HORIZON_SECONDS };
}

export function arriveByWindow(t: number): RailWindow {
  return { by: "arrival", start: t - RAIL_HORIZON_SECONDS, end: t };
}

/**
 * `date=YYYY-MM-DD`: every journey departing from that date's local midnight
 * to the next one, in `tz`. Not midnight plus 24 h: a DST day is 23 or 25
 * hours long, and a fixed 24 h either spills into the next day or drops the
 * last hour of this one.
 */
export function serviceDateWindow(dateYmd: number, tz: string): RailWindow {
  const day = DateTime.fromObject(
    { year: Math.floor(dateYmd / 10000), month: Math.floor(dateYmd / 100) % 100, day: dateYmd % 100 },
    { zone: tz },
  ).startOf("day");
  return { by: "departure", start: day.toSeconds(), end: day.plus({ days: 1 }).toSeconds() };
}

/** `YYYY-MM-DD` as YYYYMMDD, or null when it is not a real calendar date. */
export function parseDateParam(raw: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m === null) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!DateTime.fromObject({ year, month, day }).isValid) return null;
  return year * 10000 + month * 100 + day;
}

export function inWindow(w: RailWindow, j: RawJourney): boolean {
  return w.by === "departure"
    ? j.departEpoch >= w.start && j.departEpoch < w.end
    : j.arrivalEpoch > w.start && j.arrivalEpoch <= w.end;
}
