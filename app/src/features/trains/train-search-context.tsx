import { createContext, useContext, useState, type ReactNode } from 'react';

import { israelYmd } from '@/lib/israel-time';

/** A station as the search holds it: enough to draw and to query. */
export type StationRef = { id: string; name: string };

export type TrainTimeMode = 'departAfter' | 'arriveBy';

export type StationField = 'from' | 'to';

export type TrainSearch = {
  from: StationRef | null;
  to: StationRef | null;
  /** The service day shown, `YYYY-MM-DD` in Israel. */
  dateYmd: string;
  /** Minutes after midnight on that day, or null for now / any time. */
  timeMinutes: number | null;
  mode: TrainTimeMode;
  /** A departure (ISO) to open the list at, from a widget chip or deep link. */
  focusIso: string | null;
};

export function emptyTrainSearch(): TrainSearch {
  return { from: null, to: null, dateYmd: israelYmd(), timeMinutes: null, mode: 'departAfter', focusIso: null };
}

/**
 * Puts `station` in `field`. Picking the station already in the OTHER field
 * swaps the two (PM 3), so a rider can never search a station to itself.
 */
export function pickStation(search: TrainSearch, field: StationField, station: StationRef): TrainSearch {
  const other = field === 'from' ? search.to : search.from;
  const current = field === 'from' ? search.from : search.to;
  if (other?.id === station.id) {
    return field === 'from' ? { ...search, from: station, to: current } : { ...search, to: station, from: current };
  }
  return { ...search, [field]: station, focusIso: null };
}

type TrainSearchValue = TrainSearch & {
  /** Replaces the whole search, e.g. from a route's params. */
  reset(next: TrainSearch): void;
  pick(field: StationField, station: StationRef): void;
  /** Both stations at once (a saved route, a starting point). */
  setStations(from: StationRef | null, to: StationRef | null): void;
  swap(): void;
  setDate(dateYmd: string): void;
  setTime(timeMinutes: number | null, mode: TrainTimeMode): void;
  /** Moves a search left on an earlier day to today, clearing its time. */
  refreshDay(): void;
};

/**
 * The search as of today: one left on a day that has passed (the app kept
 * running overnight) reads as today with no time, never as yesterday's list.
 */
export function clampToToday(search: TrainSearch, todayYmd: string): TrainSearch {
  if (search.dateYmd >= todayYmd) return search;
  return { ...search, dateYmd: todayYmd, timeMinutes: null, mode: 'departAfter', focusIso: null };
}

const TrainSearchContext = createContext<TrainSearchValue | null>(null);

/**
 * The train search being edited: shared by the search screen and the station
 * picker it pushes, which writes its answer here and goes back.
 */
export function TrainSearchProvider({ children }: { children: ReactNode }) {
  const [stored, setSearch] = useState<TrainSearch>(emptyTrainSearch);
  const search = clampToToday(stored, israelYmd());
  const value: TrainSearchValue = {
    ...search,
    refreshDay: () => setSearch((s) => clampToToday(s, israelYmd())),
    reset: setSearch,
    pick: (field, station) => setSearch((s) => pickStation(s, field, station)),
    setStations: (from, to) => setSearch((s) => ({ ...s, from, to, focusIso: null })),
    swap: () => setSearch((s) => ({ ...s, from: s.to, to: s.from, focusIso: null })),
    setDate: (dateYmd) => setSearch((s) => ({ ...clampToToday(s, israelYmd()), dateYmd, focusIso: null })),
    setTime: (timeMinutes, mode) => setSearch((s) => ({ ...clampToToday(s, israelYmd()), timeMinutes, mode, focusIso: null })),
  };
  return <TrainSearchContext.Provider value={value}>{children}</TrainSearchContext.Provider>;
}

export function useTrainSearch(): TrainSearchValue {
  const value = useContext(TrainSearchContext);
  if (value === null) throw new Error('useTrainSearch must be used inside a TrainSearchProvider');
  return value;
}
