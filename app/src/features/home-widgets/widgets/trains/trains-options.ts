import type { TrainPair } from '@/features/trains/train-pairs';

/** How many routes the widget can show. Four fits a commute both ways for
 *  two places; past that it is a timetable, one tap away on its last row. */
export const MAX_TRAIN_ROWS = 4;

export type TrainRowCount = 1 | 2 | 3 | 4;

export const TRAIN_ROW_COUNTS: readonly TrainRowCount[] = [1, 2, 3, 4];

/** How many saved routes the widget shows. */
export type TrainsWidgetOptions = {
  rows: TrainRowCount;
};

export const DEFAULT_TRAINS_OPTIONS: TrainsWidgetOptions = { rows: MAX_TRAIN_ROWS };

/** Read defensively like every other preference: a value it cannot read
 *  keeps its default. Fields older builds stored are ignored. */
export function parseTrainsOptions(raw: unknown): TrainsWidgetOptions {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const rows = TRAIN_ROW_COUNTS.find((count) => count === stored.rows) ?? DEFAULT_TRAINS_OPTIONS.rows;
  return { rows };
}

/** The editor row's summary: how many routes the widget shows. */
export function trainsSummary(options: TrainsWidgetOptions): { key: string; values: { count: number } } {
  return { key: 'trains.optionsSummary', values: { count: options.rows } };
}

/**
 * The routes the widget lists: only the ones the rider starred, in the order
 * they were saved, up to the row count. Recent searches never appear: the
 * widget is the rider's own shortcuts, and each direction is its own route.
 */
export function shownPairs(saved: readonly TrainPair[], options: TrainsWidgetOptions): TrainPair[] {
  return saved.slice(0, options.rows);
}
