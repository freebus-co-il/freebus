import { serviceWindow, ymdOf, type CalendarRow } from "../transit/calendar.js";
import { ApiError } from "../errors.js";

/**
 * Throws the `422 date_outside_service_window` error (the same shape `/plan`
 * returns) when `at` falls on a date the loaded feed does not cover. The feed
 * holds about a month; saying so beats an empty result that reads as "no
 * service". Takes the calendar per call so a feed swap needs no restart.
 */
export function assertInServiceWindow(calendar: readonly CalendarRow[], at: Date, tz: string): void {
  const window = serviceWindow(calendar);
  const ymd = ymdOf(at, tz);
  if (ymd < window.start || ymd > window.end) {
    throw new ApiError(
      422, "date_outside_service_window",
      `The loaded feed covers ${window.start} to ${window.end}; ${ymd} is outside it.`,
      { details: { serviceWindow: window } },
    );
  }
}
