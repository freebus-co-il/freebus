import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { ApiError } from '@/api/client';
import { useNextTrains } from '@/api/rail';
import type { RailJourney } from '@/api/rail-types';
import { Chip, Icon, IconButton, ListRow, Motion, Radius, Size, Skeleton, Space, Text, useReduceMotion } from '@/design-system';
import { LEAVE_COUNTDOWN_MAX_MINUTES, minutesUntil } from '@/features/results/itinerary-facts';
import { reversePair, type TrainPair } from '@/features/trains/train-pairs';
import { useTrainPairs } from '@/features/trains/train-pairs-context';
import { useNow } from '@/hooks/use-now';
import { formatClockTime, formatDurationMinutes } from '@/lib/format';

import { chipJourneys, daysUntilDeparture, departureYmd, TRAIN_CHIPS } from './trains-departures';
import type { ShownPair } from './trains-options';

/** Width of a loading chip: about one "07:12" chip, so the row keeps its
 *  shape when the times arrive. */
const SKELETON_CHIP_WIDTH = 56;
/** Height of the loading facts line: one footnote line. */
const SKELETON_FACTS_HEIGHT = 12;

const FACTS_SEPARATOR = ' · ';

function routeName(t: TFunction, pair: TrainPair): string {
  return t('trains.routeName', { from: pair.fromName, to: pair.toName });
}

/**
 * Long press asks before removing or hiding: the row is a shortcut the rider
 * built, and a stray press on a scrolling page must not undo it. `ListRow`
 * already confirms the press with a haptic.
 */
function useConfirmRemove() {
  const { t } = useTranslation();
  const { toggleSaved, removeRecent } = useTrainPairs();
  return ({ pair, saved }: ShownPair, route: string) => {
    Alert.alert(t(saved ? 'trains.removeSavedTitle' : 'trains.hideRecentTitle', { route }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t(saved ? 'trains.remove' : 'trains.hide'),
        style: 'destructive',
        onPress: () => (saved ? toggleSaved(pair) : removeRecent(pair)),
      },
    ]);
  };
}

/** "Direct", "Change at Lod", "2 changes". */
function changesText(t: TFunction, journey: RailJourney): string {
  if (journey.transfers === 0) return t('trains.direct');
  const station = journey.legs[0]?.to.name;
  if (journey.transfers === 1 && station !== undefined) return t('trains.changeAt', { station });
  return t('trains.changes', { count: journey.transfers });
}

/** The chip's label: a clock time today, else the day it is on. */
function chipLabel(t: TFunction, journey: RailJourney, now: Date, lang: string): string {
  const time = formatClockTime(journey.departureTime);
  const days = daysUntilDeparture(journey, now);
  if (days <= 0) return time;
  if (days === 1) return t('trains.chipTomorrow', { time });
  const day = new Date(journey.departureTime).toLocaleDateString(lang, { weekday: 'short', timeZone: 'Asia/Jerusalem' });
  return t('trains.chipDay', { day, time });
}

/** Mounted once this direction has loaded, so the reverse button finds the
 *  other direction already cached and answers at once. */
function PrefetchReverse({ pair }: { pair: TrainPair }) {
  useNextTrains(pair.toId, pair.fromId, TRAIN_CHIPS);
  return null;
}

/** The route's two names, each its own view keyed by station, so reversing
 *  moves the names past each other rather than swapping their text. */
function PairTitle({ pair, saved }: { pair: TrainPair; saved: boolean }) {
  const reduceMotion = useReduceMotion();
  const layout = reduceMotion ? undefined : LinearTransition.springify().duration(Motion.snappy.duration).dampingRatio(Motion.snappy.dampingRatio);
  return (
    <View style={styles.title}>
      {saved && <Icon name="starFill" size="xs" color="accent" />}
      <Animated.View key={pair.fromId} layout={layout} style={styles.name}>
        <Text variant="callout" emphasized numberOfLines={1}>{pair.fromName}</Text>
      </Animated.View>
      <Icon name="arrowForward" size="xs" color="textSecondary" />
      <Animated.View key={pair.toId} layout={layout} style={styles.name}>
        <Text variant="callout" emphasized numberOfLines={1}>{pair.toName}</Text>
      </Animated.View>
    </View>
  );
}

/**
 * One route on the Trains widget: its next trains as time chips, each opening
 * the day's timetable at that train, and a button that flips the direction
 * for this visit. The row itself opens the timetable from now.
 */
