import { beforeEach, expect, jest, test } from '@jest/globals';
import { act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack } from 'expo-router';

import type { RailJourney, RailStation } from '@/api/rail-types';
import TrainJourneyScreen from '@/app/trains/journey';
import TrainsScreen from '@/app/trains/index';
import TrainStationPickerScreen from '@/app/trains/station-picker';
import { formatCalendarDay, formatIsraelClockTime } from '@/lib/format';
import { addDaysYmd, israelYmd } from '@/lib/israel-time';
import { BEERSHEVA, HAIFA, LOD, SAVIDOR, TrainProviders, isoAt, isoFromNow, railJourney, railLeg } from '@/test-utils/rail';
import { fireEvent, renderRouter, screen } from '@/test-utils/render';

type Params = Record<string, string | number | undefined>;
const mockApiGet = jest.fn<(path: string, params?: Params) => Promise<unknown>>();
jest.mock('@/api/client', () => ({
  apiGet: (path: string, params?: Params) => mockApiGet(path, params),
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(status: number, code: string, message?: string) {
      super(message ?? code);
      this.statusCode = status;
    }
  },
}));
const { ApiError } = jest.requireMock<{ ApiError: new (statusCode: number, code: string, message?: string) => Error }>('@/api/client');
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ status: 'denied' }),
  getLastKnownPositionAsync: async () => null,
}));

const STATIONS: RailStation[] = [BEERSHEVA, HAIFA, LOD, SAVIDOR];

/** The day each test serves, by the `date` asked for. */
let days: Record<string, RailJourney[] | 'outside'> = {};
/** Stations the timetable answers 404 for, as if they left the feed. */
let gone: string[] = [];

function serve() {
  mockApiGet.mockImplementation(async (path, params = {}) => {
    if (path === '/rail/stations') return { stations: STATIONS };
    for (const id of gone) {
      if (params.from === id || params.to === id) throw new ApiError(404, 'not_found', `No rail station with id ${id}`);
    }
    const day = days[String(params.date)] ?? [];
    if (day === 'outside') throw new ApiError(422, 'date_outside_service_window');
    const from = STATIONS.find((s) => s.stopId === params.from)!;
    const to = STATIONS.find((s) => s.stopId === params.to)!;
    return { from, to, journeys: day.slice(0, Number(params.results)) };
  });
}

const today = israelYmd();
const tomorrow = addDaysYmd(today, 1);

function Layout() {
  return (
    <TrainProviders>
      <Stack />
    </TrainProviders>
  );
}

function open(url: string) {
  return renderRouter(
    {
      _layout: Layout,
      'trains/index': TrainsScreen,
      'trains/station-picker': TrainStationPickerScreen,
      'trains/journey': TrainJourneyScreen,
    },
    url,
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockApiGet.mockReset();
  days = {};
  gone = [];
  serve();
});

async function storedRecent(): Promise<unknown[]> {
  const raw = await AsyncStorage.getItem('freebus.trainPairs.v1');
  return raw === null ? [] : JSON.parse(raw).recent;
}

/** Past the screen's dwell before an answer counts as a recent route (1.5 s).
 *  `renderRouter` runs on Jest's fake timers, so the clock is advanced. */
const waitPastDwell = () => act(async () => {
  jest.advanceTimersByTime(1700);
});

const soon = railJourney([railLeg(SAVIDOR, isoFromNow(20), HAIFA, isoFromNow(66))]);
const left = railJourney([railLeg(SAVIDOR, isoFromNow(-30), HAIFA, isoFromNow(16), { trainNumber: '119' })]);

test('the day opens with past trains dimmed above the next one, and the search becomes a recent route', async () => {
  days[today] = [left, soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);

  expect(await screen.findByRole('header', { name: formatCalendarDay(today) })).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(`^Departed 30 minutes ago, Departed ${formatIsraelClockTime(left.departureTime)}`) })).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(`^Departs ${formatIsraelClockTime(soon.departureTime)}`) })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'From: Tel Aviv Savidor Center' })).toBeTruthy();
  expect(screen.getByText('Times are scheduled. Check the station boards for platforms and delays.')).toBeTruthy();

  expect(await storedRecent()).toEqual([]);
  await waitPastDwell();
  expect(await storedRecent()).toEqual([{ fromId: SAVIDOR.stopId, fromName: SAVIDOR.name, toId: HAIFA.stopId, toName: HAIFA.name }]);
});

test('a day with no trains says so and offers the next day that has some', async () => {
  // Saturday-like: nothing on the chosen day, the first train the day after next.
  const later = addDaysYmd(today, 2);
  days[later] = [railJourney([railLeg(SAVIDOR, isoAt('05:42', later), HAIFA, isoAt('06:30', later))])];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}&date=${today}`);

  expect(await screen.findByText('No trains on this day')).toBeTruthy();
  const next = await screen.findByRole('button', { name: `Next trains: ${formatCalendarDay(later, 'short')}` });
  await fireEvent.press(next);
  expect(await screen.findByRole('header', { name: formatCalendarDay(later) })).toBeTruthy();
});

test('a date past the published timetable offers a way back to today', async () => {
  days[tomorrow] = 'outside';
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}&date=${tomorrow}`);

  await fireEvent.press(await screen.findByRole('button', { name: 'Back to today' }));
  expect(await screen.findByRole('header', { name: formatCalendarDay(today) })).toBeTruthy();
});

