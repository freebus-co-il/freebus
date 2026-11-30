/**
 * The rider's train routes: pairs of rail stations, saved with the star or
 * recorded after a search.
 *
 * A saved pair is direction-insensitive: A to B and B to A are one route, kept
 * in the direction the rider last searched it. Recents follow the same rule,
 * so searching the way home replaces the way out instead of filling the list
 * with mirror images. Names are snapshots, so the list draws offline and on
 * the first frame.
 */

export type TrainPair = { fromId: string; fromName: string; toId: string; toName: string };

export type TrainPairsState = {
  saved: TrainPair[];
  recent: TrainPair[];
  /** Whether the Trains home widget was already put on the page once. Offered
   *  on the first save only, like the Favorites widget. */
  widgetOffered: boolean;
};

export const EMPTY_TRAIN_PAIRS: TrainPairsState = { saved: [], recent: [], widgetOffered: false };

/** Recents kept, newest first. */
export const MAX_RECENT_PAIRS = 8;

/** What makes two pairs the same route, whichever way round they run. */
export function pairKey(p: TrainPair): string {
  return [p.fromId, p.toId].sort().join('|');
}

export function samePair(a: TrainPair, b: TrainPair): boolean {
  return pairKey(a) === pairKey(b);
}

/** The pair the other way round. */
export function reversePair(p: TrainPair): TrainPair {
  return { fromId: p.toId, fromName: p.toName, toId: p.fromId, toName: p.fromName };
}

/** Saves a new route at the end (the rider's own order), or removes it. */
export function toggleSavedPair(saved: readonly TrainPair[], p: TrainPair): TrainPair[] {
  return saved.some((s) => samePair(s, p)) ? saved.filter((s) => !samePair(s, p)) : [...saved, p];
}

/** Puts `p` first among recents, dropping its earlier entry in either
 *  direction, and caps the list. */
export function promoteRecentPair(recent: readonly TrainPair[], p: TrainPair): TrainPair[] {
  return [p, ...recent.filter((r) => !samePair(r, p))].slice(0, MAX_RECENT_PAIRS);
}

/**
 * A saved route turned to the direction just searched, with fresher names.
 * Returns the SAME array when the route is not saved or already reads that
 * way, so the saved list keeps its identity (and its consumers do not
 * re-render) on a search that changes nothing about it.
 */
export function orientSavedPair(saved: TrainPair[], p: TrainPair): TrainPair[] {
  const index = saved.findIndex((s) => samePair(s, p));
  if (index < 0) return saved;
  const current = saved[index]!;
  if (current.fromId === p.fromId && current.fromName === p.fromName && current.toName === p.toName) return saved;
  const next = [...saved];
  next[index] = p;
  return next;
}

function parsePair(raw: unknown): TrainPair | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const ok = [r.fromId, r.fromName, r.toId, r.toName].every((v) => typeof v === 'string' && v !== '');
  if (!ok || r.fromId === r.toId) return null;
  return { fromId: r.fromId as string, fromName: r.fromName as string, toId: r.toId as string, toName: r.toName as string };
}

function parsePairs(raw: unknown, cap: number): TrainPair[] {
  if (!Array.isArray(raw)) return [];
  const out: TrainPair[] = [];
  for (const item of raw) {
    const pair = parsePair(item);
    if (pair !== null && !out.some((p) => samePair(p, pair))) out.push(pair);
  }
  return out.slice(0, cap);
}

/**
 * The stored blob read back, or `null` when it cannot be read at all (the
 * caller shows nothing and must not write the empty fallback over the file).
 * Entries this build cannot draw are dropped one by one.
 */
export function parseStoredPairs(raw: string | null): TrainPairsState | null {
  if (raw === null) return EMPTY_TRAIN_PAIRS;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof parsed !== 'object' || parsed === null) return null;
    return {
      saved: parsePairs(parsed.saved, Number.POSITIVE_INFINITY),
      recent: parsePairs(parsed.recent, MAX_RECENT_PAIRS),
      widgetOffered: parsed.widgetOffered === true,
    };
  } catch {
    return null;
  }
}

export function serializePairs(state: TrainPairsState): string {
  return JSON.stringify(state);
}
