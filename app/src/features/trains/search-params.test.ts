import assert from 'node:assert/strict';
import { test } from 'node:test';

import { searchFromParams } from './search-params';
import { clampToToday, pickStation, type TrainSearch } from './train-search-context';

const now = new Date('2026-11-30T08:00:00+02:00');

test('a widget chip opens its day at that departure', () => {
  const s = searchFromParams({ from: '1', to: '2', date: '2026-12-01', at: '2026-12-01T05:42:00+02:00' }, now);
  assert.deepEqual(s, {
    from: { id: '1', name: '' }, to: { id: '2', name: '' }, dateYmd: '2026-12-01',
    timeMinutes: null, mode: 'departAfter', focusIso: '2026-12-01T03:42:00.000Z',
  });
});

test('arriveBy turns `at` into the time to arrive by, on the day of `at`', () => {
  const s = searchFromParams({ from: '1', to: '2', at: '2026-12-02T09:00:00+02:00', mode: 'arriveBy' }, now);
  assert.equal(s.dateYmd, '2026-12-02');
  assert.equal(s.timeMinutes, 9 * 60);
  assert.equal(s.mode, 'arriveBy');
  assert.equal(s.focusIso, null);
});

test('bad or missing values fall back to today, now, and no station', () => {
  const s = searchFromParams({ date: '2026-02-31', at: 'soon' }, now);
  assert.deepEqual(s, { from: null, to: null, dateYmd: '2026-11-30', timeMinutes: null, mode: 'departAfter', focusIso: null });
});

test('one station named twice keeps From and clears To', () => {
  const s = searchFromParams({ from: '1', to: '1' }, now);
  assert.deepEqual([s.from?.id, s.to], ['1', null]);
});

const base: TrainSearch = {
  from: { id: 'a', name: 'A' }, to: { id: 'b', name: 'B' }, dateYmd: '2026-11-30',
  timeMinutes: null, mode: 'departAfter', focusIso: null,
};

test('picking the station in the other field swaps the two', () => {
  const s = pickStation(base, 'from', { id: 'b', name: 'B' });
  assert.deepEqual([s.from?.id, s.to?.id], ['b', 'a']);
});

test('picking a new station fills only its field', () => {
  const s = pickStation(base, 'to', { id: 'c', name: 'C' });
  assert.deepEqual([s.from?.id, s.to?.id], ['a', 'c']);
});

test('a search left on a past day reads as today, with its time and focus cleared', () => {
  const stale: TrainSearch = { ...base, dateYmd: '2026-11-29', timeMinutes: 480, mode: 'arriveBy', focusIso: '2026-11-29T06:00:00.000Z' };
  assert.deepEqual(clampToToday(stale, '2026-11-30'), { ...base, dateYmd: '2026-11-30' });
  const later = { ...base, dateYmd: '2026-12-01' };
  assert.equal(clampToToday(later, '2026-11-30'), later);
});
