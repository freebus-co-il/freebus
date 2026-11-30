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

  // A search that answered becomes a recent route (PM 6), once per pair.
  const recorded = useRef<TrainPair | null>(null);
  const answered = query.isSuccess && query.data.from.stopId === search.from?.id && query.data.to.stopId === search.to?.id;
  useEffect(() => {
    if (!answered || pair === null) return;
    if (recorded.current && samePair(recorded.current, pair) && recorded.current.fromId === pair.fromId) return;
    recorded.current = pair;
    pairs.recordRecent(pair);
  });

  // Opened with only a From (a station's entry), the To list follows once.
  const chained = useRef(false);
  useFocusEffect(useCallback(() => {
    if (chained.current || !fromLink || !search.from || search.to) return;
    chained.current = true;
    router.push({ pathname: '/trains/station-picker', params: { field: 'to' } });
  }, [fromLink, search.from, search.to]));

  const openPicker = (field: StationField) => router.push({ pathname: '/trains/station-picker', params: { field } });
  const openJourney = (journey: RailJourney) => router.push({
    pathname: '/trains/journey',
    params: { from: search.from!.id, to: search.to!.id, date: search.dateYmd, id: journey.id },
  });

  const saved = pair !== null && pairs.isSaved(pair);
  const actions: HeaderAction[] = pair === null ? [] : [{
    icon: saved ? 'starFill' : 'star',
    accessibilityLabel: t(saved ? 'trains.unsave' : 'trains.save'),
    onPress: () => pairs.toggleSaved(pair),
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
        onOpenDate={() => (Platform.OS === 'android' ? openTrainDatePicker(search.dateYmd, search.setDate) : setDateSheetOpen(true))}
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
