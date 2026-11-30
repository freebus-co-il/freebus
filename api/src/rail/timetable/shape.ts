import type { TimetableIndex } from "../../transit/index.js";
import type { Lang, Translator } from "../../db/i18n.js";
import { toIso } from "../../transit/calendar.js";
import type {
  RailCall, RailJourney, RailLeg, RailLegRealtime, RailStation, RawJourney, RawLeg,
} from "./types.js";

export interface ShapeContext {
  ix: TimetableIndex;
  tr: Translator;
  lang: Lang;
  tz: string;
  realtimeFor: (leg: RawLeg) => RailLegRealtime | null;
}

/** A station in `lang`, falling back to its stop id when the feed names it
 *  nothing (the contract's `name` is never null). */
export function railStation(ix: TimetableIndex, tr: Translator, lang: Lang, stopIdx: number): RailStation {
  return {
    stopId: ix.stopIds[stopIdx]!,
    name: stationName(ix, tr, lang, stopIdx),
    lat: ix.stopLat[stopIdx]!,
    lon: ix.stopLon[stopIdx]!,
  };
}

function stationName(ix: TimetableIndex, tr: Translator, lang: Lang, stopIdx: number): string {
  return tr.resolve(ix.stopNames[stopIdx] ?? null, lang) ?? ix.stopIds[stopIdx]!;
}

export function shapeJourney(ctx: ShapeContext, raw: RawJourney): RailJourney {
  const { ix } = ctx;
  const legs = raw.legs.map((leg) => shapeLeg(ctx, leg));
  return {
    id: `${raw.legs.map((l) => ix.tripIds[l.tripIdx]!).join("+")}@${raw.legs[0]!.dayYmd}`,
    departureTime: legs[0]!.from.departureTime,
    arrivalTime: legs[legs.length - 1]!.to.arrivalTime,
    durationSeconds: raw.arrivalEpoch - raw.departEpoch,
    transfers: raw.transfers,
    legs,
  };
}

function shapeLeg(ctx: ShapeContext, leg: RawLeg): RailLeg {
  const { ix, tr, lang } = ctx;
  const stops: RailCall[] = [];
  for (let pos = leg.boardPos + 1; pos < leg.alightPos; pos++) stops.push(call(ctx, leg, pos));
  const times = ix.tripTimeOffset[leg.tripIdx]!;
  return {
    tripId: ix.tripIds[leg.tripIdx]!,
    trainNumber: ix.tripNumbers[leg.tripIdx] ?? null,
    headsign: tr.resolve(ix.tripHeadsigns[leg.tripIdx] ?? null, lang),
    from: call(ctx, leg, leg.boardPos),
    to: call(ctx, leg, leg.alightPos),
    stops,
    durationSeconds: ix.arrivalTime[times + leg.alightPos]! - ix.departureTime[times + leg.boardPos]!,
    realtime: ctx.realtimeFor(leg),
  };
}

function call(ctx: ShapeContext, leg: RawLeg, pos: number): RailCall {
  const { ix } = ctx;
  const at = ix.tripTimeOffset[leg.tripIdx]! + pos;
  const stopIdx = ix.patternStops[ix.patternStopOffset[ix.patternOfTrip[leg.tripIdx]!]! + pos]!;
  return {
    stopId: ix.stopIds[stopIdx]!,
    name: stationName(ix, ctx.tr, ctx.lang, stopIdx),
    arrivalTime: toIso(leg.baseEpoch + ix.arrivalTime[at]!, ctx.tz),
    departureTime: toIso(leg.baseEpoch + ix.departureTime[at]!, ctx.tz),
  };
}
