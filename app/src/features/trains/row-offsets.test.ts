import assert from 'node:assert/strict';
import { test } from 'node:test';

import { anchorOffset } from './row-offsets';

// Three rows of different heights (a direct train, one with a change and a
// tag, another direct one) under a 60 pt header: tops at 60, 130 and 230.
const layouts = new Map([[0, { y: 60, height: 70 }], [1, { y: 130, height: 100 }], [2, { y: 230, height: 70 }]]);

test('a row lands at its own measured top, not at an average of the heights', () => {
  assert.equal(anchorOffset(layouts, 2), 230);
});

test('the first row opens at the very top, header included', () => {
  assert.equal(anchorOffset(layouts, 0), 0);
});

test('a row not measured yet has no offset', () => {
  assert.equal(anchorOffset(layouts, 5), null);
});
