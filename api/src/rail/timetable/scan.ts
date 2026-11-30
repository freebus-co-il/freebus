import type { TimetableIndex } from "../../transit/index.js";
import type { DayContext } from "../../transit/raptor.js";
import { pairVisits } from "../../transit/pairVisits.js";
import { railDirect, type RailNetwork } from "./network.js";
import type { RawJourney } from "./types.js";

/**
 * The least time between a train's arrival and the next train's departure at
 * the same station for a transfer to be offered. A code constant, not a
 * setting: see `api/docs/rail-timetable.md` for why 3 minutes.
 */
export const RAIL_TRANSFER_MIN_SECONDS = 180;

/**
 * The longest wait at a transfer station. Without it the scan, which spans
 * three service days, offers "change at D and wait overnight for tomorrow's
 * first train". See `api/docs/rail-timetable.md` for the measured choice.
 */
export const RAIL_TRANSFER_MAX_SECONDS = 3 * 3600;

/**
 * One ridden trip plus the best way on from where it is left: a node of a
 * journey, shared by every journey that continues the same way.
 */
interface Hop {
  tripIdx: number;
  day: DayContext;
  boardPos: number;
  alightPos: number;
  departEpoch: number;
  alightEpoch: number;
  /** When the whole chain reaches the destination. */
  arrivalEpoch: number;
  next: Hop | null;
  /** Shortest transfer wait from here on; Infinity with no transfer left. */
  minSlack: number;
}

/**
 * Every hop that boards at one station with a fixed number of transfers
 * still to come, answering "leaving here at or after T, what arrives first?"
 * with a binary search and a short walk.
 */
class Profile {
  private readonly hops: Hop[];

  constructor(hops: Hop[]) {
    this.hops = hops.sort((a, b) => a.departEpoch - b.departEpoch);
  }

  all(): readonly Hop[] { return this.hops; }

  /** The earliest-arriving hop departing in [from, until], ties to the
   *  later departure; null when none does. */
  earliestBetween(from: number, until: number): Hop | null {
    let lo = 0;
    let hi = this.hops.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.hops[mid]!.departEpoch >= from) hi = mid; else lo = mid + 1;
    }
    // A short walk: `until` is a few hours past `from`, a handful of trains.
    let best: Hop | null = null;
    for (let i = lo; i < this.hops.length && this.hops[i]!.departEpoch <= until; i++) {
      const hop = this.hops[i]!;
      if (best === null || hop.arrivalEpoch <= best.arrivalEpoch) best = hop;
    }
    return best;
  }
}

/** Boarding station to its profile, for one number of transfers to go. */
type Level = Map<number, Profile>;

export interface ScanContext {
  ix: TimetableIndex;
  net: RailNetwork;
  /** Every service day a journey's trips may belong to; see `days.ts`. */
  days: readonly DayContext[];
  fromIdx: number;
  toIdx: number;
  maxTransfers: number;
  /** `RAIL_TRANSFER_MAX_SECONDS` in production. */
  maxTransferSeconds: number;
}

/**
 * Every journey from `fromIdx` to `toIdx` with at most `maxTransfers`
 * changes whose trips run on `ctx.days`, unwindowed and not yet Pareto
 * filtered (`select.ts` does both per request, so this result can be cached
 * per pair and service dates).
 *
 * A backward profile scan by transfers left: level 0 holds, per station, the
 * trains that reach the destination directly; level k holds, per station,
 * each train boarded there together with the best level k-1 continuation
 * from any later stop, at least `RAIL_TRANSFER_MIN_SECONDS` after arriving.
 * No hop rides through the origin or the destination, so a journey calls at
 * each exactly once. Pareto alone does not remove "ride out, come back through
 * the origin, catch the 00:25": when the 00:25 falls just outside the window,
 * nothing in the window dominates the detour.
 *
 * Every boarding at the origin, at every level, is a candidate; within one
 * boarding a level is kept only when it arrives strictly earlier than every
 * level below it (otherwise fewer changes already win at the same departure).
 */
