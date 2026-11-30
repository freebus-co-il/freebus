import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';

import { useRailDay, useRailStations } from '@/api/rail';
import type { RailJourney } from '@/api/rail-types';
import { NativeHeader, Surface, type HeaderAction } from '@/design-system';
import { openTrainDatePicker, TrainDateSheet, TrainTimeSheet } from '@/features/trains/date-time-sheet';
import { hasSearchParams, searchFromParams, type TrainRouteParams } from '@/features/trains/search-params';
import { samePair, type TrainPair } from '@/features/trains/train-pairs';
import { useTrainPairs } from '@/features/trains/train-pairs-context';
import { useTrainSearch, type StationField, type StationRef } from '@/features/trains/train-search-context';
import { TrainJourneyList } from '@/features/trains/train-journey-list';
import { TrainSearchForm } from '@/features/trains/train-search-form';
import { useNearestRailStation } from '@/features/trains/use-nearest-station';
import { israelYmd } from '@/lib/israel-time';

/** How long an answer stays on screen before its pair counts as searched. */
const RECENT_DWELL_MS = 1500;

/** A nearest station farther than this is not where the rider is starting. */
const NEAREST_DEFAULT_MAX_METERS = 3000;

/**
 * Train search: the pair and the day above, the whole day's trains below,
 * opened at the train that matters (PM 1). Params `from`, `to`, `date`, `at`
 * and `mode` (see `searchFromParams`); with none, the screen picks up where
 * the rider is or what they searched last.
 */
