import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { RailJourney, RailLeg } from '@/api/rail-types';
import { Collapsible } from '@/components/collapsible';
import { Card, Icon, Layout, LeadingIcon, ListRow, ListSection, Space, Tag, Text } from '@/design-system';
import { formatHeadsign } from '@/features/results/itinerary-facts';
import { StopSpineRow } from '@/features/lines/stop-spine';
import { formatCalendarDay, formatClockTime, formatDurationMinutes } from '@/lib/format';
import { routeColor } from '@/lib/route-color';

import { changesText, countdownText, FACTS_SEPARATOR } from './journey-copy';
import { changeWaits, delayMinutes, TIGHT_CHANGE_SECONDS } from './journey-facts';
import { IntermediateStopsRow } from './intermediate-stops-row';
import { TimePair } from './time-pair';

/** Israel Railways' operator colour, as `/run/[tripId]` draws a train's spine. */
const RAIL_COLOR = routeColor({ agencyId: '2' });

/**
 * One train journey, leg by leg: a summary card, each train's calls on the
 * line's spine (the stops in between folded away), and the change between
 * trains. Times are scheduled; a delay shows only when the API knows one.
 */
export function TrainJourneyDetail({ journey, dateYmd, now }: { journey: RailJourney; dateYmd: string; now: Date }) {
  const { t } = useTranslation();
  const waits = changeWaits(journey);
  const countdown = countdownText(t, journey, now);
  const delay = delayMinutes(journey);
  const dep = formatClockTime(journey.departureTime);
  const arr = formatClockTime(journey.arrivalTime);
  const duration = formatDurationMinutes(journey.durationSeconds);
  const changes = changesText(t, journey);
  const first = journey.legs[0]!;
  const last = journey.legs[journey.legs.length - 1]!;

  return (
    <View style={styles.page}>
      <View accessible accessibilityLabel={t('trains.a11ySummary', { dep, from: first.from.name, arr, to: last.to.name, duration, changes })}>
        <Card>
          <TimePair departure={dep} arrival={arr} variant="title1" iconSize="lg" />
          <Text variant="subheadline" color="textSecondary" numeric>{[duration, changes].join(FACTS_SEPARATOR)}</Text>
          <Text variant="subheadline" color="textSecondary" numeric>
            {formatCalendarDay(dateYmd)}
            {countdown !== null && (
              <>
                {FACTS_SEPARATOR}
                <Text variant="subheadline" emphasized={!countdown.past} color={countdown.past ? 'textSecondary' : 'textPrimary'} numeric>
                  {countdown.text}
                </Text>
              </>
            )}
          </Text>
          {delay !== null && <View style={styles.tags}><Tag label={t('trains.delay', { count: delay })} tone="danger" /></View>}
        </Card>
      </View>

      <View style={styles.legs}>
        {journey.legs.map((leg, i) => (
          <Fragment key={`${leg.tripId}-${i}`}>
            {i > 0 && <ChangeRow station={leg.from.name} waitSeconds={waits[i - 1]!} />}
            <LegSection leg={leg} />
          </Fragment>
        ))}
      </View>

      <ListSection footer={t('trains.scheduledFooter')}>
        {journey.legs
          .filter((leg) => leg.trainNumber !== null)
          .map((leg) => (
            <ListRow
              key={leg.tripId}
              leading={<LeadingIcon><Icon name="train" size="sm" /></LeadingIcon>}
              title={t('trains.fullRoute', { number: leg.trainNumber })}
              accessory="chevron"
              onPress={() => router.push({ pathname: '/run/[tripId]', params: { tripId: leg.tripId, fromStopId: leg.from.stopId } })}
            />
          ))}
      </ListSection>
    </View>
  );
}

function LegSection({ leg }: { leg: RailLeg }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const station = leg.headsign === null ? leg.to.name : formatHeadsign(leg.headsign);
  const title = leg.trainNumber === null
    ? t('trains.legTitleNoNumber', { station })
    : t('trains.legTitle', { number: leg.trainNumber, station });
  const boardTime = formatClockTime(leg.from.departureTime);
  const alightTime = formatClockTime(leg.to.arrivalTime);

  return (
    <ListSection title={title}>
      <View style={styles.spine}>
        <View accessible accessibilityLabel={t('trains.a11yBoard', { station: leg.from.name, time: boardTime })}>
          <StopSpineRow
            stop={{ key: leg.from.stopId, name: leg.from.name, time: leg.from.departureTime }}
            color={RAIL_COLOR} boarding first last={false} passed={false}
          />
        </View>
        {leg.stops.length > 0 && (
          <>
            <IntermediateStopsRow count={leg.stops.length} color={RAIL_COLOR} expanded={expanded} onPress={() => setExpanded((e) => !e)} />
            <Collapsible open={expanded}>
              {leg.stops.map((stop) => (
                <View key={stop.stopId} accessible accessibilityLabel={`${stop.name}, ${formatClockTime(stop.departureTime)}`}>
                  <StopSpineRow
                    stop={{ key: stop.stopId, name: stop.name, time: stop.departureTime }}
                    color={RAIL_COLOR} boarding={false} first={false} last={false} passed={false}
                  />
                </View>
              ))}
            </Collapsible>
          </>
        )}
        <View accessible accessibilityLabel={t('trains.a11yAlight', { station: leg.to.name, time: alightTime })}>
          <StopSpineRow
            stop={{ key: leg.to.stopId, name: leg.to.name, time: leg.to.arrivalTime }}
            color={RAIL_COLOR} boarding first={false} last passed={false}
          />
        </View>
      </View>
    </ListSection>
  );
}

function ChangeRow({ station, waitSeconds }: { station: string; waitSeconds: number }) {
  const { t } = useTranslation();
  const tight = waitSeconds < TIGHT_CHANGE_SECONDS;
  const minutes = Math.max(0, Math.round(waitSeconds / 60));
  const title = t('trains.changeAt', { station });
  const wait = t('trains.changeWait', { count: minutes });
  const label = [title, wait, ...(tight ? [t('trains.tightChange')] : [])].join(', ');
  return (
    <ListSection>
      <ListRow
        leading={<LeadingIcon><Icon name="time" size="sm" color={tight ? 'warning' : 'textPrimary'} /></LeadingIcon>}
        title={<Text variant="callout" emphasized>{title}</Text>}
        subtitle={tight ? `${wait}. ${t('trains.tightChangeHint')}` : wait}
        trailing={tight ? <Tag label={t('trains.tightChange')} tone="warning" icon="warning" /> : undefined}
        accessibilityLabel={label}
      />
    </ListSection>
  );
}

const styles = StyleSheet.create({
  page: { gap: Layout.sectionGap },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs },
  legs: { gap: Space.md },
  spine: { paddingVertical: Space.sm },
});
