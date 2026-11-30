import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RailJourney, RailLeg } from '@/api/rail-types';

import { anchorFor, arrivesFirstId, changeStations, changeWaits, delayMinutes, hasTightChange } from './journey-facts';

const at = (hhmm: string) => `2026-11-30T${hhmm}:00+02:00`;
const msAt = (hhmm: string) => new Date(at(hhmm)).getTime();

function leg(from: string, dep: string, to: string, arr: string, delaySeconds: number | null = null): RailLeg {
  return {
    tripId: `${from}${dep}`, trainNumber: null, headsign: null,
    from: { stopId: from, name: from, arrivalTime: at(dep), departureTime: at(dep) },
    to: { stopId: to, name: to, arrivalTime: at(arr), departureTime: at(arr) },
    stops: [], durationSeconds: 0,
    realtime: delaySeconds === null ? null : { delaySeconds, predictedDeparture: null, source: 'test' },
  };
}

function journey(id: string, legs: RailLeg[]): RailJourney {
  return {
    id, legs, transfers: legs.length - 1, durationSeconds: 0,
    departureTime: legs[0]!.from.departureTime, arrivalTime: legs[legs.length - 1]!.to.arrivalTime,
  };
}

const direct = (id: string, dep: string, arr: string) => journey(id, [leg('A', dep, 'C', arr)]);

test('a change wait runs from one arrival to the next departure; under 5 min is tight', () => {
  const j = journey('x', [leg('A', '07:00', 'B', '07:20'), leg('B', '07:24', 'C', '07:50')]);
  assert.deepEqual(changeWaits(j), [240]);
  assert.deepEqual(changeStations(j), ['B']);
  assert.ok(hasTightChange(j));
  assert.ok(!hasTightChange(journey('y', [leg('A', '07:00', 'B', '07:20'), leg('B', '07:25', 'C', '07:50')])));
});

test('a delay shows from a whole minute, the worst leg wins, null realtime is nothing', () => {
  assert.equal(delayMinutes(journey('a', [leg('A', '07:00', 'B', '07:10', 30)])), null);
  assert.equal(delayMinutes(journey('b', [leg('A', '07:00', 'B', '07:10', 120), leg('B', '07:20', 'C', '07:30', 300)])), 5);
  assert.equal(delayMinutes(direct('c', '07:00', '07:10')), null);
});

test('"arrives first" tags a later train that overtakes the first within 30 min', () => {
  // 07:00 slow (arr 08:00), 07:10 fast (arr 07:45), 07:40 out of the window (arr 07:44).
  const day = [direct('slow', '07:00', '08:00'), direct('fast', '07:10', '07:45'), direct('late', '07:40', '07:44')];
  assert.equal(arrivesFirstId(day, msAt('07:00')), 'fast');
  // When the first to leave also arrives first, nothing is tagged.
  assert.equal(arrivesFirstId([direct('a', '07:00', '07:30'), direct('b', '07:10', '07:40')], msAt('07:00')), null);
});

const day = [direct('d6', '06:00', '06:40'), direct('d7', '07:00', '07:40'), direct('d8', '08:00', '08:40')];
const base = { mode: 'departAfter' as const, timeMs: null, focusMs: null, isToday: false, nowMs: msAt('07:30') };

test('the list opens at the first train after now today, and at the top on another day', () => {
  assert.deepEqual(anchorFor(day, { ...base, isToday: true }), { index: 2, arriveBy: false });
  assert.deepEqual(anchorFor(day, base), { index: 0, arriveBy: false });
});

test('leave at T opens at the first train at or after T; all gone opens at the last', () => {
  assert.deepEqual(anchorFor(day, { ...base, timeMs: msAt('07:00') }), { index: 1, arriveBy: false });
  assert.deepEqual(anchorFor(day, { ...base, timeMs: msAt('09:00') }), { index: 2, arriveBy: false });
});

test('arrive by T opens at the last train arriving by T', () => {
  assert.deepEqual(anchorFor(day, { ...base, mode: 'arriveBy', timeMs: msAt('08:00') }), { index: 1, arriveBy: true });
  assert.deepEqual(anchorFor(day, { ...base, mode: 'arriveBy', timeMs: msAt('06:00') }), { index: 0, arriveBy: false });
});

test('a chosen departure wins over the clock', () => {
  assert.deepEqual(anchorFor(day, { ...base, isToday: true, focusMs: msAt('06:00') }), { index: 0, arriveBy: false });
});

test('an empty day has no anchor', () => {
  assert.equal(anchorFor([], base), null);
});