export default function TrainsScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<TrainRouteParams>();
  const search = useTrainSearch();
  const pairs = useTrainPairs();
  const stations = useRailStations();
  const { nearest, settled: nearestSettled } = useNearestRailStation(stations.data);
  const todayYmd = israelYmd();
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);

  // From the params once per distinct link; a bare open keeps the search
  // already in progress, or picks a starting point once.
  const paramsKey = [params.from, params.to, params.date, params.at, params.mode].join('|');
  const appliedParams = useRef<string | null>(null);
  const defaulted = useRef(false);
  const fromLink = hasSearchParams(params);
  useEffect(() => {
    if (!fromLink || appliedParams.current === paramsKey) return;
    appliedParams.current = paramsKey;
    search.reset(searchFromParams(params));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);
  useEffect(() => {
    if (fromLink || defaulted.current || search.from || search.to || !pairs.ready) return;
    if (!nearestSettled && !stations.isError) return;
    defaulted.current = true;
    const last = pairs.recent[0];
    if (nearest !== null && nearest.meters <= NEAREST_DEFAULT_MAX_METERS) {
      const here = nearest.station.stopId;
      const known = pairs.recent.find((p) => p.fromId === here || p.toId === here);
      const to = known === undefined ? null : known.fromId === here ? { id: known.toId, name: known.toName } : { id: known.fromId, name: known.fromName };
      search.setStations({ id: here, name: nearest.station.name }, to);
    } else if (last !== undefined) {
      search.setStations({ id: last.fromId, name: last.fromName }, { id: last.toId, name: last.toName });
    }
  });

  const query = useRailDay(search.from?.id ?? null, search.to?.id ?? null, search.dateYmd);

  // Names: the answer's own first, then the station list, then what the
  // search was opened with (a saved pair's snapshot).
  const nameOf = (ref: StationRef | null, answer: { stopId: string; name: string } | undefined): StationRef | null => {
    if (ref === null) return null;
    if (answer?.stopId === ref.id) return { id: ref.id, name: answer.name };
    const listed = stations.data?.find((s) => s.stopId === ref.id)?.name;
    const known = [...pairs.saved, ...pairs.recent].flatMap((p) => [[p.fromId, p.fromName], [p.toId, p.toName]]).find(([id]) => id === ref.id)?.[1];
    return { id: ref.id, name: listed ?? (ref.name || known || '') };
  };
  const from = nameOf(search.from, query.data?.from);
  const to = nameOf(search.to, query.data?.to);
  const pair: TrainPair | null = from && to && from.name && to.name
    ? { fromId: from.id, fromName: from.name, toId: to.id, toName: to.name }
    : null;

  // A route becomes recent (PM 6) once the rider has actually looked at its
  // answer: it stayed on screen a moment, or they opened a train or starred
  // it. Not on every intermediate pair while they are still choosing.
  const recorded = useRef<TrainPair | null>(null);
  const recordOnce = (p: TrainPair) => {
    if (recorded.current && samePair(recorded.current, p) && recorded.current.fromId === p.fromId) return;
    recorded.current = p;
    pairs.recordRecent(p);
  };
  const answered = query.isSuccess && query.data.from.stopId === search.from?.id && query.data.to.stopId === search.to?.id;
  const viewedPair = answered ? pair : null;
  const viewedKey = viewedPair === null ? null : `${viewedPair.fromId}>${viewedPair.toId}`;
  // The dwell counts only while this screen is in front: a station list
  // sliding up over it (the To picker after a new From) cancels it, and the
  // count starts again on return.
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    if (viewedPair === null || !focused) return;
    const timer = setTimeout(() => recordOnce(viewedPair), RECENT_DWELL_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewedKey, focused]);

  // A bare open (or a return) on a later day than the search was made shows
  // today, not yesterday's list; see `refreshDay`.
  useFocusEffect(useCallback(() => {
    if (!fromLink) search.refreshDay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromLink]));

  // Opened with only a From (a station's entry), the To list follows once.
  // A From picked on this screen chains from the picker itself.
  const chained = useRef(false);
  useFocusEffect(useCallback(() => {
    if (chained.current || !fromLink || !search.from || search.to) return;
    chained.current = true;
    router.push({ pathname: '/trains/station-picker', params: { field: 'to' } });
  }, [fromLink, search.from, search.to]));

  const openPicker = (field: StationField) => router.push({ pathname: '/trains/station-picker', params: { field } });
  const openJourney = (journey: RailJourney) => {
    if (viewedPair !== null) recordOnce(viewedPair);
    router.push({
      pathname: '/trains/journey',
      params: { from: search.from!.id, to: search.to!.id, date: search.dateYmd, id: journey.id },
    });
  };

  const saved = pair !== null && pairs.isSaved(pair);
  const actions: HeaderAction[] = pair === null ? [] : [{
    icon: saved ? 'starFill' : 'star',
    accessibilityLabel: t(saved ? 'trains.unsave' : 'trains.save'),
    onPress: () => {
      if (viewedPair !== null) recordOnce(viewedPair);
      pairs.toggleSaved(pair);
    },
  }];

  return (
    <Surface level="bgGrouped" style={styles.container}>
      <NativeHeader title={t('trains.title')} actions={actions} />
      <TrainSearchForm
        from={from}
        to={to}
        dateYmd={search.dateYmd}
        todayYmd={todayYmd}
        timeMinutes={search.timeMinutes}
        mode={search.mode}
        onPickStation={openPicker}
        onSwap={search.swap}
        onSetDate={search.setDate}
        onOpenDate={() => (Platform.OS === 'android' ? openTrainDatePicker(search.dateYmd, todayYmd, search.setDate) : setDateSheetOpen(true))}
        onOpenTime={() => setTimeSheetOpen(true)}
        onClearTime={() => search.setTime(null, 'departAfter')}
      />
      <TrainJourneyList
        query={query}
        from={from}
        to={to}
        dateYmd={search.dateYmd}
        todayYmd={todayYmd}
        timeMinutes={search.timeMinutes}
        mode={search.mode}
        focusIso={search.focusIso}
        onChooseStation={openPicker}
        onChangeDate={search.setDate}
        onOpenJourney={openJourney}
      />
      <TrainTimeSheet
        visible={timeSheetOpen}
        onClose={() => setTimeSheetOpen(false)}
        timeMinutes={search.timeMinutes}
        mode={search.mode}
        isToday={search.dateYmd === todayYmd}
        onApply={search.setTime}
      />
      <TrainDateSheet
        visible={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        dateYmd={search.dateYmd}
        todayYmd={todayYmd}
        onPick={search.setDate}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
