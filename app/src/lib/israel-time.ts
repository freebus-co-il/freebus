/**
 * Israel's wall clock, whatever zone the phone is set to.
 *
 * The rail timetable is a day in Israel: "Monday's trains" start at 00:00
 * Jerusalem time, and the offset changes with summer time (+02:00 / +03:00).
 * A tourist's phone on another zone must still ask for the same day.
 */

const ZONE = 'Asia/Jerusalem';
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

let wallFormat: Intl.DateTimeFormat | null | undefined;

/** Undefined until first use; null where the engine has no zone data, and
 *  the phone's own zone stands in. */
function formatter(): Intl.DateTimeFormat | null {
  if (wallFormat !== undefined) return wallFormat;
  try {
    wallFormat = new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    wallFormat = null;
  }
  return wallFormat;
}

type Wall = { y: number; m: number; d: number; hh: number; mm: number };

function wallOf(instant: Date): Wall {
  const f = formatter();
  if (f === null) {
    return { y: instant.getFullYear(), m: instant.getMonth() + 1, d: instant.getDate(), hh: instant.getHours(), mm: instant.getMinutes() };
  }
  const parts: Record<string, number> = {};
  for (const part of f.formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return { y: parts.year!, m: parts.month!, d: parts.day!, hh: parts.hour! % 24, mm: parts.minute! };
}

/** Israel's offset from UTC at an instant, in minutes. */
function offsetMinutesAt(instantMs: number): number {
  const w = wallOf(new Date(instantMs));
  const wallMs = Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm);
  return Math.round((wallMs - Math.floor(instantMs / MINUTE_MS) * MINUTE_MS) / MINUTE_MS);
}

const pad = (n: number) => String(n).padStart(2, '0');

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** Today's (or `instant`'s) date in Israel, `YYYY-MM-DD`. */
export function israelYmd(instant: Date = new Date()): string {
  const w = wallOf(instant);
  return `${w.y}-${pad(w.m)}-${pad(w.d)}`;
}

/** Minutes since midnight on Israel's clock at `instant`. */
export function israelMinutesOfDay(instant: Date = new Date()): number {
  const w = wallOf(instant);
  return w.hh * 60 + w.mm;
}

/** The ISO instant of an Israel wall time, e.g. `2026-11-30T00:00:00+02:00`. */
export function israelIso(ymd: string, minutesOfDay = 0): string {
  const { y, m, d } = parseYmd(ymd);
  const hh = Math.floor(minutesOfDay / 60);
  const mm = minutesOfDay % 60;
  const wallMs = Date.UTC(y, m - 1, d, hh, mm);
  // Twice: the first guess can sit on the far side of a summer-time switch.
  let offset = offsetMinutesAt(wallMs - 2 * 60 * MINUTE_MS);
  offset = offsetMinutesAt(wallMs - offset * MINUTE_MS);
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return `${ymd}T${pad(hh)}:${pad(mm)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** A calendar date `days` away (negative for earlier). */
export function addDaysYmd(ymd: string, days: number): string {
  const { y, m, d } = parseYmd(ymd);
  const date = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Whole days from `a` to `b`. */
export function daysBetweenYmd(a: string, b: string): number {
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / DAY_MS);
}

/** Whether a string is a real `YYYY-MM-DD` date. */
export function isYmd(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return addDaysYmd(value, 0) === value;
}
