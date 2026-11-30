import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TrainPair } from '@/features/trains/train-pairs';

import { DEFAULT_TRAINS_OPTIONS, parseTrainsOptions, shownPairs } from './trains-options';

const pair = (fromId: string, toId: string): TrainPair => ({ fromId, fromName: fromId, toId, toName: toId });

test('stored options keep a readable row count, default the rest, and ignore old fields', () => {
  assert.deepEqual(parseTrainsOptions({ rows: 2, includeRecent: false }), { rows: 2 });
  assert.deepEqual(parseTrainsOptions({ rows: 7 }), { rows: 4 });
  assert.deepEqual(parseTrainsOptions(null), DEFAULT_TRAINS_OPTIONS);
});

test('only saved routes are shown, both directions separately, up to the row count', () => {
  const saved = [pair('a', 'b'), pair('b', 'a'), pair('c', 'd'), pair('e', 'f'), pair('g', 'h')];
  assert.deepEqual(shownPairs(saved, DEFAULT_TRAINS_OPTIONS).map((p) => `${p.fromId}${p.toId}`), ['ab', 'ba', 'cd', 'ef']);
  assert.deepEqual(shownPairs(saved, { rows: 1 }).map((p) => p.fromId), ['a']);
});
