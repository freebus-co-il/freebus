/** Where each laid-out row of the day's list sits in the scroll content. */
export type RowLayouts = ReadonlyMap<number, { y: number; height: number }>;

/**
 * The scroll offset that makes row `index` the first fully visible row: its
 * own measured top. Row heights vary (a change, a tag, Dynamic Type), so no
 * estimate from the rows' average lands on it; null until it is measured.
 * Row 0 is the top of the list instead, so the day's title and "Previous day"
 * above it stay in view.
 */
export function anchorOffset(layouts: RowLayouts, index: number): number | null {
  if (index <= 0) return 0;
  return layouts.get(index)?.y ?? null;
}
