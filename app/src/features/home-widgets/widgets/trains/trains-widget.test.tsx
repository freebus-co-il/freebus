import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { ApiError } from '@/api/client';
import type { RailJourney } from '@/api/rail-types';
import type { TrainPair } from '@/features/trains/train-pairs';
import { formatClockTime } from '@/lib/format';
import { fireEvent, render, screen } from '@/test-utils/render';

import { TrainsWidget } from './trains-widget';

type Query = {
  data?: RailJourney[];
  error?: unknown;
  isPending?: boolean;
  isError?: boolean;
  isSuccess?: boolean;
  dataUpdatedAt?: number;
};

// `useNextTrains` answers from this table, keyed `from>to`; a missing entry is
// a request still in flight.
const mockQueries = new Map<string, Query>();
const mockPairs = {
  saved: [] as TrainPair[],
  recent: [] as TrainPair[],
  toggleSaved: jest.fn(),
  removeRecent: jest.fn(),
};

jest.mock('@/api/client', () => {
  class MockApiError extends Error {
    statusCode: number;
    constructor(statusCode: number) {
      super('mock');
      this.statusCode = statusCode;
    }
  }
  return { ApiError: MockApiError, apiGet: jest.fn() };
});
jest.mock('@/api/rail', () => ({
  useNextTrains: (fromId: string, toId: string) => {
    const query = mockQueries.get(`${fromId}>${toId}`);
    if (!query) return { data: undefined, error: null, isPending: true, isError: false, isSuccess: false, dataUpdatedAt: 0 };
    return { data: undefined, error: null, isPending: false, isError: false, isSuccess: true, dataUpdatedAt: 0, ...query };
  },
}), { virtual: true });
jest.mock('@/features/trains/train-pairs', () => ({
  pairKey: (pair: TrainPair) => [pair.fromId, pair.toId].sort().join('|'),
  reversePair: (pair: TrainPair) => ({ fromId: pair.toId, fromName: pair.toName, toId: pair.fromId, toName: pair.fromName }),
}));
jest.mock('@/features/trains/train-pairs-context', () => ({
  useTrainPairs: () => ({ ...mockPairs, ready: true }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// Monday 30 November 2026, 08:00 in Israel (winter time, UTC+2).
const NOW = new Date('2026-11-30T08:00:00+02:00');

const savidorHaifa: TrainPair = { fromId: '3700', fromName: 'Savidor', toId: '2300', toName: 'Haifa' };
const lodBeersheba: TrainPair = { fromId: '5000', fromName: 'Lod', toId: '7320', toName: 'Beersheba' };
const ashdodAko: TrainPair = { fromId: '5800', fromName: 'Ashdod', toId: '1600', toName: 'Akko' };
const telAvivJerusalem: TrainPair = { fromId: '3600', fromName: 'HaHagana', toId: '680', toName: 'Jerusalem' };

/** A direct train leaving `minutes` after NOW, riding 46 minutes. */
function journey(minutes: number, transfers = 0): RailJourney {
  const departure = new Date(NOW.getTime() + minutes * 60_000);
  const arrival = new Date(departure.getTime() + 46 * 60_000);
  const call = (stopId: string, at: Date) => ({ stopId, name: stopId, arrivalTime: at.toISOString(), departureTime: at.toISOString() });
  return {
    id: `trip${minutes}@20261130`,
    departureTime: departure.toISOString(),
    arrivalTime: arrival.toISOString(),
    durationSeconds: 46 * 60,
    transfers,
    legs: [{
      tripId: `trip${minutes}`, trainNumber: '123', headsign: 'Nahariya',
      from: call('3700', departure), to: call('Lod', arrival), stops: [], durationSeconds: 46 * 60, realtime: null,
    }],
  };
}

const at = (minutes: number) => formatClockTime(new Date(NOW.getTime() + minutes * 60_000).toISOString());

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  mockQueries.clear();
  mockPairs.saved = [];
  mockPairs.recent = [];
  jest.mocked(router.push).mockClear();
  mockPairs.toggleSaved.mockClear();
  mockPairs.removeRecent.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('lists saved routes before recent ones, three at most, and skips a recent that is saved', async () => {
  mockPairs.saved = [savidorHaifa, lodBeersheba];
  // Haifa to Savidor is the saved route the other way round.
  mockPairs.recent = [{ fromId: '2300', fromName: 'Haifa', toId: '3700', toName: 'Savidor' }, ashdodAko, telAvivJerusalem];
  await render(<TrainsWidget />);

  expect(screen.getByRole('button', { name: /^Saved route, Savidor to Haifa/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Saved route, Lod to Beersheba/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Ashdod to Akko/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /HaHagana/ })).toBeNull();
});

test('a time chip opens that day\'s timetable at that train', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', { data: [journey(9), journey(29), journey(58), journey(90)] });
  await render(<TrainsWidget />);

  expect(screen.getAllByRole('button', { name: /^Train at / })).toHaveLength(3);
  await fireEvent.press(screen.getByRole('button', { name: `Train at ${at(29)}` }));

  expect(router.push).toHaveBeenCalledWith({
    pathname: '/trains',
    params: { from: '3700', to: '2300', date: '2026-11-30', at: journey(29).departureTime },
  });
});

test('the facts line counts down to the first train and says how it runs', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', { data: [journey(9), journey(29)] });
  await render(<TrainsWidget />);

  expect(screen.getByText('Next in 9 min · Direct · 46 min')).toBeTruthy();
});

test('reverse shows the other direction\'s trains', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', { data: [journey(9)] });
  mockQueries.set('2300>3700', { data: [journey(14)] });
  await render(<TrainsWidget />);

  await fireEvent.press(screen.getByRole('button', { name: 'Reverse direction' }));

  expect(screen.getByRole('button', { name: /^Saved route, Haifa to Savidor/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: `Train at ${at(14)}` })).toBeTruthy();
});

test('while loading the route is named and no train is offered yet', async () => {
  mockPairs.saved = [savidorHaifa];
  await render(<TrainsWidget />);

  expect(screen.getByRole('button', { name: /^Saved route, Savidor to Haifa/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Train at / })).toBeNull();
});

test('with no more trains today the one chip is tomorrow\'s first', async () => {
  mockPairs.saved = [savidorHaifa];
  // 05:42 tomorrow.
  mockQueries.set('3700>2300', { data: [journey(21 * 60 + 42), journey(22 * 60)] });
  await render(<TrainsWidget />);

  expect(screen.getByRole('button', { name: `Train at Tomorrow ${at(21 * 60 + 42)}` })).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^Train at / })).toHaveLength(1);
  expect(screen.getByText('No more trains today')).toBeTruthy();
});

