import assert from 'node:assert/strict';
import { test } from 'node:test';

import { offerTrainsWidget } from './offer-widget';

test('on a page the rider never arranged, the widget goes first', () => {
  assert.deepEqual(offerTrainsWidget(['nearby'], false), ['trains', 'nearby']);
});

test('on a page the rider arranged, the widget goes last', () => {
  assert.deepEqual(offerTrainsWidget(['commute', 'nearby'], true), ['commute', 'nearby', 'trains']);
});

test('a page that already has the widget is left alone', () => {
  assert.equal(offerTrainsWidget(['trains', 'nearby'], true), null);
});
