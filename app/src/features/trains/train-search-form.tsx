import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import {
  Border, Card, Chip, IconButton, Layout, Motion, Opacity, Radius, Separator, Size, Space, Text,
  useColors, useReduceMotion,
} from '@/design-system';
import { formatCalendarDay } from '@/lib/format';
import { addDaysYmd } from '@/lib/israel-time';

import { formatMinutes } from './date-time-sheet';
import type { StationField, StationRef, TrainTimeMode } from './train-search-context';

/** The origin ring and destination square of `app/results.tsx`, copied: they
 *  are local constants there. Drawn shapes, so sized here. */
const PLACE_GLYPH = Space.sm;
const DESTINATION_GLYPH_CORNER = 2;

const SPRING = { duration: Motion.snappy.duration, dampingRatio: Motion.snappy.dampingRatio };

type TrainSearchFormProps = {
  from: StationRef | null;
  to: StationRef | null;
  dateYmd: string;
  todayYmd: string;
  timeMinutes: number | null;
  mode: TrainTimeMode;
  onPickStation: (field: StationField) => void;
  onSwap: () => void;
  onSetDate: (dateYmd: string) => void;
  onOpenDate: () => void;
  onOpenTime: () => void;
  onClearTime: () => void;
};

/** What the time chip says: now / any time, or the chosen time and mode. */
export function timeChipLabel(t: TFunction, timeMinutes: number | null, mode: TrainTimeMode, isToday: boolean): string {
  if (timeMinutes === null) return isToday ? t('trains.timeNow') : t('trains.anyTime');
  const time = formatMinutes(timeMinutes);
  return mode === 'arriveBy' ? t('trains.arriveByTime', { time }) : t('trains.leaveAtTime', { time });
}

/**
 * The fixed top of the trains screen: From and To with a swap button, and the
 * day and time chips. It never scrolls, so the rider always sees which pair
 * and day the list below belongs to.
 */
export function TrainSearchForm(props: TrainSearchFormProps) {
  const { from, to, dateYmd, todayYmd, timeMinutes, mode } = props;
  const { t } = useTranslation();
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const [rowDistance, setRowDistance] = useState(0);
  const fromShift = useSharedValue(0);
  const toShift = useSharedValue(0);
  const turn = useSharedValue(0);
  const fromStyle = useAnimatedStyle(() => ({ transform: [{ translateY: fromShift.get() }] }));
  const toStyle = useAnimatedStyle(() => ({ transform: [{ translateY: toShift.get() }] }));
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  const isToday = dateYmd === todayYmd;
  const tomorrowYmd = addDaysYmd(todayYmd, 1);
  const otherDate = !isToday && dateYmd !== tomorrowYmd;
  const timeLabel = timeChipLabel(t, timeMinutes, mode, isToday);

  // The names swap at once and each lands from where the other one was, so
  // they read as crossing; the glyph turns half a circle.
  function swap() {
    props.onSwap();
    if (reduceMotion) return;
    fromShift.set(rowDistance);
    toShift.set(-rowDistance);
    fromShift.set(withSpring(0, SPRING));
    toShift.set(withSpring(0, SPRING));
    turn.set(withSpring(turn.get() + 180, SPRING));
  }

  const rowStyle = ({ pressed }: { pressed: boolean }) => [styles.fieldRow, pressed && Platform.OS === 'ios' && { opacity: Opacity.pressed }];

  function field(which: StationField, station: StationRef | null) {
    const label = station
      ? t(which === 'from' ? 'trains.a11yFrom' : 'trains.a11yTo', { station: station.name })
      : t(which === 'from' ? 'trains.a11yFromEmpty' : 'trains.a11yToEmpty');
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t('trains.a11yChangeStation')}
        onPress={() => props.onPickStation(which)}
        android_ripple={{ color: colors.fillPressed }}
        style={rowStyle}
        onLayout={which === 'from' ? (e) => setRowDistance(e.nativeEvent.layout.height) : undefined}
      >
        {which === 'from'
          ? <View style={[styles.originGlyph, { borderColor: colors.textPrimary }]} />
          : <View style={[styles.destinationGlyph, { backgroundColor: colors.textPrimary }]} />}
        <Animated.View style={[styles.fieldText, which === 'from' ? fromStyle : toStyle]}>
          <Text variant="caption1" color="textSecondary">{t(which === 'from' ? 'trains.from' : 'trains.to')}</Text>
          <Text variant="headline" numberOfLines={2} color={station ? 'textPrimary' : 'textSecondary'}>
            {station ? station.name : t('trains.chooseStation')}
          </Text>
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <View style={styles.region}>
      <Card padded={false} style={styles.card}>
        <View style={styles.cardRow}>
          <View style={styles.fields}>
            {field('from', from)}
            {rowDistance > 0 && (
              <View
                style={[styles.connector, {
                  backgroundColor: colors.separator,
                  top: (rowDistance + PLACE_GLYPH) / 2 + Space.xxs,
                  height: rowDistance - PLACE_GLYPH - Space.xxs * 2,
                }]}
              />
            )}
            <Separator insetStart={PLACE_GLYPH + Space.md} />
            {field('to', to)}
          </View>
          <Animated.View style={turnStyle}>
            <IconButton
              icon="swap"
              variant="plain"
              size="md"
              color="textPrimary"
              accessibilityLabel={t('trains.swap')}
              disabled={!from || !to}
              onPress={swap}
            />
          </Animated.View>
        </View>
      </Card>
      {/* Wrapped, not a sideways scroll: the time chip is the one riders
          change most, and in English it fell off the screen's edge. */}
      <View style={styles.chips}>
        <Chip label={t('trains.today')} selected={isToday} onPress={() => props.onSetDate(todayYmd)} />
        <Chip label={t('trains.tomorrow')} selected={dateYmd === tomorrowYmd} onPress={() => props.onSetDate(tomorrowYmd)} />
        <Chip
          icon="calendar"
          menu
          label={otherDate ? formatCalendarDay(dateYmd, 'short') : t('trains.pickDate')}
          selected={otherDate}
          onPress={props.onOpenDate}
        />
        <Chip
          icon="time"
          menu
          label={timeLabel}
          accessibilityLabel={t('trains.a11yTimeChip', { value: timeLabel })}
          onPress={props.onOpenTime}
        />
        {timeMinutes !== null && (
          <IconButton icon="close" variant="plain" size="sm" color="textSecondary" accessibilityLabel={t('trains.timeReset')} onPress={props.onClearTime} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  region: { paddingHorizontal: Layout.pageInset },
  card: { marginTop: Space.sm },
  cardRow: { flexDirection: 'row', alignItems: 'center', paddingStart: Layout.rowPaddingH, paddingEnd: Space.xs },
  fields: { flex: 1 },
  fieldRow: {
    minHeight: Size.row.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingVertical: Space.sm,
  },
  fieldText: { flex: 1, gap: Space.xxs },
  originGlyph: { width: PLACE_GLYPH, height: PLACE_GLYPH, borderRadius: Radius.full, borderWidth: Border.selected },
  destinationGlyph: { width: PLACE_GLYPH, height: PLACE_GLYPH, borderRadius: DESTINATION_GLYPH_CORNER },
  // Under the ring, down to the square, centred on both.
  connector: {
    position: 'absolute',
    start: (PLACE_GLYPH - Border.default) / 2,
    width: Border.default,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, paddingVertical: Space.md, alignItems: 'center' },
});
