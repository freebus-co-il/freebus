import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RailStation } from '@/api/rail-types';

import { filterStations, normalizeStationName } from './station-filter';

// Real feed ids and names: the airport is written with two apostrophes, and
// Tel Aviv Center is the station everyone calls Savidor.
const st = (stopId: string, name: string): RailStation => ({ stopId, name, lat: 0, lon: 0 });
const airport = st('37306', "נתב''ג");
const center = st('37358', 'תל אביב מרכז');
const haganah = st('37292', 'תל אביב ההגנה');
const beersheva = st('37312', "Be'er Sheba - Center");
const all = [airport, beersheva, haganah, center];

test('quotes, geresh, gershayim and hyphens are ignored', () => {
  assert.equal(normalizeStationName('נתב״ג'), normalizeStationName("נתב''ג"));
  assert.equal(normalizeStationName("Be'er Sheba - Center"), 'beer sheba center');
});

test('the airport matches with or without its quote marks, and by alias', () => {
  assert.deepEqual(filterStations(all, 'נתבג'), [airport]);
  assert.deepEqual(filterStations(all, 'נתב"ג'), [airport]);
  assert.deepEqual(filterStations(all, 'Ben Gurion'), [airport]);
});

test('aliases and other-language names match, case-insensitively', () => {
  assert.deepEqual(filterStations(all, 'SAVIDOR'), [center]);
  assert.deepEqual(filterStations(all, 'haganah', new Map([['37292', ['Tel Aviv Haganah']]])), [haganah]);
});

test('every word must match, and names starting with the query come first', () => {
  assert.deepEqual(filterStations(all, 'אביב'), [haganah, center]);
  assert.deepEqual(filterStations(all, 'center beer'), [beersheva]);
  assert.deepEqual(filterStations(all, 'מרכז'), [center]);
  assert.deepEqual(filterStations([st('1', 'X Center'), st('2', 'Center Y')], 'cen').map((s) => s.stopId), ['1', '2']);
});

test('an empty query keeps every station in order', () => {
  assert.deepEqual(filterStations(all, '  '), all);
});

// Haifa's stations by their real ids: Center HaShmona, Hof HaCarmel (the feed
// calls it Carmel Beach in English), Bat Galim, Merkazit HaMifrats.
const haifaCenter = st('37380', 'Haifa Center');
const carmelBeach = st('37376', 'Carmel Beach');
const batGalim = st('37378', 'Bat Galim');
const mifrats = st('42507', 'HaMifrats Central Station');
const haifa = [batGalim, carmelBeach, haifaCenter, mifrats, center];

test('a city name finds every station in it, whatever each one is called', () => {
  assert.deepEqual(filterStations(haifa, 'haifa').map((s) => s.stopId).sort(), ['37376', '37378', '37380', '42507']);
  assert.deepEqual(filterStations(haifa, 'חיפה').map((s) => s.stopId).sort(), ['37376', '37378', '37380', '42507']);
});

test('Hof HaCarmel finds Carmel Beach', () => {
  assert.deepEqual(filterStations(haifa, 'hof hacarmel'), [carmelBeach]);
});
