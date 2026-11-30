import { israelMinutesOfDay, israelYmd, isYmd } from '@/lib/israel-time';

import type { TrainSearch } from './train-search-context';

/** The `/trains` route's params, as expo-router hands them over. */
export type TrainRouteParams = {
  from?: string | string[];
  to?: string | string[];
  date?: string | string[];
  at?: string | string[];
  mode?: string | string[];
};

const one = (value: string | string[] | undefined): string | undefined =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/**
 * A search from a link (`freebus://trains?from&to&date&at&mode`), a widget
 * chip or a station screen. `at` is a departure to open the list at; with
 * `mode=arriveBy` it is the time to arrive by instead. `date` defaults to the
 * day of `at`, then to today. A link naming one station twice keeps From and
 * clears To, so the To picker opens (design spec 6.3). Station names are left
 * empty for the caller to fill from what it knows.
 */
export function searchFromParams(params: TrainRouteParams, now: Date = new Date()): TrainSearch {
  const fromId = one(params.from);
  let toId = one(params.to);
  if (toId === fromId) toId = undefined;

  const atRaw = one(params.at);
  const at = atRaw !== undefined && !Number.isNaN(new Date(atRaw).getTime()) ? new Date(atRaw) : null;
  const dateRaw = one(params.date);
  const dateYmd = isYmd(dateRaw) ? dateRaw : at !== null ? israelYmd(at) : israelYmd(now);
  const modeRaw = one(params.mode);
  const arriveBy = modeRaw === 'arriveBy' || modeRaw === 'arrive';

  return {
    from: fromId === undefined ? null : { id: fromId, name: '' },
    to: toId === undefined ? null : { id: toId, name: '' },
    dateYmd,
    timeMinutes: at !== null && arriveBy ? israelMinutesOfDay(at) : null,
    mode: arriveBy && at !== null ? 'arriveBy' : 'departAfter',
    focusIso: at !== null && !arriveBy ? at.toISOString() : null,
  };
}

/** Whether a route was opened with anything to search, rather than bare. */
export function hasSearchParams(params: TrainRouteParams): boolean {
  return one(params.from) !== undefined || one(params.to) !== undefined;
}