export function scanJourneys(ctx: ScanContext): RawJourney[] {
  const { ix, net, fromIdx, maxTransfers } = ctx;
  const allStations = Array.from(net.stations);

  const levels: Level[] = [];
  levels.push(directLevel(ctx, maxTransfers === 0
    ? [fromIdx]
    : allStations.filter((s) => s !== ctx.toIdx && railDirect(net, s, ctx.toIdx))));

  for (let k = 1; k <= maxTransfers; k++) {
    const top = k === maxTransfers;
    const patterns = top ? railPatternsAt(ix, net, fromIdx) : Array.from(net.railPatterns);
    levels.push(transferLevel(ctx, levels[k - 1]!, patterns, top ? new Set([fromIdx]) : null));
  }

  const bestByBoarding = new Map<string, number>();
  const out: RawJourney[] = [];
  for (let k = 0; k <= maxTransfers; k++) {
    for (const hop of levels[k]!.get(fromIdx)?.all() ?? []) {
      if (sameTrainWouldDo(ctx, hop)) continue;
      const key = `${hop.tripIdx}|${hop.day.dateYmd}|${hop.boardPos}`;
      const lower = bestByBoarding.get(key);
      if (lower !== undefined && lower <= hop.arrivalEpoch) continue;
      bestByBoarding.set(key, hop.arrivalEpoch);
      out.push(toRawJourney(hop, k));
    }
  }
  return out;
}

/** Level 0: each station's trains that call at the destination later on. */
function directLevel(ctx: ScanContext, boarders: readonly number[]): Level {
  const { ix, net, days } = ctx;
  const level: Level = new Map();
  for (const stop of boarders) {
    const hops: Hop[] = [];
    for (const v of pairVisits(ix, stop, ctx.toIdx)) {
      if (net.isRailPattern[v.pattern] !== 1) continue;
      if (callsBetween(ix, v.pattern, v.fromPos, v.toPos, ctx.fromIdx)) continue;
      for (let k = ix.patternTripOffset[v.pattern]!; k < ix.patternTripOffset[v.pattern + 1]!; k++) {
        const trip = ix.patternTrips[k]!;
        const times = ix.tripTimeOffset[trip]!;
        for (const day of days) {
          if (day.activeTrip[trip] !== 1) continue;
          const alightEpoch = day.baseEpoch + ix.arrivalTime[times + v.toPos]!;
          hops.push({
            tripIdx: trip, day, boardPos: v.fromPos, alightPos: v.toPos,
            departEpoch: day.baseEpoch + ix.departureTime[times + v.fromPos]!,
            alightEpoch, arrivalEpoch: alightEpoch, next: null, minSlack: Infinity,
          });
        }
      }
    }
    if (hops.length > 0) level.set(stop, new Profile(hops));
  }
  return level;
}

/**
 * Level k from level k-1: every active trip of `patterns`, walked from its
 * last stop back to its first, carrying the best continuation from any stop
 * after the current one. `boarders` null means every station boards.
 */
function transferLevel(
  ctx: ScanContext, below: Level, patterns: readonly number[], boarders: Set<number> | null,
): Level {
  const { ix, days } = ctx;
  const hopsAt = new Map<number, Hop[]>();

  for (const p of patterns) {
    const stopBase = ix.patternStopOffset[p]!;
    const len = ix.patternStopOffset[p + 1]! - stopBase;
    for (let k = ix.patternTripOffset[p]!; k < ix.patternTripOffset[p + 1]!; k++) {
      const trip = ix.patternTrips[k]!;
      const times = ix.tripTimeOffset[trip]!;
      for (const day of days) {
        if (day.activeTrip[trip] !== 1) continue;
        let best: { pos: number; alightEpoch: number; next: Hop; slack: number } | null = null;

        for (let i = len - 1; i >= 0; i--) {
          const stop = ix.patternStops[stopBase + i]!;
          // Never board at the destination: a journey ends the first time
          // it gets there.
          const boards = stop !== ctx.toIdx && (boarders === null || boarders.has(stop));
          if (best !== null && boards) {
            let list = hopsAt.get(stop);
            if (list === undefined) { list = []; hopsAt.set(stop, list); }
            list.push({
              tripIdx: trip, day, boardPos: i, alightPos: best.pos,
              departEpoch: day.baseEpoch + ix.departureTime[times + i]!,
              alightEpoch: best.alightEpoch, arrivalEpoch: best.next.arrivalEpoch,
              next: best.next, minSlack: best.slack,
            });
          }

          // A journey never calls at its origin again, and never passes its
          // destination: from a boarding before this stop, every
          // continuation at or after it would ride through one of them.
          if (stop === ctx.fromIdx || stop === ctx.toIdx) { best = null; continue; }

          // Alighting here, then the best onward hop with one change fewer.
          const alightEpoch = day.baseEpoch + ix.arrivalTime[times + i]!;
          const next = below.get(stop)?.earliestBetween(
            alightEpoch + RAIL_TRANSFER_MIN_SECONDS, alightEpoch + ctx.maxTransferSeconds) ?? null;
          if (next === null || (next.tripIdx === trip && next.day === day)) continue;
          const slack = Math.min(next.departEpoch - alightEpoch, next.minSlack);
          if (best === null || next.arrivalEpoch < best.next.arrivalEpoch
            || (next.arrivalEpoch === best.next.arrivalEpoch && slack > best.slack)) {
            best = { pos: i, alightEpoch, next, slack };
          }
        }
      }
    }
  }

  const level: Level = new Map();
  for (const [stop, hops] of hopsAt) level.set(stop, new Profile(hops));
  return level;
}

