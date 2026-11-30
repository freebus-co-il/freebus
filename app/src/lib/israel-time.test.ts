import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDaysYmd, daysBetweenYmd, israelIso, israelMinutesOfDay, israelYmd, isYmd } from './israel-time';

// Israel runs +02:00 in winter and +03:00 in summer; 2026's switches are
// 27 March (to summer) and 25 October (to winter).

test('midnight in winter is +02:00 and in summer +03:00', () => {
  assert.equal(israelIso('2026-11-30'), '2026-11-30T00:00:00+02:00');
  assert.equal(israelIso('2026-07-01'), '2026-07-01T00:00:00+03:00');
});

test('a wall time carries its own minutes', () => {
  assert.equal(israelIso('2026-11-30', 18 * 60 + 5), '2026-11-30T18:05:00+02:00');
});

test('the date and clock are Israel\'s, not the instant\'s UTC ones', () => {
  // 22:30 UTC on 29 November is 00:30 on 30 November in Israel.
  const instant = new Date('2026-11-29T22:30:00Z');
  assert.equal(israelYmd(instant), '2026-11-30');
  assert.equal(israelMinutesOfDay(instant), 30);
});

test('calendar arithmetic crosses months and years', () => {
  assert.equal(addDaysYmd('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysYmd('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetweenYmd('2026-11-30', '2026-12-02'), 2);
});

test('only real dates pass as YYYY-MM-DD', () => {
  assert.ok(isYmd('2026-11-30'));
  assert.ok(!isYmd('2026-02-30'));
  assert.ok(!isYmd('30/11/2026'));
  assert.ok(!isYmd(undefined));
});
