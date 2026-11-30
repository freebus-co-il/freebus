import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RailJourney } from '@/api/rail-types';

import { chipJourneys, departureYmd, distinctDepartures } from './trains-departures';

// Monday 30 November 2026, 22:00 in Israel (winter time, UTC+2).
const NOW = new Date('2026-11-30T22:00:00+02:00');

function leaving(minutes: number): RailJourney {
  const departure = new Date(NOW.getTime() + minutes * 60_000).toISOString();
  return { id: String(minutes), departureTime: departure, arrivalTime: departure, durationSeconds: 0, transfers: 0, legs: [] };
}

const ids = (journeys: RailJourney[]) => journeys.map((journey) => journey.id);

test('chips are the next three trains still to leave today', () => {
  const chips = chipJourneys([leaving(-3), leaving(10), leaving(30), leaving(50), leaving(70)], NOW);
  assert.deepEqual(ids(chips.journeys), ['10', '30', '50']);
  assert.equal(chips.laterDay, false);
});

test('chips stop at midnight: tomorrow\'s trains do not join today\'s last one', () => {
  // 23:30 today, then 05:42 and 06:10 tomorrow.
  const chips = chipJourneys([leaving(90), leaving(462), leaving(490)], NOW);
  assert.deepEqual(ids(chips.journeys), ['90']);
});

test('with nothing left today, the one chip is the next day\'s first train', () => {
  const chips = chipJourneys([leaving(462), leaving(490)], NOW);
  assert.deepEqual(ids(chips.journeys), ['462']);
  assert.equal(chips.laterDay, true);
});

test('a list of departed trains offers no chip', () => {
  assert.deepEqual(chipJourneys([leaving(-10)], NOW), { journeys: [], laterDay: false });
});

test('the timetable day is the Israel date the train leaves on, whatever zone the phone is in', () => {
  // 00:20 on 1 December in Israel is still 30 November in UTC.
  assert.equal(departureYmd(leaving(140)), '2026-12-01');
});

test('of journeys leaving at the same time, the first to arrive is kept, then the one with fewer changes', () => {
  const arriving = (id: string, minutes: number, transfers: number): RailJourney => ({
    ...leaving(10), id, arrivalTime: new Date(NOW.getTime() + minutes * 60_000).toISOString(), transfers,
  });
  assert.deepEqual(ids(distinctDepartures([arriving('slow', 60, 0), arriving('fast', 50, 1), leaving(20)])), ['fast', '20']);
  assert.deepEqual(ids(distinctDepartures([arriving('two', 50, 2), arriving('one', 50, 1)])), ['one']);
});
