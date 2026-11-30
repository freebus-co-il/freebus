import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_FAVORITES_OPTIONS, favoritesSummaryKey, parseFavoritesOptions, toggleKind } from './favorites-options';

test('stored options keep known kinds in a fixed order, and fall back when empty or unreadable', () => {
  assert.deepEqual(parseFavoritesOptions({ kinds: ['line', 'station', 'line', 'bogus'] }), { kinds: ['station', 'line'] });
  assert.deepEqual(parseFavoritesOptions({ kinds: [] }), DEFAULT_FAVORITES_OPTIONS);
  assert.deepEqual(parseFavoritesOptions(undefined), DEFAULT_FAVORITES_OPTIONS);
  assert.deepEqual(parseFavoritesOptions('station'), DEFAULT_FAVORITES_OPTIONS);
});

test('the last kind cannot be unticked', () => {
  const one = { kinds: ['line' as const] };
  assert.equal(toggleKind(one, 'line'), one);
  assert.deepEqual(toggleKind(one, 'station'), { kinds: ['station', 'line'] });
  assert.deepEqual(toggleKind({ kinds: ['station', 'line'] }, 'station'), { kinds: ['line'] });
});

test('the summary names the combination of kinds', () => {
  assert.equal(favoritesSummaryKey(DEFAULT_FAVORITES_OPTIONS), 'homeWidgets.favoritesKinds.station_stopLine');
  assert.equal(favoritesSummaryKey({ kinds: ['station', 'stopLine', 'line'] }), 'homeWidgets.favoritesKinds.all');
});
