import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { useHomeLayout } from '@/features/home-widgets/use-home-widgets';
import { usePreferences } from '@/features/preferences/preferences-context';

import { offerTrainsWidget } from './offer-widget';
import {
  EMPTY_TRAIN_PAIRS, orientSavedPair, parseStoredPairs, promoteRecentPair, samePair, serializePairs, toggleSavedPair,
  type TrainPair, type TrainPairsState,
} from './train-pairs';

const STORAGE_KEY = 'freebus.trainPairs.v1';

export type TrainPairsValue = {
  /** Saved routes in the rider's order, each in its last-searched direction. */
  saved: TrainPair[];
  /** Recent searches, newest first. May include saved routes; a surface that
   *  lists both filters with `isSaved`. */
  recent: TrainPair[];
  isSaved(p: TrainPair): boolean;
  toggleSaved(p: TrainPair): void;
  recordRecent(p: TrainPair): void;
  removeRecent(p: TrainPair): void;
  /** Whether storage has been read; before that both lists are empty. */
  ready: boolean;
};

function useTrainPairsState(): TrainPairsValue {
  const [state, setState] = useState<TrainPairsState>(EMPTY_TRAIN_PAIRS);
  const [ready, setReady] = useState(false);
  /**
   * Whether this session has changed anything. The save effect waits for it,
   * so neither the empty state before the read returns nor the empty fallback
   * of an unreadable file is ever written over the disk. The same guard as
   * recents; see `useRecentsState`.
   */
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const { homeLayout } = usePreferences();
  const { ids, setIds } = useHomeLayout();

  function markDirty() {
    dirtyRef.current = true;
    setDirty(true);
  }

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled) return;
        if (!dirtyRef.current) setState(parseStoredPairs(raw) ?? EMPTY_TRAIN_PAIRS);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    void AsyncStorage.setItem(STORAGE_KEY, serializePairs(state));
  }, [state, dirty]);

  const isSaved = (p: TrainPair) => state.saved.some((s) => samePair(s, p));

  /** The first save also puts the Trains widget on the home page, once; see
   *  `offerTrainsWidget` for where it lands. */
  function toggleSaved(p: TrainPair) {
    const saving = !isSaved(p);
    const offer = saving && !state.widgetOffered;
    markDirty();
    setState((current) => ({
      ...current,
      saved: toggleSavedPair(current.saved, p),
      widgetOffered: current.widgetOffered || offer,
    }));
    if (!offer) return;
    const next = offerTrainsWidget(ids, homeLayout !== null);
    if (next !== null) setIds(next);
  }

  function recordRecent(p: TrainPair) {
    markDirty();
    setState((current) => ({
      ...current,
      recent: promoteRecentPair(current.recent, p),
      saved: orientSavedPair(current.saved, p),
    }));
  }

  function removeRecent(p: TrainPair) {
    markDirty();
    setState((current) => ({ ...current, recent: current.recent.filter((r) => !samePair(r, p)) }));
  }

  return { saved: state.saved, recent: state.recent, isSaved, toggleSaved, recordRecent, removeRecent, ready };
}

const TrainPairsContext = createContext<TrainPairsValue | null>(null);

export function TrainPairsProvider({ children }: { children: ReactNode }) {
  const value = useTrainPairsState();
  return <TrainPairsContext.Provider value={value}>{children}</TrainPairsContext.Provider>;
}

export function useTrainPairs(): TrainPairsValue {
  const value = useContext(TrainPairsContext);
  if (value === null) throw new Error('useTrainPairs must be used inside a TrainPairsProvider');
  return value;
}