test('a failed load with nothing cached says so', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', { error: new Error('offline'), isError: true, isSuccess: false });
  await render(<TrainsWidget />);

  expect(screen.getByText("Can't load trains right now")).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Train at / })).toBeNull();
});

test('a failed refresh keeps the cached trains still to come', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', {
    data: [journey(-5), journey(20)], error: new Error('offline'), isError: true, isSuccess: false, dataUpdatedAt: NOW.getTime(),
  });
  await render(<TrainsWidget />);

  expect(screen.getAllByRole('button', { name: /^Train at / })).toHaveLength(1);
  expect(screen.getByRole('button', { name: `Train at ${at(20)}` })).toBeTruthy();
  expect(screen.getByText(`Updated ${at(0)}`)).toBeTruthy();
});

test('a station the API no longer knows says so and does not open the timetable', async () => {
  mockPairs.saved = [savidorHaifa];
  mockQueries.set('3700>2300', { error: new (ApiError as unknown as new (status: number) => Error)(404), isError: true, isSuccess: false });
  await render(<TrainsWidget />);

  await fireEvent.press(screen.getByRole('button', { name: /^Saved route, Savidor to Haifa/ }));

  expect(screen.getByText('Station not found. Touch and hold to remove.')).toBeTruthy();
  expect(router.push).not.toHaveBeenCalled();
});

test('long press on a saved route asks, then removes it from saved routes', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockPairs.saved = [savidorHaifa];
  await render(<TrainsWidget />);

  await fireEvent(screen.getByRole('button', { name: /^Saved route, Savidor to Haifa/ }), 'longPress');

  expect(alert).toHaveBeenCalledWith('Remove Savidor to Haifa from saved routes?', undefined, expect.anything());
  const buttons = alert.mock.calls[0]![2]!;
  buttons.find((button) => button.style === 'destructive')!.onPress!();
  expect(mockPairs.toggleSaved).toHaveBeenCalledWith(savidorHaifa);
  alert.mockRestore();
});

test('long press on a recent route asks, then hides it', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockPairs.recent = [ashdodAko];
  await render(<TrainsWidget />);

  await fireEvent(screen.getByRole('button', { name: /^Ashdod to Akko/ }), 'longPress');

  expect(alert).toHaveBeenCalledWith('Hide Ashdod to Akko from recent routes?', undefined, expect.anything());
  alert.mock.calls[0]![2]!.find((button) => button.style === 'destructive')!.onPress!();
  expect(mockPairs.removeRecent).toHaveBeenCalledWith(ashdodAko);
  alert.mockRestore();
});

test('with no routes yet it offers a search', async () => {
  await render(<TrainsWidget />);

  expect(screen.getByText('Check trains in one tap')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Search trains' }));
  expect(router.push).toHaveBeenCalledWith('/trains');
});

test('the last row opens the train search', async () => {
  mockPairs.saved = [savidorHaifa];
  await render(<TrainsWidget />);

  await fireEvent.press(screen.getByRole('button', { name: 'Search trains' }));
  expect(router.push).toHaveBeenCalledWith('/trains');
});
