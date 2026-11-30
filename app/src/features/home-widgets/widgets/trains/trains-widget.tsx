import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Banner, Icon, Layout, LeadingIcon, ListRow, ListSection } from '@/design-system';
import { pairKey, reversePair } from '@/features/trains/train-pairs';
import { useTrainPairs } from '@/features/trains/train-pairs-context';

import type { HomeWidgetContext } from '../../registry';

import { DEFAULT_TRAINS_OPTIONS, shownPairs, type TrainsWidgetOptions } from './trains-options';
import { TrainPairRow } from './trains-pair-row';

/**
 * The rider's train routes, saved ones first and then recent searches, each
 * with its next departures, and a last row into the full timetable.
 *
 * Reversing a route lasts for this visit only: the direction a route is
 * stored in is the one the rider last searched, and a peek at the way back
 * is not a search.
 *
 * Only on the page once the rider saves a route or adds it themselves; with
 * nothing to show, it says how to fill it rather than vanishing from a page
 * the rider put it on.
 */
export function TrainsWidget({ options = DEFAULT_TRAINS_OPTIONS }: {
  options?: TrainsWidgetOptions;
  context?: HomeWidgetContext;
}) {
  const { t } = useTranslation();
  const { saved, recent, ready } = useTrainPairs();
  const [reversed, setReversed] = useState<ReadonlySet<string>>(() => new Set());

  // Stored routes load in a moment; the empty state must not flash first.
  if (!ready) return null;

  const shown = shownPairs(saved, recent, options);
  const openSearch = () => router.push('/trains');

  if (shown.length === 0) {
    return (
      <View style={styles.empty}>
        <ListSection title={t('homeWidgets.trainsTitle')} />
        <Banner
          icon="train"
          title={t('trains.widgetEmptyTitle')}
          message={t('trains.widgetEmptyMessage')}
          action={{ label: t('trains.searchTrains'), onPress: openSearch }}
        />
      </View>
    );
  }

  function reverse(key: string) {
    const item = shown.find((entry) => pairKey(entry.pair) === key);
    const next = new Set(reversed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setReversed(next);
    if (item) {
      const pair = next.has(key) ? reversePair(item.pair) : item.pair;
      AccessibilityInfo.announceForAccessibility(t('trains.a11yReversed', { from: pair.fromName, to: pair.toName }));
    }
  }

  return (
    <ListSection title={t('homeWidgets.trainsTitle')} footer={t('trains.widgetRemoveHint')}>
      {shown.map((item) => {
        const key = pairKey(item.pair);
        return <TrainPairRow key={key} shown={item} reversed={reversed.has(key)} onReverse={() => reverse(key)} />;
      })}
      <ListRow
        leading={<LeadingIcon><Icon name="search" size="sm" weight="medium" /></LeadingIcon>}
        title={t('trains.searchTrains')}
        accessory="chevron"
        onPress={openSearch}
      />
    </ListSection>
  );
}

const styles = StyleSheet.create({
  empty: {
    gap: Layout.headerToGroup,
  },
});
