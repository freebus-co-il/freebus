import type { TimetableIndex } from "../../transit/index.js";
import type { RawJourney } from "./types.js";

/** Pairs kept per index, and journeys kept across them: whichever binds
 *  first evicts. Measured sizes in `api/docs/rail-timetable.md`. */
export const RAIL_CACHE_ENTRIES = 512;
export const RAIL_CACHE_MAX_JOURNEYS = 50_000;

/**
 * Scan results per (origin, destination, service dates, max transfers),
 * least recently used evicted first. Held per index object in a WeakMap,
 * not keyed by feed version: the trip and stop indices inside a result are
 * only valid against the index they came from, and two indices can share a
 * version string (a forced reload, or test fixtures). A swapped-out index
 * takes its cache with it.
 */
const caches = new WeakMap<TimetableIndex, Lru>();

interface Lru {
  entries: Map<string, RawJourney[]>;
  journeys: number;
}

export function railCacheKey(
  fromIdx: number, toIdx: number, dates: readonly number[], maxTransfers: number,
): string {
  return `${fromIdx}|${toIdx}|${dates.join(",")}|${maxTransfers}`;
}

export function cachedScan(ix: TimetableIndex, key: string, scan: () => RawJourney[]): RawJourney[] {
  let lru = caches.get(ix);
  if (lru === undefined) { lru = { entries: new Map(), journeys: 0 }; caches.set(ix, lru); }

  const hit = lru.entries.get(key);
  if (hit !== undefined) {
    // Map keeps insertion order: re-inserting marks the entry most recent.
    lru.entries.delete(key);
    lru.entries.set(key, hit);
    return hit;
  }
  const value = scan();
  lru.entries.set(key, value);
  lru.journeys += value.length;
  while (lru.entries.size > 1
    && (lru.entries.size > RAIL_CACHE_ENTRIES || lru.journeys > RAIL_CACHE_MAX_JOURNEYS)) {
    const oldest = lru.entries.keys().next().value!;
    lru.journeys -= lru.entries.get(oldest)!.length;
    lru.entries.delete(oldest);
  }
  return value;
}
