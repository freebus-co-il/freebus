import type { RailJourney } from '@/api/rail-types';
import { daysBetweenYmd, israelYmd } from '@/lib/israel-time';

/** Time chips per route: the next train, and two more to plan by. */
export const TRAIN_CHIPS = 3;

/** Trains asked for per route: twice the chips, because two journeys can
 *  leave at the same minute (the same train, changing differently) and only
 *  one chip shows per time. */
export const TRAINS_REQUESTED = TRAIN_CHIPS * 2;

/** Better of two journeys leaving together: the one that arrives first, and
 *  on a tie the one with fewer changes. */
function better(a: RailJourney, b: RailJourney): RailJourney {
  const arrivalA = new Date(a.arrivalTime).getTime();
  const arrivalB = new Date(b.arrivalTime).getTime();
  if (arrivalA !== arrivalB) return arrivalA < arrivalB ? a : b;
  return b.transfers < a.transfers ? b : a;
}

/** One journey per departure time, in departure order: a chip is a time to
 *  be on the platform, and two chips saying "10:17" offer no choice. */
export function distinctDepartures(journeys: readonly RailJourney[]): RailJourney[] {
  const byTime = new Map<number, RailJourney>();
  for (const journey of journeys) {
    const time = new Date(journey.departureTime).getTime();
    const kept = byTime.get(time);
    byTime.set(time, kept === undefined ? journey : better(kept, journey));
  }
  return [...byTime.entries()].sort(([a], [b]) => a - b).map(([, journey]) => journey);
}

/** The Israel date a train leaves on: the day the timetable opens on for it. */
export function departureYmd(journey: RailJourney): string {
  return israelYmd(new Date(journey.departureTime));
}

/** Calendar days in Israel from `now` to the train's departure: 23:50 to
 *  00:10 is one day, the way a rider says "tomorrow". */
export function daysUntilDeparture(journey: RailJourney, now: Date): number {
  return daysBetweenYmd(israelYmd(now), departureYmd(journey));
}

export type TrainChips = {
  journeys: RailJourney[];
  /** The first train is not today: the rest of today has no trains, so the
   *  one chip shows the next day with trains. */
  laterDay: boolean;
};

/**
 * The trains the chips show, one per departure time (`distinctDepartures`).
 * A train that has already left is dropped, so cached data kept through an
 * outage never offers one. The chips stay on one day: today's trains, or, when today has none left, only the first train of
 * the next day with any (a Saturday night opens on Sunday morning).
 */
export function chipJourneys(journeys: readonly RailJourney[], now: Date): TrainChips {
  const upcoming = distinctDepartures(journeys).filter((journey) => new Date(journey.departureTime).getTime() >= now.getTime());
  const first = upcoming[0];
  if (first === undefined) return { journeys: [], laterDay: false };
  if (daysUntilDeparture(first, now) > 0) return { journeys: [first], laterDay: true };
  return {
    journeys: upcoming.filter((journey) => daysUntilDeparture(journey, now) === 0).slice(0, TRAIN_CHIPS),
    laterDay: false,
  };
}
