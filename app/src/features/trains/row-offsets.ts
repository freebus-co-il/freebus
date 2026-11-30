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

/**
 * Which list a set of row measurements belongs to: one pair of stations on
 * one day. A change of time or mode re-aims within the same rows, so it keeps
 * them; a new pair or day is other rows, so it starts from none.
 */
export function listIdentity(fromId: string | null, toId: string | null, dateYmd: string): string {
  return `${fromId ?? ''}>${toId ?? ''}@${dateYmd}`;
}

/** The measured rows of one list (see `listIdentity`). */
export type RowLayoutStore = { list: string; rows: Map<number, { y: number; height: number }> };

/** The store for `list`: the same one while the list is the same, a fresh,
 *  empty one the moment it is another list. */
export function rowLayoutsFor(store: RowLayoutStore | null, list: string): RowLayoutStore {
  return store !== null && store.list === list ? store : { list, rows: new Map() };
}
