import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { usePreferences } from '@/features/preferences/preferences-context';
import { feedLanguage } from '@/features/preferences/resolve-language';
import { addDaysYmd, israelYmd } from '@/lib/israel-time';

import { ApiError, apiGet } from './client';
import type { RailJourney, RailStation, RailStationsResponse, RailTimetableResponse } from './rail-types';

/** The API's own ceiling; a whole service day is about 100 trains between the
 *  busiest pair, so one call holds the day (see the PM decision on paging). */
export const RAIL_DAY_RESULTS = 150;

/** How many days after an empty one are probed for the next train. */
export const NEXT_DAY_PROBE_DAYS = 7;

/**
 * Retries only what a retry can fix: a network failure or a 5xx. A 4xx (an
 * unknown station, a date outside the timetable) answers the same every time,
 * and three retries would hold the skeleton on screen for seconds.
 */
export function retryRail(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500) return false;
  return failureCount < 3;
}

const STATIONS_STALE_MS = 6 * 60 * 60_000;
const DAY_STALE_MS = 60_000;
const NEXT_STALE_MS = 30_000;
const REFRESH_MS = 60_000;

/** Seventy stations that change with the feed, so a long stale time. Exported
 *  for the station filter, which also matches names in other languages. */
export function useRailStationsIn(lang: string): UseQueryResult<RailStation[]> {
  const feedLang = feedLanguage(lang);
  return useQuery({
    queryKey: ['railStations', feedLang],
    queryFn: () => apiGet<RailStationsResponse>('/rail/stations', { lang: feedLang }),
    select: (data) => data.stations,
    staleTime: STATIONS_STALE_MS,
    retry: retryRail,
  });
}

/** Every rail station, named in the app's language, sorted by name. */
export function useRailStations(): UseQueryResult<RailStation[]> {
  const { language } = usePreferences();
  return useRailStationsIn(language);
}

/** `date` asks for one Israel service day: every train departing between that
 *  day's local midnight and the next (right on 23 h and 25 h DST days too). */
function timetable(params: { from: string; to: string; date?: string; results: number; lang: string }) {
  return apiGet<RailTimetableResponse>('/rail/timetable', params);
}

const searchable = (fromId: string | null, toId: string | null): boolean =>
  fromId !== null && toId !== null && fromId !== '' && toId !== '' && fromId !== toId;

/**
 * One whole service day between two stations: every train leaving that day in
 * Israel. A Saturday holds only the trains after Shabbat, and a day with none
 * is an empty list, not an error. No polling: the timetable is static, and
 * realtime is null on every leg today.
 */
export function useRailDay(fromId: string | null, toId: string | null, dateYmd: string): UseQueryResult<RailTimetableResponse> {
  const lang = feedLanguage(usePreferences().language);
  return useQuery({
    queryKey: ['railDay', fromId, toId, dateYmd, lang],
    queryFn: () => timetable({ from: fromId!, to: toId!, date: dateYmd, results: RAIL_DAY_RESULTS, lang }),
    enabled: searchable(fromId, toId),
    staleTime: DAY_STALE_MS,
    retry: retryRail,
  });
}

/**
 * The query behind `useNextTrains`, for a caller that prefetches it (the
 * widget's reverse direction): the same key and request, so the prefetch
 * fills the entry the hook reads. The cache holds the whole response.
 */
export function nextTrainsQuery(fromId: string, toId: string, count: number, lang: string) {
  const feedLang = feedLanguage(lang);
  return {
    queryKey: ['railNext', fromId, toId, count, feedLang] as const,
    queryFn: () => timetable({ from: fromId, to: toId, results: count, lang: feedLang }),
    staleTime: NEXT_STALE_MS,
    retry: retryRail,
  };
}

/** The next `count` trains from now. After the day's last train these are
 *  tomorrow's (the horizon is 24 hours), which the caller tells apart by date. */
export function useNextTrains(fromId: string, toId: string, count: number = 3): UseQueryResult<RailJourney[]> {
  return useQuery({
    ...nextTrainsQuery(fromId, toId, count, usePreferences().language),
    select: (data) => data.journeys,
    enabled: searchable(fromId, toId),
    refetchInterval: REFRESH_MS,
  });
}

/**
 * The first date after `afterYmd` with a train, or null when none comes within
 * `NEXT_DAY_PROBE_DAYS` or the timetable ends first. One small request per
 * day probed, stopping at the first hit.
 */
export function useNextTrainDay(fromId: string | null, toId: string | null, afterYmd: string, enabled: boolean): UseQueryResult<string | null> {
  const lang = feedLanguage(usePreferences().language);
  return useQuery({
    queryKey: ['railNextDay', fromId, toId, afterYmd, lang],
    queryFn: async () => {
      for (let i = 1; i <= NEXT_DAY_PROBE_DAYS; i++) {
        const day = addDaysYmd(afterYmd, i);
        try {
          const { journeys } = await timetable({ from: fromId!, to: toId!, date: day, results: 1, lang });
          if (journeys[0]) return israelYmd(new Date(journeys[0].departureTime));
        } catch (error) {
          if (isOutsideServiceWindow(error)) return null;
          throw error;
        }
      }
      return null;
    },
    enabled: enabled && searchable(fromId, toId),
    staleTime: 10 * 60_000,
    retry: retryRail,
  });
}

/** The 422 for a date the published timetable does not cover yet. */
export function isOutsideServiceWindow(error: unknown): boolean {
  return error instanceof ApiError && error.statusCode === 422;
}

/** A station the timetable no longer knows (it left the feed). */
export function isStationGone(error: unknown): boolean {
  return error instanceof ApiError && error.statusCode === 404;
}

/** No answer from the server at all: `fetch` itself failed. */
export function isOffline(error: unknown): boolean {
  return error !== null && error !== undefined && !(error instanceof ApiError);
}