/**
 * True when a journey's changes buy nothing a single train of it already
 * offers: a later train that called at the origin at or after the journey
 * left (board it there instead), or an earlier train that goes on to the
 * destination arriving no later (stay on). Either alternative leaves no
 * earlier, arrives no later, with fewer changes, so it dominates; Pareto
 * would drop this journey itself, except when that alternative departs just
 * outside the request's window (23:39 Tel Aviv Center to Herzliya to wait
 * for the 00:25, which itself left Tel Aviv Center). A train overtaken by
 * an express, met downstream, is kept: it left the origin before the rider.
 */
function sameTrainWouldDo(ctx: ScanContext, first: Hop): boolean {
  const { ix } = ctx;
  for (let hop: Hop | null = first; hop !== null; hop = hop.next) {
    const stops = ix.patternStopOffset[ix.patternOfTrip[hop.tripIdx]!]!;
    const times = ix.tripTimeOffset[hop.tripIdx]!;
    const len = ix.tripTimeOffset[hop.tripIdx + 1]! - times;
    if (hop !== first) {
      for (let i = 0; i < hop.boardPos; i++) {
        if (ix.patternStops[stops + i] === ctx.fromIdx
          && hop.day.baseEpoch + ix.departureTime[times + i]! >= first.departEpoch) return true;
      }
    }
    if (hop.next !== null) {
      for (let i = hop.alightPos + 1; i < len; i++) {
        if (ix.patternStops[stops + i] === ctx.toIdx
          && hop.day.baseEpoch + ix.arrivalTime[times + i]! <= first.arrivalEpoch) return true;
      }
    }
  }
  return false;
}

/** True when `pattern` calls at `stopIdx` strictly between two positions. */
function callsBetween(
  ix: TimetableIndex, pattern: number, fromPos: number, toPos: number, stopIdx: number,
): boolean {
  const base = ix.patternStopOffset[pattern]!;
  for (let i = fromPos + 1; i < toPos; i++) {
    if (ix.patternStops[base + i] === stopIdx) return true;
  }
  return false;
}

/** The rail patterns calling at `stopIdx`, each once. */
function railPatternsAt(ix: TimetableIndex, net: RailNetwork, stopIdx: number): number[] {
  const out = new Set<number>();
  for (let i = ix.stopPatternOffset[stopIdx]!; i < ix.stopPatternOffset[stopIdx + 1]!; i++) {
    const p = ix.stopPatterns[i]!;
    if (net.isRailPattern[p] === 1) out.add(p);
  }
  return [...out];
}

function toRawJourney(first: Hop, transfers: number): RawJourney {
  const legs: RawJourney["legs"] = [];
  for (let hop: Hop | null = first; hop !== null; hop = hop.next) {
    legs.push({
      tripIdx: hop.tripIdx, boardPos: hop.boardPos, alightPos: hop.alightPos,
      baseEpoch: hop.day.baseEpoch, dayYmd: hop.day.dateYmd,
    });
  }
  return {
    legs, departEpoch: first.departEpoch, arrivalEpoch: first.arrivalEpoch,
    transfers, minSlack: first.minSlack,
  };
}
