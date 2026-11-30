import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TrainPair } from '@/features/trains/train-pairs';

import { DEFAULT_TRAINS_OPTIONS, parseTrainsOptions, shownPairs } from './trains-options';

const pair = (fromId: string, toId: string): TrainPair => ({ fromId, fromName: fromId, toId, toName: toId });

test('stored options keep each readable field and default the rest', () => {
  assert.deepEqual(parseTrainsOptions({ rows: 2, includeRecent: false }), { rows: 2, includeRecent: false });
  assert.deepEqual(parseTrainsOptions({ rows: 7, includeRecent: false }), { rows: 3, includeRecent: false });
  assert.deepEqual(parseTrainsOptions({ rows: 1, includeRecent: 'yes' }), { rows: 1, includeRecent: true });
  assert.deepEqual(parseTrainsOptions(null), DEFAULT_TRAINS_OPTIONS);
});

test('saved routes come first, then recent ones not already saved either way round, up to the row count', () => {
  const saved = [pair('a', 'b')];
  const recent = [pair('b', 'a'), pair('c', 'd'), pair('e', 'f'), pair('g', 'h')];
  const shown = shownPairs(saved, recent, DEFAULT_TRAINS_OPTIONS);
  assert.deepEqual(shown.map((item) => [item.pair.fromId, item.saved]), [['a', true], ['c', false], ['e', false]]);
});

test('recent routes stay out when the rider turns them off', () => {
  const shown = shownPairs([pair('a', 'b')], [pair('c', 'd')], { rows: 3, includeRecent: false });
  assert.deepEqual(shown.map((item) => item.pair.fromId), ['a']);
});
