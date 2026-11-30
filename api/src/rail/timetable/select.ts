import type { RawJourney } from "./types.js";

/** How far from the anchor a timetable looks: one day. */
export const RAIL_HORIZON_SECONDS = 24 * 3600;

export interface Selection {
  /** Epoch seconds of `departAfter` or `arriveBy`. */
  anchorEpoch: number;
  arriveBy: boolean;
  results: number;
}

/**
 * The journeys one request answers with, ascending by departure:
 * - window: departAfter T keeps departures in [T, T+24h); arriveBy T
 *   keeps arrivals in (T-24h, T];
 * - Pareto over (departure, arrival, transfers), applied after the window so
 *   a journey outside it can never knock one inside it out;
 * - departAfter takes the first `results` by departure, arriveBy the last
 *   `results` by arrival.
 */
export function selectJourneys(all: readonly RawJourney[], sel: Selection): RawJourney[] {
  const t = sel.anchorEpoch;
  const inWindow = all.filter((j) => sel.arriveBy
    ? j.arrivalEpoch <= t && j.arrivalEpoch > t - RAIL_HORIZON_SECONDS
    : j.departEpoch >= t && j.departEpoch < t + RAIL_HORIZON_SECONDS);

  const kept = paretoFront(inWindow);
  if (sel.arriveBy) {
    kept.sort((a, b) => a.arrivalEpoch - b.arrivalEpoch || a.departEpoch - b.departEpoch);
    return kept.slice(Math.max(0, kept.length - sel.results)).sort(byDeparture);
  }
  return kept.sort(byDeparture).slice(0, sel.results);
}

function byDeparture(a: RawJourney, b: RawJourney): number {
  return a.departEpoch - b.departEpoch || a.arrivalEpoch - b.arrivalEpoch || a.transfers - b.transfers;
}

/**
 * Drops every journey another one beats: A beats B when A leaves no earlier,
 * arrives no later and changes no more often. Two journeys equal on all
 * three are one row to a rider, so only the one with the longest shortest
 * transfer is kept. A slower direct train survives a faster journey with a
 * change, because it has fewer transfers.
 *
 * One sweep, latest departure first: `bestArrival[k]` is the earliest arrival
 * seen so far with at most k transfers, all from journeys leaving no earlier
 * than the current one.
 */
export function paretoFront(journeys: readonly RawJourney[]): RawJourney[] {
  const order = [...journeys].sort((a, b) =>
    b.departEpoch - a.departEpoch || a.arrivalEpoch - b.arrivalEpoch
    || a.transfers - b.transfers || bySlackDesc(a, b));
  const maxK = journeys.reduce((m, j) => Math.max(m, j.transfers), 0);
  const bestArrival = new Array<number>(maxK + 1).fill(Infinity);
  const out: RawJourney[] = [];
  for (const j of order) {
    if (bestArrival[j.transfers]! <= j.arrivalEpoch) continue;
    out.push(j);
    for (let k = j.transfers; k <= maxK; k++) {
      if (j.arrivalEpoch < bestArrival[k]!) bestArrival[k] = j.arrivalEpoch;
    }
  }
  return out;
}

/** Longest shortest-transfer first; written out because Infinity minus
 *  Infinity (two direct trains) is NaN. */
function bySlackDesc(a: RawJourney, b: RawJourney): number {
  if (a.minSlack === b.minSlack) return 0;
  return a.minSlack > b.minSlack ? -1 : 1;
}
