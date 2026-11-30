import type { TimetableIndex } from "../../transit/index.js";
import { RAIL_ROUTE_TYPE } from "../../transit/routeTypes.js";

/**
 * The rail subset of a `TimetableIndex`: which patterns, trips and stops are
 * heavy rail (`route_type` 2), and which station pairs one train connects.
 * Built once per index (see `railNetworkOf`), so a request never walks the
 * ~260k bus trips to find the ~2k trains.
 */
export interface RailNetwork {
  /** 1 when pattern p is rail, by its first trip's route type. Patterns
   *  group trips by stop sequence, and rail stops are rail-only in this feed,
   *  so a pattern never mixes trains and buses. */
  isRailPattern: Uint8Array;
  railPatterns: Int32Array;
  railTrips: Int32Array;
  /** Stop indices any rail pattern calls at, ascending. */
  stations: Int32Array;
  /** Stop index to its position in `stations`, or -1 for a non-rail stop. */
  stationOf: Int32Array;
  /** `stations.length` squared: 1 at [a * n + b] when one rail pattern calls
   *  at station a and later at station b. */
  direct: Uint8Array;
}

const cache = new WeakMap<TimetableIndex, RailNetwork>();

/**
 * The rail network of `ix`, memoized per index object. `routeTypeByIdx`
 * must come from the same `AppBundle` swap as `ix` (it does: `IndexManager`
 * swaps both in one synchronous step).
 */
export function railNetworkOf(ix: TimetableIndex, routeTypeByIdx: readonly number[]): RailNetwork {
  let net = cache.get(ix);
  if (net === undefined) {
    net = buildRailNetwork(ix, routeTypeByIdx);
    cache.set(ix, net);
  }
  return net;
}

export function buildRailNetwork(ix: TimetableIndex, routeTypeByIdx: readonly number[]): RailNetwork {
  const isRailTrip = (t: number): boolean => routeTypeByIdx[ix.tripRouteIdx[t]!] === RAIL_ROUTE_TYPE;

  const isRailPattern = new Uint8Array(ix.nPatterns);
  const railPatterns: number[] = [];
  const railTrips: number[] = [];
  const isStation = new Uint8Array(ix.nStops);
  for (let p = 0; p < ix.nPatterns; p++) {
    const tripFrom = ix.patternTripOffset[p]!;
    const tripTo = ix.patternTripOffset[p + 1]!;
    if (tripFrom === tripTo || !isRailTrip(ix.patternTrips[tripFrom]!)) continue;
    isRailPattern[p] = 1;
    railPatterns.push(p);
    for (let k = tripFrom; k < tripTo; k++) railTrips.push(ix.patternTrips[k]!);
    for (let i = ix.patternStopOffset[p]!; i < ix.patternStopOffset[p + 1]!; i++) {
      const s = ix.patternStops[i]!;
      if (s >= 0) isStation[s] = 1;
    }
  }

  const stations: number[] = [];
  const stationOf = new Int32Array(ix.nStops).fill(-1);
  for (let s = 0; s < ix.nStops; s++) {
    if (isStation[s] === 1) { stationOf[s] = stations.length; stations.push(s); }
  }

  const n = stations.length;
  const direct = new Uint8Array(n * n);
  for (const p of railPatterns) {
    const from = ix.patternStopOffset[p]!;
    const to = ix.patternStopOffset[p + 1]!;
    for (let i = from; i < to; i++) {
      // A stop_times row whose stop is missing from stops.txt indexes as -1.
      const a = ix.patternStops[i]! < 0 ? -1 : stationOf[ix.patternStops[i]!]!;
      if (a < 0) continue;
      for (let j = i + 1; j < to; j++) {
        const b = ix.patternStops[j]! < 0 ? -1 : stationOf[ix.patternStops[j]!]!;
        if (b >= 0 && a !== b) direct[a * n + b] = 1;
      }
    }
  }

  return {
    isRailPattern,
    railPatterns: Int32Array.from(railPatterns),
    railTrips: Int32Array.from(railTrips),
    stations: Int32Array.from(stations),
    stationOf,
    direct,
  };
}

/** True when one train runs from stop `fromIdx` to stop `toIdx` (both stop
 *  indices); false for any non-rail stop. */
export function railDirect(net: RailNetwork, fromIdx: number, toIdx: number): boolean {
  const a = net.stationOf[fromIdx]!;
  const b = net.stationOf[toIdx]!;
  if (a < 0 || b < 0) return false;
  return net.direct[a * net.stations.length + b] === 1;
}
