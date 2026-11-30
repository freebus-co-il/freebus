import type { UseQueryResult } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo, FlatList, RefreshControl, StyleSheet, View,
  type LayoutChangeEvent, type StyleProp, type ViewStyle, type ViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOffline, isOutsideServiceWindow, isStationGone, useNextTrainDay } from '@/api/rail';
import type { RailJourney, RailTimetableResponse } from '@/api/rail-types';
import {
  Banner, Button, EmptyState, GroupedItemSeparator, Icon, Layout, Size, Skeleton, SkeletonRow, Space, Text, Type,
  useColors, useGroupedItemStyle, useReduceMotion,
} from '@/design-system';
import { useNow } from '@/hooks/use-now';
import { formatCalendarDay, formatLocalTime } from '@/lib/format';
import { addDaysYmd, israelIso } from '@/lib/israel-time';

import { formatMinutes } from './date-time-sheet';
import { anchorFor, arrivesFirstId } from './journey-facts';
import { isolateName } from './station-names';
import { anchorOffset, listIdentity, rowLayoutsFor, type RowLayoutStore } from './row-offsets';
import { NowPill } from './now-pill';
import type { StationField, StationRef, TrainTimeMode } from './train-search-context';
import { TrainJourneyRow } from './train-journey-row';

const SKELETON_ROWS = 6;
/** Arrive-by lands with two earlier options above the anchor (design spec 2.2). */
const ARRIVE_BY_ROWS_ABOVE = 2;
/** FlatList's own default first render, kept below the anchor too. */
const DEFAULT_RENDER = 10;
/** How long the opening scroll keeps re-aiming as rows above it lay out. */
const ANCHOR_SETTLE_MS = 1000;
/** Long enough for the rows scrolled near to lay out before aiming again. */
const SCROLL_RETRY_MS = 50;
/** Room under the last row for the floating Now pill, so it never covers
 *  "Next day" at the end of today's list. */
const NOW_PILL_CLEARANCE = Size.control.sm + Space.lg * 2;
/** The day title's placeholder is as tall as the title's own line. */
const TITLE_SKELETON_HEIGHT = Type.subheadline.lineHeight;

const ms = (iso: string) => new Date(iso).getTime();

type TrainJourneyListProps = {
  query: UseQueryResult<RailTimetableResponse>;
  from: StationRef | null;
  to: StationRef | null;
  dateYmd: string;
  todayYmd: string;
  timeMinutes: number | null;
  mode: TrainTimeMode;
  focusIso: string | null;
  onChooseStation: (field: StationField) => void;
  onChangeDate: (dateYmd: string) => void;
  onOpenJourney: (journey: RailJourney) => void;
};

/**
 * The whole service day between two stations, opened at the train that
 * matters (PM 1): past trains stay above it, dimmed. Every state of the
 * results area lives here, as the list's empty component, so the search form
 * above stays usable in all of them.
 */
