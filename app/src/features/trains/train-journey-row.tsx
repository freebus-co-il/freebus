import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import type { RailJourney } from '@/api/rail-types';
import { ListRow, Opacity, Space, Tag, Text } from '@/design-system';
import { formatClockTime, formatDurationMinutes } from '@/lib/format';

import { countdownText, FACTS_SEPARATOR, journeyFacts, journeyRowLabel, type RowTags } from './journey-copy';
import { delayMinutes, hasTightChange } from './journey-facts';
import { TimePair } from './time-pair';

/** From this Dynamic Type scale the duration leaves the times' line, so the
 *  times never have to truncate. */
const LARGE_TEXT_SCALE = 1.35;

type TrainJourneyRowProps = {
  journey: RailJourney;
  now: Date;
  /** Already left (today only): drawn dimmed, still tappable. */
  past: boolean;
  tags: RowTags;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * One train (or connection) of the day: times and duration, then changes,
 * train number, destination and countdown, then any tags. A past row dims its
 * content and its ink, never the row itself: the row paints its own slice of
 * the group, and fading that would show the page through it.
 */
export function TrainJourneyRow({ journey, now, past, tags, onPress, style }: TrainJourneyRowProps) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const large = fontScale >= LARGE_TEXT_SCALE;
  const duration = formatDurationMinutes(journey.durationSeconds);
  const delay = delayMinutes(journey);
  const predictedIso = journey.legs[0]?.realtime?.predictedDeparture ?? null;
  const countdown = countdownText(t, journey, now);
  const facts = journeyFacts(t, journey);
  if (large) facts.unshift(duration);
  const tight = hasTightChange(journey);
  const showTags = tags.arrivesFirst || tight || tags.lastInTime !== null || delay !== null;

  const title = (
    <View style={[styles.titleLine, past && styles.dimmed]}>
      <TimePair
        departure={formatClockTime(journey.departureTime)}
        arrival={formatClockTime(journey.arrivalTime)}
        predicted={delay !== null && predictedIso !== null ? formatClockTime(predictedIso) : null}
        variant="title3"
        iconSize="sm"
        color={past ? 'textSecondary' : undefined}
      />
      <View style={styles.grow} />
      {!large && <Text variant="callout" color="textSecondary" numeric>{duration}</Text>}
    </View>
  );

  const subtitle = (
    <View style={past && styles.dimmed}>
      <View style={styles.factsLine}>
        <Text variant="footnote" color="textSecondary" numberOfLines={1} numeric style={styles.grow}>
          {facts.join(FACTS_SEPARATOR)}
        </Text>
        {countdown !== null && (
          <Text variant="footnote" emphasized={!countdown.past} numeric color={countdown.past ? 'textSecondary' : 'textPrimary'}>
            {countdown.text}
          </Text>
        )}
      </View>
      {showTags && (
        <View style={styles.tagsLine}>
          {tags.arrivesFirst && <Tag label={t('trains.arrivesFirst')} tone="live" icon="check" />}
          {tight && <Tag label={t('trains.tightChange')} tone="warning" icon="warning" />}
          {tags.lastInTime !== null && <Tag label={t('trains.lastInTime', { time: tags.lastInTime })} tone="neutral" icon="time" />}
          {delay !== null && <Tag label={t('trains.delay', { count: delay })} tone="danger" />}
        </View>
      )}
    </View>
  );

  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      accessory="chevron"
      trailingAlign="title"
      onPress={onPress}
      accessibilityLabel={journeyRowLabel(t, journey, now, past, tags)}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: Space.sm },
  grow: { flex: 1 },
  factsLine: { flexDirection: 'row', gap: Space.sm, marginTop: Space.xxs },
  tagsLine: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs, marginTop: Space.xs },
  dimmed: { opacity: Opacity.done },
});
