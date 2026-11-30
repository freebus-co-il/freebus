import { expect, jest, test } from '@jest/globals';
import { act } from '@testing-library/react-native';
import type { UseQueryResult } from '@tanstack/react-query';

import type { RailJourney, RailTimetableResponse } from '@/api/rail-types';
import { israelYmd } from '@/lib/israel-time';
import { HAIFA, SAVIDOR, TrainProviders, isoFromNow, railJourney, railLeg } from '@/test-utils/rail';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { render, screen } from '@/test-utils/render';

import { TrainJourneyList } from './train-journey-list';

// The real client reads the API's address at import; nothing here reaches it.
jest.mock('@/api/client', () => ({ apiGet: jest.fn(async () => ({ journeys: [] })), ApiError: class extends Error {} }));

const today = israelYmd();
const savidor = { id: SAVIDOR.stopId, name: SAVIDOR.name };
const haifa = { id: HAIFA.stopId, name: HAIFA.name };

/** A day with past trains above the next one, so the list scrolls to it. */
const journeys: RailJourney[] = [-90, -60, -30, 20, 50].map((m) => railJourney([railLeg(SAVIDOR, isoFromNow(m), HAIFA, isoFromNow(m + 46))]));

function answered(list: RailJourney[]): UseQueryResult<RailTimetableResponse> {
  return {
    data: { from: SAVIDOR, to: HAIFA, journeys: list }, isSuccess: true, isLoading: false, isError: false,
    isRefetching: false, error: null, dataUpdatedAt: Date.now(), refetch: jest.fn(),
  } as unknown as UseQueryResult<RailTimetableResponse>;
}

function List({ to, list }: { to: typeof haifa | null; list: RailJourney[] }) {
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <TrainProviders>
      <TrainJourneyList
        query={answered(list)} from={savidor} to={to} dateYmd={today} todayYmd={today}
        timeMinutes={null} mode="departAfter" focusIso={null}
        onChooseStation={() => {}} onChangeDate={() => {}} onOpenJourney={() => {}}
      />
    </TrainProviders>
    </SafeAreaProvider>
  );
}

test('clearing To while the opening scroll is still pending does not crash', async () => {
  const { rerender } = await render(<List to={haifa} list={journeys} />);
  // Same tick: the scroll to the next train was scheduled for the old rows.
  await rerender(<List to={null} list={[]} />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(screen.getByText('Choose your stations')).toBeTruthy();
});
