import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useRailStations, useRailStationsIn } from '@/api/rail';
import type { RailStation } from '@/api/rail-types';
import { StationIcon } from '@/components/station-icon';
import {
  EmptyState, Icon, Layout, LeadingIcon, ListRow, ListSection, Loading, SearchHeader, Space, Surface,
} from '@/design-system';
import { PairTitle } from '@/features/trains/pair-title';
import { filterStations } from '@/features/trains/station-filter';
import { isolateName, localizedPair } from '@/features/trains/station-names';
import { useTrainPairs } from '@/features/trains/train-pairs-context';
import { useTrainSearch, type StationField, type StationRef } from '@/features/trains/train-search-context';
import { useNearestRailStation } from '@/features/trains/use-nearest-station';
import { formatDistanceMeters } from '@/lib/format';

/** Stations offered from recent routes when the field is empty. */
const RECENT_STATIONS = 5;

/**
 * Picking a rail station for From or To (param `field`). Rail stations only,
 * filtered on the phone as the rider types. With nothing typed: the nearest
 * station (only when location is already allowed), saved routes, recent
 * stations, then every station A to Z (PM 3).
 */
export default function TrainStationPickerScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ field?: string }>();
  const field: StationField = params.field === 'to' ? 'to' : 'from';
  const search = useTrainSearch();
  const pairs = useTrainPairs();
  const stations = useRailStations();
  const hebrew = useRailStationsIn('he');
  const english = useRailStationsIn('en');
  const { nearest } = useNearestRailStation(stations.data);
  const [query, setQuery] = useState('');

  const mine = field === 'from' ? search.from : search.to;
  const other = field === 'from' ? search.to : search.from;
  const all = stations.data ?? [];

  const otherNames = new Map<string, string[]>();
  for (const list of [hebrew.data, english.data]) {
    for (const s of list ?? []) otherNames.set(s.stopId, [...(otherNames.get(s.stopId) ?? []), s.name]);
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/trains'));
  // With the other field still empty, the list for it follows straight on
  // (spec 3.2: From, then To), in place of this one.
  const pick = (station: StationRef) => {
    search.pick(field, station);
    if (other === null) {
      router.replace({ pathname: '/trains/station-picker', params: { field: field === 'from' ? 'to' : 'from' } });
      return;
    }
    close();
  };

  function stationRow(station: RailStation, options: { dense?: boolean; key?: string } = {}) {
    const isMine = mine?.id === station.stopId;
    const isOther = other?.id === station.stopId;
    return (
      <ListRow
        key={options.key ?? station.stopId}
        dense={options.dense}
        leading={<StationIcon kind="train" />}
        title={station.name}
        subtitle={isOther ? t('trains.pickSwapsHint') : undefined}
        accessory={isMine ? 'check' : 'none'}
        selected={isMine}
        accessibilityLabel={isOther ? t('trains.a11ySwapStation', { station: isolateName(station.name) }) : undefined}
        onPress={() => pick({ id: station.stopId, name: station.name })}
      />
    );
  }

  const typed = query.trim() !== '';
  const matches = typed ? filterStations(all, query, otherNames) : [];
  const byId = new Map(all.map((s) => [s.stopId, s]));
  const recentStations: RailStation[] = [];
  for (const p of pairs.recent) {
    for (const id of [p.fromId, p.toId]) {
      const station = byId.get(id);
      if (station && !recentStations.includes(station) && recentStations.length < RECENT_STATIONS) recentStations.push(station);
    }
  }

  return (
    <Surface level="bgGrouped" style={styles.container}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.top}>
          <SearchHeader
            onBack={close}
            backLabel={t('common.back')}
            autoFocus
            placeholder={t(field === 'from' ? 'trains.pickerFromPlaceholder' : 'trains.pickerToPlaceholder')}
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery('')}
            clearLabel={t('common.clear')}
          />
        </View>
        <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {stations.isLoading && <Loading />}
          {stations.isError && (
            <EmptyState icon="offline" title={t('trains.errorTitle')} action={{ label: t('common.retry'), onPress: () => void stations.refetch() }} />
          )}
          {typed ? (
            matches.length > 0 ? (
              <ListSection>{matches.map((s) => stationRow(s, { dense: true }))}</ListSection>
            ) : (
              stations.isSuccess && <EmptyState icon="search" title={t('trains.noMatches', { query: query.trim() })} />
            )
          ) : (
            <>
              {nearest !== null && (
                <ListSection title={t('trains.nearest')}>
                  <ListRow
                    leading={<StationIcon kind="train" />}
                    title={nearest.station.name}
                    subtitle={t('trains.distanceAway', { distance: formatDistanceMeters(nearest.meters) })}
                    accessory={mine?.id === nearest.station.stopId ? 'check' : 'none'}
                    selected={mine?.id === nearest.station.stopId}
                    accessibilityLabel={t('trains.a11yNearest', { station: nearest.station.name, distance: formatDistanceMeters(nearest.meters) })}
                    onPress={() => pick({ id: nearest.station.stopId, name: nearest.station.name })}
                  />
                </ListSection>
              )}
              {pairs.saved.length > 0 && (
                <ListSection title={t('trains.savedRoutes')}>
                  {pairs.saved.map((stored) => localizedPair(stored, stations.data)).map((p) => (
                    <ListRow
                      key={`${p.fromId}|${p.toId}`}
                      leading={<LeadingIcon><Icon name="starFill" size="sm" /></LeadingIcon>}
                      title={<PairTitle from={p.fromName} to={p.toName} />}
                      accessibilityLabel={t('trains.a11ySavedRoute', { route: t('trains.routeName', { from: isolateName(p.fromName), to: isolateName(p.toName) }) })}
                      onPress={() => {
                        search.setStations({ id: p.fromId, name: p.fromName }, { id: p.toId, name: p.toName });
                        close();
                      }}
                    />
                  ))}
                </ListSection>
              )}
              {recentStations.length > 0 && (
                <ListSection title={t('trains.recentStations')}>
                  {recentStations.map((s) => stationRow(s, { key: `recent:${s.stopId}` }))}
                </ListSection>
              )}
              {all.length > 0 && (
                <ListSection title={t('trains.allStations')}>{all.map((s) => stationRow(s, { dense: true }))}</ListSection>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  top: { paddingHorizontal: Layout.pageInset, paddingTop: Space.sm },
  content: { paddingHorizontal: Layout.pageInset, gap: Layout.sectionGap, paddingTop: Space.lg, paddingBottom: Layout.sectionGap },
});
