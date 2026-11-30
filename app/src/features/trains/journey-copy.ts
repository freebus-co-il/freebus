import type { TFunction } from 'i18next';

import type { RailJourney } from '@/api/rail-types';
import { formatIsraelClockTime } from '@/lib/format';
import { formatHeadsign, LEAVE_COUNTDOWN_MAX_MINUTES, leaveState, minutesUntil } from '@/features/results/itinerary-facts';

import { changeStations, delayMinutes, hasTightChange } from './journey-facts';

/** The app's separator between facts on one line (see `run/[tripId].tsx`). */
export const FACTS_SEPARATOR = ' · ';

/** A journey's length in one style throughout: "58 min", "1 h", "1 h 19 min". */
export function formatTrainDuration(t: TFunction, seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('units.minutes', { value: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? t('trains.durationHours', { hours }) : t('trains.durationHoursMinutes', { hours, minutes: rest });
}

/** A train time, on Israel's clock (see `formatIsraelClockTime`). */
export const formatTrainTime = formatIsraelClockTime;

/** "Direct", "Change at Lod", or "2 changes". */
export function changesText(t: TFunction, journey: RailJourney): string {
  const stations = changeStations(journey);
  if (stations.length === 0) return t('trains.direct');
  if (stations.length === 1) return t('trains.changeAt', { station: stations[0] });
  return t('trains.changes', { count: stations.length });
}

/** Line 2 of a row: changes, the first train's number, where it is going. */
export function journeyFacts(t: TFunction, journey: RailJourney): string[] {
  const first = journey.legs[0];
  const parts = [changesText(t, journey)];
  if (first?.trainNumber) parts.push(t('trains.trainNumber', { number: first.trainNumber }));
  if (first?.headsign) parts.push(t('trains.towards', { station: formatHeadsign(first.headsign) }));
  return parts;
}

/** Minutes since a train left, while that is still worth saying (up to the
 *  countdown ceiling); null for one still to come or long gone. */
export function minutesSinceLeft(journey: RailJourney, now: Date): number | null {
  const ago = -minutesUntil(journey.departureTime, now);
  return ago >= 1 && ago <= LEAVE_COUNTDOWN_MAX_MINUTES ? ago : null;
}

/** The end of line 2: "in 9 min", "Leaving now", or "Left 3 min ago". */
export function countdownText(t: TFunction, journey: RailJourney, now: Date): { text: string; past: boolean } | null {
  const state = leaveState(journey.departureTime, now);
  if (state.kind === 'countdown') return { text: t('trains.inMinutes', { count: state.minutes }), past: false };
  if (state.kind === 'now') return { text: t('trains.leavingNow'), past: false };
  if (state.kind === 'departed') {
    const ago = minutesSinceLeft(journey, now);
    return ago === null ? null : { text: t('trains.leftAgo', { count: ago }), past: true };
  }
  return null;
}

export type RowTags = { arrivesFirst: boolean; lastInTime: string | null };

/** The one sentence a screen reader hears for a row (design spec 2.8). */
export function journeyRowLabel(t: TFunction, journey: RailJourney, now: Date, past: boolean, tags: RowTags): string {
  const dep = formatTrainTime(journey.departureTime);
  const arr = formatTrainTime(journey.arrivalTime);
  const parts: string[] = [];
  const delay = delayMinutes(journey);
  if (delay !== null) parts.push(t('trains.a11yDelayed', { count: delay }));
  if (past) {
    const ago = minutesSinceLeft(journey, now);
    if (ago !== null) parts.push(t('trains.a11yDepartedAgo', { count: ago }));
    parts.push(t('trains.a11yDepartedArrived', { dep, arr }));
  } else {
    parts.push(t('trains.a11yDepartArrive', { dep, arr }));
  }
  parts.push(formatTrainDuration(t, journey.durationSeconds));
  const [changes, ...rest] = journeyFacts(t, journey);
  parts.push(hasTightChange(journey) ? `${changes}, ${t('trains.tightChange')}` : changes!);
  parts.push(...rest);
  const state = leaveState(journey.departureTime, now);
  if (!past && state.kind === 'countdown') parts.push(t('trains.a11yLeavesIn', { count: state.minutes }));
  if (!past && state.kind === 'now') parts.push(t('trains.leavingNow'));
  if (tags.arrivesFirst) parts.push(t('trains.arrivesFirst'));
  if (tags.lastInTime !== null) parts.push(t('trains.lastInTime', { time: tags.lastInTime }));
  return parts.join(', ');
}
