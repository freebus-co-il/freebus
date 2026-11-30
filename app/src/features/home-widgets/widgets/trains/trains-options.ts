import { pairKey, type TrainPair } from '@/features/trains/train-pairs';

/** How many routes the widget can show: past three it is a timetable, and
 *  the timetable is one tap away on its last row. */
export const MAX_TRAIN_ROWS = 3;

export type TrainRowCount = 1 | 2 | 3;

export const TRAIN_ROW_COUNTS: readonly TrainRowCount[] = [1, 2, 3];

/**
 * How many routes the widget shows, and whether recent searches may fill the
 * rows the saved routes leave empty.
 */
export type TrainsWidgetOptions = {
  rows: TrainRowCount;
  includeRecent: boolean;
};

export const DEFAULT_TRAINS_OPTIONS: TrainsWidgetOptions = { rows: MAX_TRAIN_ROWS, includeRecent: true };

/** Read defensively like every other preference: a field it cannot read
 *  keeps its default, so one bad field does not reset the other. */
export function parseTrainsOptions(raw: unknown): TrainsWidgetOptions {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const rows = TRAIN_ROW_COUNTS.find((count) => count === stored.rows) ?? DEFAULT_TRAINS_OPTIONS.rows;
  const includeRecent = typeof stored.includeRecent === 'boolean' ? stored.includeRecent : DEFAULT_TRAINS_OPTIONS.includeRecent;
  return { rows, includeRecent };
}

/** The editor row's summary: how many routes the widget shows. */
export function trainsSummary(options: TrainsWidgetOptions): { key: string; values: { count: number } } {
  return { key: 'trains.optionsSummary', values: { count: options.rows } };
}

export type ShownPair = { pair: TrainPair; saved: boolean };

/**
 * The routes the widget lists: saved ones first, because the rider chose
 * them, then recent searches (when allowed) that are not already saved, up to
 * the row count. A recent search of a saved route in the other direction is
 * the same route (`pairKey`), so it is not listed twice.
 */
export function shownPairs(
  saved: readonly TrainPair[],
  recent: readonly TrainPair[],
  options: TrainsWidgetOptions,
): ShownPair[] {
  const seen = new Set<string>();
  const shown: ShownPair[] = [];
  const add = (pair: TrainPair, isSaved: boolean) => {
    const key = pairKey(pair);
    if (shown.length >= options.rows || seen.has(key)) return;
    seen.add(key);
    shown.push({ pair, saved: isSaved });
  };
  for (const pair of saved) add(pair, true);
  if (options.includeRecent) for (const pair of recent) add(pair, false);
  return shown;
}