test('swap turns the search around', async () => {
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);
  await screen.findByRole('header', { name: formatCalendarDay(today) });

  await fireEvent.press(screen.getByRole('button', { name: 'Swap stations' }));
  expect(await screen.findByRole('button', { name: 'From: Haifa Center HaShmona' })).toBeTruthy();
});

test('opened from a station, the To list follows; typing filters and a pick fills the field', async () => {
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}`);

  expect(await screen.findByPlaceholderText('Destination station')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('Destination station'), 'hashmona');
  await fireEvent.press(await screen.findByRole('button', { name: /Haifa Center HaShmona/ }));

  expect(await screen.findByRole('button', { name: 'To: Haifa Center HaShmona' })).toBeTruthy();
});

test('picking the station already in the other field swaps the two', async () => {
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);
  await screen.findByRole('header', { name: formatCalendarDay(today) });

  await fireEvent.press(screen.getByRole('button', { name: 'From: Tel Aviv Savidor Center' }));
  const swapRow = await screen.findAllByRole('button', { name: '\u2068Haifa Center HaShmona\u2069, already chosen as the other station. Picking it swaps the two.' });
  await fireEvent.press(swapRow[0]!);

  expect(await screen.findByRole('button', { name: 'From: Haifa Center HaShmona' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'To: Tel Aviv Savidor Center' })).toBeTruthy();
});

test('a row opens its journey: summary, legs, the change and the stops in between', async () => {
  const first = railLeg(SAVIDOR, isoFromNow(100), LOD, isoFromNow(122), {
    stops: [{ stopId: '37350', name: 'HaShalom', arrivalTime: isoFromNow(104), departureTime: isoFromNow(105) }],
  });
  const second = railLeg(LOD, isoFromNow(129), BEERSHEVA, isoFromNow(179), { trainNumber: '456' });
  const journey = railJourney([first, second]);
  days[today] = [journey];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${BEERSHEVA.stopId}`);

  await fireEvent.press(await screen.findByRole('button', { name: /^Departs / }));

  expect(await screen.findByLabelText(
    `Departs ${formatIsraelClockTime(journey.departureTime)} from Tel Aviv Savidor Center, arrives ${formatIsraelClockTime(journey.arrivalTime)} at Beer Sheva Center, 1 h 19 min, Change at Lod`,
  )).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Train 123 towards Lod' })).toBeTruthy();
  expect(screen.getByLabelText('Change at Lod, 7 min to change trains')).toBeTruthy();
  const stops = screen.getByRole('button', { name: '1 stop in between' });
  expect(stops.props.accessibilityState).toMatchObject({ expanded: false });
  await fireEvent.press(stops);
  expect(screen.getByRole('button', { name: '1 stop in between' }).props.accessibilityState).toMatchObject({ expanded: true });
});

test('after the last train of today, a note offers the next trains instead of a bare next day', async () => {
  days[today] = [left];
  days[tomorrow] = [railJourney([railLeg(SAVIDOR, isoAt('05:42', tomorrow), HAIFA, isoAt('06:30', tomorrow))])];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);

  expect(await screen.findByText('No more trains today')).toBeTruthy();
  expect(await screen.findByRole('button', { name: `Next trains: ${formatCalendarDay(tomorrow, 'short')}` })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull();
});

test('a route left before its answer settles is not recorded as recent', async () => {
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);
  await screen.findByRole('header', { name: formatCalendarDay(today) });

  // Straight on to another From: Savidor to Haifa was only a step on the way.
  await fireEvent.press(screen.getByRole('button', { name: 'From: Tel Aviv Savidor Center' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Lod' }));
  await screen.findByRole('button', { name: 'From: Lod' });
  await waitPastDwell();

  expect(await storedRecent()).toEqual([{ fromId: LOD.stopId, fromName: LOD.name, toId: HAIFA.stopId, toName: HAIFA.name }]);
});

test('a station that left the feed asks for another station, once, without retrying', async () => {
  gone = [HAIFA.stopId];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);

  expect(await screen.findByText('Station no longer served')).toBeTruthy();
  expect(mockApiGet.mock.calls.filter(([path]) => path === '/rail/timetable')).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose station' }));
  expect(await screen.findByPlaceholderText('Destination station')).toBeTruthy();
});

test('from an empty search, picking From opens the To list straight away', async () => {
  days[today] = [soon];
  await open('/trains');

  await fireEvent.press(await screen.findByRole('button', { name: 'From: not chosen' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Tel Aviv Savidor Center' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Haifa Center HaShmona' }));

  expect(await screen.findByRole('button', { name: 'From: Tel Aviv Savidor Center' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'To: Haifa Center HaShmona' })).toBeTruthy();
});

test('time spent on the station list does not count toward recording a route', async () => {
  days[today] = [soon];
  await open(`/trains?from=${SAVIDOR.stopId}&to=${HAIFA.stopId}`);
  await screen.findByRole('header', { name: formatCalendarDay(today) });

  await fireEvent.press(screen.getByRole('button', { name: 'From: Tel Aviv Savidor Center' }));
  await screen.findByPlaceholderText('Departure station');
  await waitPastDwell();

  expect(await storedRecent()).toEqual([]);
});
