import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { usePreferences } from '@/features/preferences/preferences-context';
import { feedLanguage } from '@/features/preferences/resolve-language';
import { addDaysYmd, israelIso, israelYmd } from '@/lib/israel-time';

import { ApiError, apiGet } from './client';
import type { RailJourney, RailStation, RailStationsResponse, RailTimetableResponse } from './rail-types';

/** The API's own ceiling; a whole service day is about 100 trains between the
 *  busiest pair, so one call holds the day (see the PM decision on paging). */
export const RAIL_DAY_RESULTS = 150;

/** How many days after an empty one are probed for the next train. */
export const NEXT_DAY_PROBE_DAYS = 7;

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
  });
}

/** Every rail station, named in the app's language, sorted by name. */
export function useRailStations(): UseQueryResult<RailStation[]> {
  const { language } = usePreferences();
  return useRailStationsIn(language);
}

function timetable(params: { from: string; to: string; departAfter?: string; results: number; lang: string }) {
  return apiGet<RailTimetableResponse>('/rail/timetable', params);
}

const searchable = (fromId: string | null, toId: string | null): boolean =>
  fromId !== null && toId !== null && fromId !== '' && toId !== '' && fromId !== toId;

/**
 * One whole service day between two stations: every train leaving from 00:00
 * Israel time for 24 hours. A Saturday holds only the trains after Shabbat,
 * and a day with none is an empty list, not an error.
 */
export function useRailDay(fromId: string | null, toId: string | null, dateYmd: string): UseQueryResult<RailTimetableResponse> {
  const lang = feedLanguage(usePreferences().language);
  return useQuery({
    queryKey: ['railDay', fromId, toId, dateYmd, lang],
    queryFn: () => timetable({ from: fromId!, to: toId!, departAfter: israelIso(dateYmd), results: RAIL_DAY_RESULTS, lang }),
    enabled: searchable(fromId, toId),
    staleTime: DAY_STALE_MS,
    refetchInterval: REFRESH_MS,
  });
}

/** The next `count` trains from now. After the day's last train these are
 *  tomorrow's (the horizon is 24 hours), which the caller tells apart by date. */
export function useNextTrains(fromId: string, toId: string, count: number = 3): UseQueryResult<RailJourney[]> {
  const lang = feedLanguage(usePreferences().language);
  return useQuery({
    queryKey: ['railNext', fromId, toId, count, lang],
    queryFn: () => timetable({ from: fromId, to: toId, results: count, lang }),
    select: (data) => data.journeys,
    enabled: searchable(fromId, toId),
    staleTime: NEXT_STALE_MS,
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
          const { journeys } = await timetable({ from: fromId!, to: toId!, departAfter: israelIso(day), results: 1, lang });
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
  });
}

/** The 422 for a date the published timetable does not cover yet. */
export function isOutsideServiceWindow(error: unknown): boolean {
  return error instanceof ApiError && error.statusCode === 422;
}

/** No answer from the server at all: `fetch` itself failed. */
export function isOffline(error: unknown): boolean {
  return error !== null && error !== undefined && !(error instanceof ApiError);
}
