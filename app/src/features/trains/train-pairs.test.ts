import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_RECENT_PAIRS, orientSavedPair, pairKey, parseStoredPairs, promoteRecentPair, serializePairs, toggleSavedPair,
  type TrainPair,
} from './train-pairs';

const ab: TrainPair = { fromId: 'a', fromName: 'Alpha', toId: 'b', toName: 'Beta' };
const ba: TrainPair = { fromId: 'b', fromName: 'Beta', toId: 'a', toName: 'Alpha' };
const cd: TrainPair = { fromId: 'c', fromName: 'Gamma', toId: 'd', toName: 'Delta' };

test('a route is the same route in either direction', () => {
  assert.equal(pairKey(ab), pairKey(ba));
  assert.notEqual(pairKey(ab), pairKey(cd));
});

test('saving appends, and saving the reverse removes it', () => {
  assert.deepEqual(toggleSavedPair([cd], ab), [cd, ab]);
  assert.deepEqual(toggleSavedPair([cd, ab], ba), [cd]);
});

test('a recent search goes first, replaces its reverse, and the list is capped', () => {
  assert.deepEqual(promoteRecentPair([ab, cd], ba), [ba, cd]);
  const many = Array.from({ length: 12 }, (_, i): TrainPair => ({ fromId: `x${i}`, fromName: 'X', toId: `y${i}`, toName: 'Y' }));
  assert.equal(many.reduce<TrainPair[]>(promoteRecentPair, []).length, MAX_RECENT_PAIRS);
});

test('a saved route turns to the last searched direction; an unchanged one is the same array', () => {
  const saved = [ab];
  assert.deepEqual(orientSavedPair(saved, ba), [ba]);
  assert.equal(orientSavedPair(saved, ab), saved);
  assert.equal(orientSavedPair(saved, cd), saved);
});

test('stored state round-trips, drops broken entries, and an unreadable blob is null', () => {
  const state = { saved: [ab], recent: [cd], widgetOffered: true };
  assert.deepEqual(parseStoredPairs(serializePairs(state)), state);
  assert.deepEqual(
    parseStoredPairs(JSON.stringify({ saved: [ab, { fromId: 'a' }, { ...cd, toId: 'c' }], recent: 'nope' })),
    { saved: [ab], recent: [], widgetOffered: false },
  );
  assert.deepEqual(parseStoredPairs(null), { saved: [], recent: [], widgetOffered: false });
  assert.equal(parseStoredPairs('{not json'), null);
});