export function TrainPairRow({ shown, reversed, onReverse }: {
  shown: ShownPair;
  reversed: boolean;
  onReverse: () => void;
}) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const confirmRemove = useConfirmRemove();
  const pair = reversed ? reversePair(shown.pair) : shown.pair;
  const query = useNextTrains(pair.fromId, pair.toId, TRAIN_CHIPS);
  const gone = query.error instanceof ApiError && query.error.statusCode === 404;
  const { journeys, laterDay } = chipJourneys(gone ? [] : (query.data ?? []), now);
  const loading = query.isPending && !gone;
  const route = routeName(t, pair);
  const first = journeys[0];
  const minutes = first ? minutesUntil(first.departureTime, now) : null;
  const soon = !laterDay && minutes !== null && minutes <= LEAVE_COUNTDOWN_MAX_MINUTES;

  let facts: string | null = null;
  let offline = false;
  if (gone) facts = t('trains.stationGone');
  else if (loading) facts = null;
  else if (query.isError && first) {
    offline = true;
    facts = t('trains.updatedAt', { time: formatClockTime(new Date(query.dataUpdatedAt).toISOString()) });
  } else if (query.isError) facts = t('trains.loadFailed');
  else if (laterDay || !first) facts = t('trains.noMoreToday');
  else {
    const parts = [changesText(t, first), formatDurationMinutes(first.durationSeconds)];
    // Not at zero: "Next in 0 min" says nothing the chip does not.
    if (soon && minutes !== null && minutes >= 1) parts.unshift(t('trains.nextIn', { count: minutes }));
    facts = parts.join(FACTS_SEPARATOR);
  }

  const openDay = (journey: RailJourney) => router.push({
    pathname: '/trains',
    params: { from: pair.fromId, to: pair.toId, date: departureYmd(journey), at: journey.departureTime },
  });

  const spokenRoute = shown.saved ? t('trains.a11ySavedRoute', { route }) : route;
  const times = journeys.map((journey) => chipLabel(t, journey, now, i18n.language));
  const accessibilityLabel = times.length > 0
    ? t('trains.a11yWidgetRow', { route: spokenRoute, times: times.join(', '), facts: facts ?? '' })
    : [spokenRoute, facts].filter((part) => part !== null).join('. ');

  return (
    <ListRow
      onPress={gone ? undefined : () => router.push({ pathname: '/trains', params: { from: pair.fromId, to: pair.toId } })}
      onLongPress={() => confirmRemove(shown, route)}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={gone ? undefined : t('trains.a11yWidgetRowHint')}
      title={<PairTitle pair={pair} saved={shown.saved} />}
      trailing={
        <IconButton icon="swap" variant="plain" size="sm" color="textSecondary" accessibilityLabel={t('trains.reverse')} onPress={onReverse} />
      }
      trailingAlign="title"
      accessory="none"
      subtitle={
        <View style={styles.subtitle}>
          {query.isSuccess && <PrefetchReverse pair={pair} />}
          {loading ? (
            <View style={styles.chips}>
              {Array.from({ length: TRAIN_CHIPS }, (_, index) => (
                <Skeleton key={index} width={SKELETON_CHIP_WIDTH} height={Size.control.sm} radius={Radius.full} />
              ))}
            </View>
          ) : journeys.length > 0 && (
            <View style={styles.chips}>
              {journeys.map((journey, index) => (
                <Chip
                  key={journey.id}
                  label={times[index]!}
                  filled={index === 0 && soon}
                  accessibilityLabel={t('trains.a11yChipTrain', { time: times[index] })}
                  accessibilityHint={t('trains.a11yChipHint')}
                  onPress={() => openDay(journey)}
                />
              ))}
            </View>
          )}
          {loading ? (
            <Skeleton width="50%" height={SKELETON_FACTS_HEIGHT} />
          ) : facts !== null && (
            <View style={styles.facts}>
              {offline && <Icon name="offline" size="xs" color="textSecondary" />}
              <Text variant="footnote" color="textSecondary" numeric numberOfLines={1} style={styles.factsText}>{facts}</Text>
            </View>
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
  },
  name: {
    flexShrink: 1,
  },
  subtitle: {
    gap: Space.sm,
    marginTop: Space.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  facts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
  },
  factsText: {
    flexShrink: 1,
  },
});
