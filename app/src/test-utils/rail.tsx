import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { RailCall, RailJourney, RailLeg, RailStation } from '@/api/rail-types';
import { TrainPairsProvider } from '@/features/trains/train-pairs-context';
import { TrainSearchProvider } from '@/features/trains/train-search-context';
import { israelIso, israelYmd } from '@/lib/israel-time';

export const SAVIDOR: RailStation = { stopId: '37358', name: 'Tel Aviv Savidor Center', lat: 32.0838, lon: 34.7983 };
export const HAIFA: RailStation = { stopId: '37380', name: 'Haifa Center HaShmona', lat: 32.8226, lon: 34.9969 };
export const LOD: RailStation = { stopId: '37338', name: 'Lod', lat: 31.9469, lon: 34.8762 };
export const BEERSHEVA: RailStation = { stopId: '37312', name: 'Beer Sheva Center', lat: 31.2432, lon: 34.7986 };

/** An ISO time today in Israel, `minutesFromNow` away (rounded to a minute). */
export function isoFromNow(minutesFromNow: number): string {
  return new Date(Math.round(Date.now() / 60_000) * 60_000 + minutesFromNow * 60_000).toISOString();
}

/** An ISO time on `ymd` (default today) at `hh:mm` Israel time. */
export function isoAt(hhmm: string, ymd: string = israelYmd()): string {
  const [hh, mm] = hhmm.split(':').map(Number);
  return israelIso(ymd, hh! * 60 + mm!);
}

const call = (station: RailStation, time: string): RailCall => ({ stopId: station.stopId, name: station.name, arrivalTime: time, departureTime: time });

export function railLeg(from: RailStation, dep: string, to: RailStation, arr: string, extra: Partial<RailLeg> = {}): RailLeg {
  return {
    tripId: `${from.stopId}-${dep}`, trainNumber: '123', headsign: to.name,
    from: call(from, dep), to: call(to, arr), stops: [],
    durationSeconds: (new Date(arr).getTime() - new Date(dep).getTime()) / 1000,
    realtime: null,
    ...extra,
  };
}

export function railJourney(legs: RailLeg[]): RailJourney {
  const first = legs[0]!;
  const last = legs[legs.length - 1]!;
  return {
    id: `${legs.map((l) => l.tripId).join('+')}@x`,
    departureTime: first.from.departureTime,
    arrivalTime: last.to.arrivalTime,
    durationSeconds: (new Date(last.to.arrivalTime).getTime() - new Date(first.from.departureTime).getTime()) / 1000,
    transfers: legs.length - 1,
    legs,
  };
}

/** The providers train screens need, with a fresh query cache that does not
 *  retry, so an error state shows at once. */
export function TrainProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return (
    <QueryClientProvider client={client}>
      <TrainPairsProvider>
        <TrainSearchProvider>{children}</TrainSearchProvider>
      </TrainPairsProvider>
    </QueryClientProvider>
  );
}
