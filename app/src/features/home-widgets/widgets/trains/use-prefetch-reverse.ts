import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { nextTrainsQuery } from '@/api/rail';
import { usePreferences } from '@/features/preferences/preferences-context';
import type { TrainPair } from '@/features/trains/train-pairs';

/**
 * Loads the other direction of a route ONCE, after this direction has
 * loaded, so the reverse button answers from the cache. A prefetch, not a
 * mounted query: a mounted one would poll every minute for a direction the
 * rider may never open, doubling the widget's requests. `nextTrainsQuery`
 * keeps the key and request those of `useNextTrains`.
 */
export function usePrefetchReverse(pair: TrainPair, count: number, enabled: boolean): void {
  const client = useQueryClient();
  const { language } = usePreferences();
  const { fromId, toId } = pair;
  useEffect(() => {
    if (!enabled) return;
    void client.prefetchQuery(nextTrainsQuery(toId, fromId, count, language));
  }, [client, enabled, fromId, toId, count, language]);
}
