import assert from 'node:assert/strict';
import { test } from 'node:test';

import { anchorOffset, listIdentity, rowLayoutsFor } from './row-offsets';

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

test('measurements reset for a new pair or day, not for a new time on the same list', () => {
  const list = listIdentity('37358', '37376', '2026-11-30');
  assert.equal(listIdentity('37358', '37376', '2026-11-30'), list);
  assert.notEqual(listIdentity('37378', '37376', '2026-11-30'), list);
  assert.notEqual(listIdentity('37358', '37382', '2026-11-30'), list);
  assert.notEqual(listIdentity('37358', '37376', '2026-12-01'), list);
});

test('a new list starts with no measurements; the same list keeps its own', () => {
  const tlv = rowLayoutsFor(null, 'a>b@d');
  tlv.rows.set(3, { y: 400, height: 90 });
  assert.equal(rowLayoutsFor(tlv, 'a>b@d'), tlv);
  const batGalim = rowLayoutsFor(tlv, 'c>b@d');
  assert.equal(anchorOffset(batGalim.rows, 3), null);
});