export function TrainJourneyList(props: TrainJourneyListProps) {
  const { query, from, to, dateYmd, todayYmd, timeMinutes, mode, focusIso } = props;
  const { t } = useTranslation();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const groupedItem = useGroupedItemStyle();
  const now = useNow();
  const listRef = useRef<FlatList<RailJourney>>(null);

  const journeys = query.data?.journeys ?? [];
  const isToday = dateYmd === todayYmd;
  const timeMs = timeMinutes === null ? null : ms(israelIso(dateYmd, timeMinutes));
  const focusMs = focusIso === null ? null : ms(focusIso);
  const anchor = anchorFor(journeys, { mode, timeMs, focusMs, isToday, nowMs: now.getTime() });
  const nextIndex = isToday ? journeys.findIndex((j) => ms(j.departureTime) >= now.getTime()) : -1;
  const allGone = isToday && journeys.length > 0 && nextIndex < 0;
  const windowStart = mode === 'departAfter' && timeMs !== null ? timeMs : isToday ? now.getTime() : null;
  const firstArrivalId = windowStart === null ? null : arrivesFirstId(journeys, windowStart);
  const lastInTime = anchor?.arriveBy && timeMinutes !== null ? formatMinutes(timeMinutes) : null;

  const empty = query.isSuccess && journeys.length === 0;
  const nextDay = useNextTrainDay(from?.id ?? null, to?.id ?? null, dateYmd, empty || allGone);

  // Every scroll goes through here and checks the list as it is NOW: a
  // delayed scroll can outlive the rows it was aimed at (To cleared, a new
  // day loading), and `scrollToIndex` throws on an empty or shorter list.
  function scrollTo(index: number, animated: boolean) {
    const list = listRef.current;
    const count = list?.props.data?.length ?? 0;
    if (!list || count === 0 || index < 0 || index >= count) return;
    list.scrollToIndex({ index, viewPosition: 0, animated });
  }

  const pending = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (run: () => void, delayMs: number) => {
    pending.current.push(setTimeout(run, delayMs));
  };

  // Re-anchored for each new question (stations, day, time, mode, a chosen
  // train), never for the background refetch, so a rider who scrolled away
  // is not yanked back.
  const queryKey = [from?.id, to?.id, dateYmd, timeMinutes, mode, focusIso].join('|');
  useEffect(() => () => {
    pending.current.forEach(clearTimeout);
    pending.current = [];
  }, [queryKey]);
  // The anchor is aimed at its measured top, and aimed again as the rows
  // above it finish laying out (each one can move it), until the list
  // settles or the rider takes over. Measurements belong to one list (one
  // pair on one day, see `listIdentity`): the list remounts when that
  // changes, so no offset of the previous list's rows can survive into it.
  const listKey = listIdentity(from?.id ?? null, to?.id ?? null, dateYmd);
  const layouts = useRef<RowLayoutStore | null>(null);
  const rowsOf = (list: string) => {
    layouts.current = rowLayoutsFor(layouts.current, list);
    return layouts.current.rows;
  };
  const pendingAnchor = useRef<number | null>(null);
  /** Aims only once the anchor row's own layout in THIS list has arrived. */
  function applyAnchor() {
    const index = pendingAnchor.current;
    if (index === null) return;
    const offset = anchorOffset(rowsOf(listKey), index);
    if (offset !== null) listRef.current?.scrollToOffset({ offset, animated: false });
  }
  // Stable per list, so the cells (context consumers) do not all re-render
  // on every tick of the clock.
  const onRowLayout = useCallback((index: number, y: number, height: number) => {
    rowsOf(listKey).set(index, { y, height });
    const anchorIndex = pendingAnchor.current;
    if (anchorIndex !== null && index <= anchorIndex) later(applyAnchor, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);
  useEffect(() => () => {
    pendingAnchor.current = null;
  }, [queryKey]);

  const anchoredKey = useRef<string | null>(null);
  const target = anchor === null ? 0 : anchor.arriveBy ? Math.max(0, anchor.index - ARRIVE_BY_ROWS_ABOVE) : anchor.index;
  useEffect(() => {
    if (!query.isSuccess || !from || !to || anchoredKey.current === queryKey) return;
    anchoredKey.current = queryKey;
    // A jump, never an animation: the rider should not watch 40 rows fly by.
    pendingAnchor.current = target;
    later(applyAnchor, 0);
    later(() => {
      // A row that never laid out (it should, it is rendered on the first
      // pass) falls back to the list's own estimate rather than no scroll.
      if (pendingAnchor.current !== null && anchorOffset(rowsOf(listKey), pendingAnchor.current) === null) {
        scrollTo(pendingAnchor.current, false);
      }
      pendingAnchor.current = null;
    }, ANCHOR_SETTLE_MS);
    AccessibilityInfo.announceForAccessibility(
      t('trains.a11yShowing', { from: isolateName(from.name), to: isolateName(to.name), day: formatCalendarDay(dateYmd) }),
    );
  });

  // Whether the next train is on screen, for the Now pill.
  const [visibleRange, setVisibleRange] = useState<{ first: number; last: number } | null>(null);
  // Stable for the list's lifetime: FlatList refuses a changed callback.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<RailJourney>[] }) => {
    const indices = viewableItems.map((item) => item.index).filter((i): i is number => i !== null);
    setVisibleRange(indices.length === 0 ? null : { first: Math.min(...indices), last: Math.max(...indices) });
  }, []);
  const pillShown = nextIndex >= 0 && visibleRange !== null && (nextIndex < visibleRange.first || nextIndex > visibleRange.last);

  const realtimeKnown = journeys.some((j) => j.legs.some((leg) => leg.realtime !== null));
  const staleSince = query.isError && query.data !== undefined ? formatLocalTime(new Date(query.dataUpdatedAt)) : null;
  const nextDayYmd = nextDay.data ?? null;
  const nextDayLabel = nextDayYmd === null ? t('trains.nextDay') : t('trains.showNextTrains', { day: formatCalendarDay(nextDayYmd, 'short') });
  const goNextDay = () => props.onChangeDate(nextDayYmd ?? addDaysYmd(dateYmd, 1));

  function renderEmpty() {
    if (!from || !to) {
      return (
        <EmptyState
          icon="train"
          title={t('trains.needBothTitle')}
          message={t('trains.needBothMessage')}
          action={{ label: t('trains.chooseStation'), onPress: () => props.onChooseStation(from ? 'to' : 'from') }}
        />
      );
    }
    if (query.isLoading) {
      return (
        <View>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <View key={i} style={groupedItem(i, SKELETON_ROWS)}><SkeletonRow /></View>
          ))}
        </View>
      );
    }
    if (query.isError) {
      if (isOutsideServiceWindow(query.error)) {
        return (
          <EmptyState
            icon="calendar"
            title={t('trains.outsideWindowTitle')}
            message={t('trains.outsideWindowMessage')}
            action={{ label: t('trains.backToToday'), onPress: () => props.onChangeDate(todayYmd) }}
          />
        );
      }
      if (isStationGone(query.error)) {
        // The 404 names the id it did not find; pick that field to replace.
        const field: StationField = query.error.message.includes(to.id) && !query.error.message.includes(from.id) ? 'to' : 'from';
        return (
          <EmptyState
            icon="train"
            title={t('trains.stationGoneTitle')}
            message={t('trains.stationGoneMessage')}
            action={{ label: t('trains.chooseStation'), onPress: () => props.onChooseStation(field) }}
          />
        );
      }
      const offline = isOffline(query.error);
      return (
        <EmptyState
          icon={offline ? 'offline' : 'error'}
          title={t(offline ? 'trains.offlineTitle' : 'trains.errorTitle')}
          message={t(offline ? 'trains.offlineMessage' : 'trains.errorMessage')}
          action={{ label: t('common.retry'), onPress: () => void query.refetch() }}
        />
      );
    }
    return (
      <EmptyState
        icon="calendar"
        title={t('trains.noTrainsTitle')}
        message={t('trains.noTrainsMessage', { date: formatCalendarDay(dateYmd) })}
        action={{ label: nextDayLabel, onPress: goNextDay }}
        secondaryAction={dateYmd > todayYmd ? { label: t('trains.previousDay'), onPress: () => props.onChangeDate(addDaysYmd(dateYmd, -1)) } : undefined}
      />
    );
  }

  const hasRows = journeys.length > 0;
  const header = (
    <View style={styles.header}>
      {hasRows && dateYmd > todayYmd && (
        <Button
          variant="secondary"
          size="md"
          label={t('trains.previousDay')}
          onPress={() => props.onChangeDate(addDaysYmd(dateYmd, -1))}
          style={styles.dayButton}
        />
      )}
      {staleSince !== null && (
        <View style={styles.stale}>
          <Icon name="offline" size="xs" color="textSecondary" />
          <Text variant="footnote" color="textSecondary">{t('trains.updatedAt', { time: staleSince })}</Text>
        </View>
      )}
      {from && to && (query.isLoading ? (
        <View style={styles.sectionTitle}><Skeleton width="40%" height={TITLE_SKELETON_HEIGHT} /></View>
      ) : hasRows ? (
        <Text variant="subheadline" emphasized color="textSecondary" accessibilityRole="header" style={styles.sectionTitle}>
          {formatCalendarDay(dateYmd)}
        </Text>
      ) : null)}
    </View>
  );

  const footer = hasRows ? (
    <View style={styles.footer}>
      {allGone && (
        <Banner icon="info" title={t('trains.noMoreToday')} action={{ label: nextDayLabel, onPress: goNextDay }} style={styles.banner} />
      )}
      {!realtimeKnown && <Text variant="footnote" color="textSecondary" style={styles.footnote}>{t('trains.scheduledFooter')}</Text>}
      {!allGone && (
        <Button variant="secondary" size="md" label={t('trains.nextDay')} onPress={() => props.onChangeDate(addDaysYmd(dateYmd, 1))} style={styles.nextDay} />
      )}
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      <RowLayoutContext.Provider value={onRowLayout}>
      <FlatList
        ref={listRef}
        key={listKey}
        CellRendererComponent={MeasuredCell}
        onScrollBeginDrag={() => {
          pendingAnchor.current = null;
        }}
        data={from && to ? journeys : []}
        // Everything up to the anchor renders on the first pass, so its
        // position is measured, not estimated, and it lands as the first
        // fully visible row whatever the row heights.
        initialNumToRender={Math.max(DEFAULT_RENDER, target + DEFAULT_RENDER)}
        keyExtractor={(journey) => journey.id}
        renderItem={({ item, index }) => (
          <TrainJourneyRow
            journey={item}
            now={now}
            past={ms(item.departureTime) < now.getTime()}
            tags={{ arrivesFirst: item.id === firstArrivalId, lastInTime: anchor?.index === index ? lastInTime : null }}
            onPress={() => props.onOpenJourney(item)}
            style={groupedItem(index, journeys.length)}
          />
        )}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={renderEmpty()}
        contentContainerStyle={{ paddingTop: Space.xs, paddingBottom: Layout.sectionGap + insets.bottom + (isToday ? NOW_PILL_CLEARANCE : 0) }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          // A row not yet measured cannot be scrolled to exactly: go near it so
          // it renders and measures, then aim again.
          listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
          later(() => scrollTo(index, false), SCROLL_RETRY_MS);
        }}
        refreshControl={
          from && to ? (
            <RefreshControl refreshing={query.isRefetching && !query.isLoading} onRefresh={() => void query.refetch()} tintColor={colors.textSecondary} />
          ) : undefined
        }
      />
      </RowLayoutContext.Provider>
      {pillShown && <NowPill above={nextIndex < visibleRange!.first} onPress={() => scrollTo(nextIndex, !reduceMotion)} />}
    </View>
  );
}

