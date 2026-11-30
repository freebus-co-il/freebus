import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import type { RailStation } from '@/api/rail-types';
import { haversineMeters } from '@/lib/geo';

/** A cached fix older than this says little about where the rider is now. */
const LAST_KNOWN_MAX_AGE_MS = 10 * 60_000;

export type NearestStation = { station: RailStation; meters: number };

/** The closest station to a point, or null for an empty list. */
export function nearestStation(stations: readonly RailStation[], at: { lat: number; lon: number }): NearestStation | null {
  let best: NearestStation | null = null;
  for (const station of stations) {
    const meters = haversineMeters(at, station);
    if (best === null || meters < best.meters) best = { station, meters };
  }
  return best;
}

/**
 * The rail station nearest the rider, from a location the phone already has,
 * only when location permission is ALREADY granted: never asked from here
 * (PM 3). `settled` turns true once the answer is known, null or not.
 */
export function useNearestRailStation(stations: readonly RailStation[] | undefined): { nearest: NearestStation | null; settled: boolean } {
  const [fix, setFix] = useState<{ lat: number; lon: number } | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted') return;
        const position = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS });
        if (!cancelled && position) setFix({ lat: position.coords.latitude, lon: position.coords.longitude });
      } catch {
        // No location module or no fix: no nearest station, which is fine.
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const nearest = fix !== null && stations ? nearestStation(stations, fix) : null;
  return { nearest, settled: settled && (fix === null || stations !== undefined) };
}
