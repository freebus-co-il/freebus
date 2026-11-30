import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRailDay } from '@/api/rail';
import { EmptyState, Layout, Loading, NativeHeader, Space, Surface } from '@/design-system';
import { TrainJourneyDetail } from '@/features/trains/train-journey-detail';
import { useNow } from '@/hooks/use-now';
import { israelYmd, isYmd } from '@/lib/israel-time';

/**
 * One train journey (params `from`, `to`, `date`, `id`). Reads the day the
 * list already holds, from the same cache entry, and asks again if it is gone.
 */
export default function TrainJourneyScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { from, to, date, id } = useLocalSearchParams<{ from?: string; to?: string; date?: string; id?: string }>();
  const dateYmd = isYmd(date) ? date : israelYmd();
  const query = useRailDay(from ?? null, to ?? null, dateYmd);
  const journey = query.data?.journeys.find((j) => j.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/trains'));

  return (
    <Surface level="bgGrouped" style={styles.container}>
      <NativeHeader title={t('trains.journeyTitle')} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: Layout.sectionGap + insets.bottom }]}
      >
        {journey ? (
          <TrainJourneyDetail journey={journey} dateYmd={dateYmd} now={now} />
        ) : query.isLoading ? (
          <Loading />
        ) : query.isError ? (
          <EmptyState icon="error" title={t('trains.errorTitle')} message={t('trains.errorMessage')} action={{ label: t('common.retry'), onPress: () => void query.refetch() }} />
        ) : (
          <EmptyState icon="train" title={t('trains.journeyGone')} action={{ label: t('common.back'), onPress: back }} />
        )}
      </ScrollView>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Layout.pageInset, paddingTop: Space.sm },
});
