import type { RailJourney } from '@/api/rail-types';

/** A change shorter than this gets the "Tight change" warning (PM 4). */
export const TIGHT_CHANGE_SECONDS = 5 * 60;

/** "Arrives first" looks at the trains leaving within this window (PM 4). */
export const ARRIVES_FIRST_WINDOW_MS = 30 * 60_000;

/** A delay is shown from one whole minute. */
const DELAY_SHOWN_SECONDS = 60;

const ms = (iso: string) => new Date(iso).getTime();

/** Seconds between arriving on one train and leaving on the next, per change. */
export function changeWaits(journey: RailJourney): number[] {
  const waits: number[] = [];
  for (let i = 1; i < journey.legs.length; i++) {
    waits.push((ms(journey.legs[i]!.from.departureTime) - ms(journey.legs[i - 1]!.to.arrivalTime)) / 1000);
  }
  return waits;
}

export function hasTightChange(journey: RailJourney): boolean {
  return changeWaits(journey).some((wait) => wait < TIGHT_CHANGE_SECONDS);
}

/** The station of each change, in order. */
export function changeStations(journey: RailJourney): string[] {
  return journey.legs.slice(0, -1).map((leg) => leg.to.name);
}

/** The largest whole-minute delay of any leg, or null when none is known or
 *  it is under a minute. Realtime is null on every leg today. */
export function delayMinutes(journey: RailJourney): number | null {
  let worst: number | null = null;
  for (const leg of journey.legs) {
    const delay = leg.realtime?.delaySeconds ?? null;
    if (delay !== null && delay >= DELAY_SHOWN_SECONDS && (worst === null || delay > worst)) worst = delay;
  }
  return worst === null ? null : Math.round(worst / 60);
}

/**
 * The id of the train to tag "Arrives first": among those leaving within the
 * window from `fromMs`, the one arriving earliest, when it is not also the
 * first of them to leave. Null when the first to leave arrives first anyway.
 */
export function arrivesFirstId(journeys: readonly RailJourney[], fromMs: number): string | null {
  const inWindow = journeys.filter((j) => ms(j.departureTime) >= fromMs && ms(j.departureTime) < fromMs + ARRIVES_FIRST_WINDOW_MS);
  if (inWindow.length < 2) return null;
  const firstOut = inWindow.reduce((a, b) => (ms(b.departureTime) < ms(a.departureTime) ? b : a));
  const firstIn = inWindow.reduce((a, b) => (ms(b.arrivalTime) < ms(a.arrivalTime) ? b : a));
  return ms(firstIn.arrivalTime) < ms(firstOut.arrivalTime) ? firstIn.id : null;
}

export type AnchorQuery = {
  mode: 'departAfter' | 'arriveBy';
  /** The rider's chosen time on this day, or null for "now" / "any time". */
  timeMs: number | null;
  /** A specific departure to land on (a widget chip), or null. */
  focusMs: number | null;
  isToday: boolean;
  nowMs: number;
};

export type Anchor = { index: number; arriveBy: boolean };

/**
 * The row the day's list opens at (PM 1): a chosen departure; the last train
 * arriving by T; the first leaving at or after T, or after now today; the
 * first of the day otherwise. When everything has already left, the last row,
 * so the rider lands by the "no more trains" note rather than at dawn.
 */
export function anchorFor(journeys: readonly RailJourney[], q: AnchorQuery): Anchor | null {
  if (journeys.length === 0) return null;
  const firstFrom = (t: number) => {
    const index = journeys.findIndex((j) => ms(j.departureTime) >= t);
    return { index: index < 0 ? journeys.length - 1 : index, arriveBy: false };
  };
  if (q.focusMs !== null) return firstFrom(q.focusMs);
  if (q.timeMs !== null && q.mode === 'arriveBy') {
    let index = -1;
    journeys.forEach((j, i) => {
      if (ms(j.arrivalTime) <= q.timeMs!) index = i;
    });
    return index < 0 ? { index: 0, arriveBy: false } : { index, arriveBy: true };
  }
  if (q.timeMs !== null) return firstFrom(q.timeMs);
  if (q.isToday) return firstFrom(q.nowMs);
  return { index: 0, arriveBy: false };
}
