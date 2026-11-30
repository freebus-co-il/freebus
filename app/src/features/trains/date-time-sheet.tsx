import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Layout, ListRow, ListSection, SegmentedControl, Sheet, Space, Text, useScheme } from '@/design-system';
import { openAndroidDate, openAndroidTime } from '@/features/search/android-date-time';
import { currentLocaleTag, formatLocalTime } from '@/lib/format';
import { addDaysYmd, israelMinutesOfDay } from '@/lib/israel-time';

import type { TrainTimeMode } from './train-search-context';

/** The picker's Date for a time of day: today, at those hours on the phone's clock. */
function dateOfMinutes(minutes: number): Date {
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date;
}

const minutesOfDate = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** "Now" on Israel's clock, the clock every train time is read on. */
function minutesNow(): number {
  return israelMinutesOfDay();
}

/**
 * The native wheel's own height (UIKit's `UIDatePicker` wheels, time or
 * date). Given to it explicitly: unsized, it reports a
 * smaller height than it draws, the sheet sizes itself to that, and the
 * picker, the reset button and Done end up below the screen's edge.
 */
const WHEEL_HEIGHT = 216;

const pad = (n: number) => String(n).padStart(2, '0');
const ymdOfDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function dateOfYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

/** How a time of day reads on the chip and in the sheet. */
export function formatMinutes(minutes: number): string {
  return formatLocalTime(dateOfMinutes(minutes));
}

type TimeSheetProps = {
  visible: boolean;
  onClose: () => void;
  timeMinutes: number | null;
  mode: TrainTimeMode;
  /** "Leave now" today, "Any time" on another day. */
  isToday: boolean;
  onApply: (timeMinutes: number | null, mode: TrainTimeMode) => void;
};

/**
 * Leave at / arrive by, and the time. The date is not here: the day chips own
 * it. Edits are a draft until Done, so closing the sheet changes nothing.
 * Same shape as `TripTimePicker`, which is bound to the trip search.
 */
export function TrainTimeSheet({ visible, onClose, timeMinutes, mode, isToday, onApply }: TimeSheetProps) {
  const { t } = useTranslation();
  const scheme = useScheme();
  const [draftMode, setDraftMode] = useState(mode);
  const [draftMinutes, setDraftMinutes] = useState(timeMinutes ?? minutesNow());
  const [wasVisible, setWasVisible] = useState(visible);

  // Each opening starts from what is applied, not from an abandoned draft.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraftMode(mode);
      setDraftMinutes(timeMinutes ?? minutesNow());
    }
  }

  const label = formatMinutes(draftMinutes);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('trains.timeSheetTitle')}
      footer={
        <Button
          label={t('common.done')}
          variant="prominent"
          size="lg"
          fullWidth
          style={styles.done}
          onPress={() => {
            onApply(draftMinutes, draftMode);
            onClose();
          }}
        />
      }
    >
      <View style={styles.body}>
        <SegmentedControl
          value={draftMode}
          onChange={setDraftMode}
          options={[
            { value: 'departAfter' as TrainTimeMode, label: t('trains.modeLeave') },
            { value: 'arriveBy' as TrainTimeMode, label: t('trains.modeArrive') },
          ]}
        />
        {Platform.OS === 'android' ? (
          <ListSection>
            <ListRow
              title={<Text variant="headline" numeric>{label}</Text>}
              accessory="chevron"
              accessibilityLabel={label}
              onPress={() => openAndroidTime(dateOfMinutes(draftMinutes), (date) => setDraftMinutes(minutesOfDate(date)))}
            />
          </ListSection>
        ) : (
          <DateTimePicker
            value={dateOfMinutes(draftMinutes)}
            mode="time"
            display="spinner"
            style={styles.wheel}
            // The app's scheme, not the phone's; see `TripTimePicker`.
            themeVariant={scheme}
            onValueChange={(_event, date) => setDraftMinutes(minutesOfDate(date))}
          />
        )}
        <Button
          variant="plain"
          size="md"
          label={isToday ? t('trains.timeReset') : t('trains.anyTime')}
          onPress={() => {
            onApply(null, 'departAfter');
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

type DateSheetProps = {
  visible: boolean;
  onClose: () => void;
  dateYmd: string;
  todayYmd: string;
  onPick: (dateYmd: string) => void;
};

/** How far ahead the date picker reaches: the timetable is published about a
 *  month ahead, and a day past it answers with its own empty state. */
const DATE_PICKER_DAYS_AHEAD = 60;

const lastPickableYmd = (todayYmd: string) => addDaysYmd(todayYmd, DATE_PICKER_DAYS_AHEAD);

/**
 * iOS: a date wheel in a sheet, applied with Done, the same pattern as
 * `TripTimePicker`. Not the inline calendar: under the app's forced RTL
 * layout, UIKit's inline calendar opens with its month page shifted sideways
 * (weekday columns clipped, the next month showing through) until the rider
 * pages once, and a wheel has no pages to misplace. Android opens its own
 * dialog instead; see `openTrainDatePicker`.
 */
export function TrainDateSheet({ visible, onClose, dateYmd, todayYmd, onPick }: DateSheetProps) {
  const { t } = useTranslation();
  const scheme = useScheme();
  const [draft, setDraft] = useState(dateYmd);
  const [wasVisible, setWasVisible] = useState(visible);
  // Each opening starts from the day shown, not from an abandoned draft.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(dateYmd);
  }
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('trains.dateSheetTitle')}
      footer={
        <Button
          label={t('common.done')}
          variant="prominent"
          size="lg"
          fullWidth
          style={styles.done}
          onPress={() => {
            onPick(draft);
            onClose();
          }}
        />
      }
    >
      <View style={styles.body}>
        <DateTimePicker
          value={dateOfYmd(draft)}
          mode="date"
          display="spinner"
          style={styles.wheel}
          locale={currentLocaleTag()}
          themeVariant={scheme}
          minimumDate={dateOfYmd(todayYmd)}
          maximumDate={dateOfYmd(lastPickableYmd(todayYmd))}
          onValueChange={(_event, date) => setDraft(ymdOfDate(date))}
        />
      </View>
    </Sheet>
  );
}

/** Android: its own date dialog, with the same bounds as the iOS wheel. */
export function openTrainDatePicker(dateYmd: string, todayYmd: string, onPick: (dateYmd: string) => void) {
  openAndroidDate(dateOfYmd(dateYmd), (date) => onPick(ymdOfDate(date)), {
    minimumDate: dateOfYmd(todayYmd),
    maximumDate: dateOfYmd(lastPickableYmd(todayYmd)),
  });
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: Layout.pageInset,
    gap: Space.lg,
  },
  done: {
    flex: 1,
  },
  wheel: { height: WHEEL_HEIGHT },
});
