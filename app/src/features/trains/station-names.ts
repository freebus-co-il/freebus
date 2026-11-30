import type { RailStation } from '@/api/rail-types';

import type { TrainPair } from './train-pairs';

const FSI = '⁨';
const PDI = '⁩';

/**
 * A station name set inside a sentence of another script ("Saved route,
 * נתניה to Dimona"), wrapped in a Unicode first-strong isolate so its
 * direction cannot reorder the words around it.
 */
export function isolateName(name: string): string {
  return `${FSI}${name}${PDI}`;
}

/**
 * A stored pair named in the app's current language: each station's name
 * from the station list by id, the snapshot saved with the pair only for a
 * station the list does not have (not loaded yet, or gone from the feed).
 * Snapshots are in whatever language the app spoke when the pair was saved.
 */
export function localizedPair(pair: TrainPair, stations: readonly RailStation[] | undefined): TrainPair {
  const nameOf = (id: string, snapshot: string) => stations?.find((s) => s.stopId === id)?.name ?? snapshot;
  return { ...pair, fromName: nameOf(pair.fromId, pair.fromName), toName: nameOf(pair.toId, pair.toName) };
}