const VIEWABILITY = { itemVisiblePercentThreshold: 50 };

const RowLayoutContext = createContext<((index: number, y: number, height: number) => void) | null>(null);

type CellProps = {
  index: number;
  style?: StyleProp<ViewStyle>;
  onLayout?: (event: LayoutChangeEvent) => void;
  children?: ReactNode;
};

/** The list's own cell, also reporting where it sits: a cell is a direct
 *  child of the scroll content, so its `y` is the offset that shows it at
 *  the top. Module-level, so the list never remounts its cells. */
function MeasuredCell({ index, style, onLayout, children }: CellProps) {
  const report = useContext(RowLayoutContext);
  return (
    <View
      style={style}
      onLayout={(event) => {
        onLayout?.(event);
        report?.(index, event.nativeEvent.layout.y, event.nativeEvent.layout.height);
      }}
    >
      {children}
    </View>
  );
}

function Separator() {
  return <GroupedItemSeparator leading={false} />;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { gap: Space.sm },
  dayButton: { alignSelf: 'center', marginBottom: Space.lg },
  stale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Layout.pageInset + Layout.rowPaddingH,
  },
  sectionTitle: { paddingHorizontal: Layout.pageInset + Layout.rowPaddingH, marginBottom: Layout.headerToGroup },
  footer: { paddingHorizontal: Layout.pageInset, marginTop: Layout.groupFooterGap },
  banner: { marginBottom: Space.md },
  footnote: { paddingHorizontal: Layout.rowPaddingH },
  nextDay: { alignSelf: 'center', marginTop: Space.xxl },
});
