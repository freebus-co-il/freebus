import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isolateName, localizedPair } from './station-names';

const pair = { fromId: '37376', fromName: 'חוף הכרמל', toId: '99999', toName: 'תחנה שנסגרה' };
const english = [{ stopId: '37376', name: 'Carmel Beach', lat: 0, lon: 0 }];

test('a saved pair takes each name from the station list, the snapshot only for a station it lacks', () => {
  assert.deepEqual(localizedPair(pair, english), { ...pair, fromName: 'Carmel Beach' });
  assert.deepEqual(localizedPair(pair, undefined), pair);
});

test('a name in a sentence is direction-isolated', () => {
  assert.equal(isolateName('נתניה'), '⁨נתניה⁩');
});
