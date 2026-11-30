import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { parseLang, type Lang } from "../db/i18n.js";
import { config, routeRateLimits } from "../config.js";
import type { TimetableIndex } from "../transit/index.js";
import { ApiError } from "../errors.js";
import { assertInServiceWindow } from "./serviceWindow.js";
import { railNetworkOf, type RailNetwork } from "../rail/timetable/network.js";
import { findRailJourneys } from "../rail/timetable/query.js";
import { railStation, shapeJourney } from "../rail/timetable/shape.js";
import { railLegRealtime } from "../rail/timetable/realtime.js";
import {
  arriveByWindow, departAfterWindow, parseDateParam, serviceDateWindow, type RailWindow,
} from "../rail/timetable/window.js";
import type { RailStation, RailTimetable, RawLeg } from "../rail/timetable/types.js";

interface TimetableQuery {
  from: string; to: string; departAfter?: string; arriveBy?: string; date?: string;
  results: number; maxTransfers: number; lang?: string;
}

// Same budget for both routes; see `routeRateLimits.railPerMinute`.
// `@fastify/rate-limit` reads per-route settings from `config.rateLimit`
// because the plugin is registered globally in `server.ts`.
const rateLimit = { rateLimit: { max: routeRateLimits.railPerMinute, timeWindow: "1 minute" } };

/** The index and its rail subset, or the retryable 503 `/plan` also uses. */
function liveRail(app: FastifyInstance): { ix: TimetableIndex; net: RailNetwork } {
  const ix = app.index.current();
  if (ix === null) {
    throw new ApiError(
      503, "index_not_ready",
      "The timetable index has not finished building yet; retry shortly.",
      { details: { state: app.index.state() }, headers: { "retry-after": "5" } },
    );
  }
  return { ix, net: railNetworkOf(ix, app.routeTypeByIdx) };
}

function langOf(app: FastifyInstance, raw: string | undefined): Lang {
  try { return parseLang(raw); }
  catch (err) { throw app.httpErrors.badRequest((err as Error).message); }
}

/** A rail station's stop index, or a 404 naming the id: an unknown id and a
 *  stop no train calls at read the same to a rider. */
function railStopIdx(app: FastifyInstance, ix: TimetableIndex, net: RailNetwork, id: string): number {
  const idx = ix.stopIdToIdx.get(id);
  if (idx === undefined) throw app.httpErrors.notFound(`No stop with id ${id}`);
  if (net.stationOf[idx]! < 0) throw app.httpErrors.notFound(`No rail station with id ${id}`);
  return idx;
}

/**
 * The request's window from its one anchor, or a 400: `date` (a whole local
 * day), `departAfter`, `arriveBy`, or none (departAfter now).
 */
function requestWindow(app: FastifyInstance, q: TimetableQuery): RailWindow {
  const anchors = [q.date, q.departAfter, q.arriveBy].filter((a) => a !== undefined);
  if (anchors.length > 1) {
    throw app.httpErrors.badRequest("Pass at most one of date, departAfter or arriveBy");
  }
  if (q.date !== undefined) {
    const ymd = parseDateParam(q.date);
    if (ymd === null) throw app.httpErrors.badRequest(`Invalid date: ${q.date}`);
    return serviceDateWindow(ymd, config.timezone);
  }
  const raw = q.arriveBy ?? q.departAfter;
  const at = raw === undefined ? new Date() : new Date(raw);
  if (Number.isNaN(at.getTime())) throw app.httpErrors.badRequest(`Invalid time: ${raw}`);
  const epoch = Math.floor(at.getTime() / 1000);
  return q.arriveBy !== undefined ? arriveByWindow(epoch) : departAfterWindow(epoch);
}

export const railRoutes: FastifyPluginAsync = async (app) => {
  app.get("/rail/stations", {
    schema: {
      querystring: { type: "object", properties: { lang: { type: "string" } } },
    },
    config: rateLimit,
  }, async (req) => {
    const { lang: rawLang } = req.query as { lang?: string };
    const { ix, net } = liveRail(app);
    const lang = langOf(app, rawLang);
    const collator = new Intl.Collator(lang);
    const stations: RailStation[] = Array.from(net.stations, (s) => railStation(ix, app.translator, lang, s))
      .sort((a, b) => collator.compare(a.name, b.name));
    return { stations };
  });

  app.get("/rail/timetable", {
    // No `response` schema: fast-json-stringify would strip unlisted fields,
    // the same reason as `plan/schema.ts`.
    schema: {
      querystring: {
        type: "object",
        required: ["from", "to"],
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          departAfter: { type: "string" },
          arriveBy: { type: "string" },
          date: { type: "string" },
          results: { type: "integer", minimum: 1, maximum: 150, default: 10 },
          maxTransfers: { type: "integer", minimum: 0, maximum: 2, default: 2 },
          lang: { type: "string" },
        },
      },
    },
    config: rateLimit,
  }, async (req): Promise<RailTimetable> => {
    const q = req.query as TimetableQuery;
    const { ix, net } = liveRail(app);

    // Checked before either id is resolved, so `from=X&to=X` on an unknown
    // id is the 400 it obviously is, as on `/segments`.
    if (q.from === q.to) throw app.httpErrors.badRequest("from and to must be distinct stations");
    const lang = langOf(app, q.lang);
    const window = requestWindow(app, q);

    const fromIdx = railStopIdx(app, ix, net, q.from);
    const toIdx = railStopIdx(app, ix, net, q.to);
    // The date the rider asked about: a departure window's start (the
    // `date` itself, or `departAfter`), an arrival window's end (`arriveBy`).
    const asked = window.by === "departure" ? window.start : window.end;
    assertInServiceWindow(app.calendar, new Date(asked * 1000), config.timezone);

    const raws = findRailJourneys({
      ix, net, calendar: app.calendar, tz: config.timezone, fromIdx, toIdx,
      window, results: q.results, maxTransfers: q.maxTransfers,
    });
    const realtime = app.realtime;
    const shape = {
      ix, tr: app.translator, lang, tz: config.timezone,
      realtimeFor: (leg: RawLeg) =>
        railLegRealtime(realtime, ix, config.timezone, leg),
    };
    return {
      from: railStation(ix, app.translator, lang, fromIdx),
      to: railStation(ix, app.translator, lang, toIdx),
      journeys: raws.map((j) => shapeJourney(shape, j)),
    };
  });
};
