import { beforeEach, expect, jest, test } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';

import { Text } from '@/design-system';
import { serializeFavorites, type Favorite } from '@/features/favorites/favorites';
import { FavoritesProvider, useFavorites } from '@/features/favorites/favorites-context';
import { fireEvent, render, screen } from '@/test-utils/render';

import { FavoritesOptions } from './favorites-options-editor';
import { DEFAULT_FAVORITES_OPTIONS, type FavoritesWidgetOptions } from './favorites-options';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const STORAGE_KEY = 'freebus.favorites.v1';

// Two stations with a saved line between them: the line is hidden by default.
const items: Favorite[] = [
  { kind: 'station', stopId: '1', name: 'Central' },
  { kind: 'line', lineCode: '10007', shortName: '7', longName: 'Harbor<->Hills', agencyId: '3', type: 3 },
  { kind: 'station', stopId: '2', name: 'Harbor' },
];

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(STORAGE_KEY, serializeFavorites({ items, widgetOffered: true }));
});

function Harness() {
  const [options, setOptions] = useState<FavoritesWidgetOptions>(DEFAULT_FAVORITES_OPTIONS);
  const { items: saved } = useFavorites();
  return (
    <>
      <FavoritesOptions value={options} onChange={setOptions} scrollRef={{ current: null }} onDragChange={() => {}} />
      <Text>{`order:${saved.map((item) => (item.kind === 'station' ? item.stopId : item.kind)).join(',')}`}</Text>
      <Text>{`kinds:${options.kinds.join(',')}`}</Text>
    </>
  );
}

test('ticking a kind adds it, and lists its favorites to order', async () => {
  await render(<FavoritesProvider><Harness /></FavoritesProvider>);
  expect(await screen.findByText('Harbor')).toBeTruthy();
  expect(screen.queryByText('Harbor<->Hills')).toBeNull();

  await fireEvent.press(screen.getByText('Lines'));

  expect(screen.getByText('kinds:station,stopLine,line')).toBeTruthy();
  expect(await screen.findByText('Harbor<->Hills')).toBeTruthy();
});

test('moving a station earlier keeps the hidden line where it was', async () => {
  await render(<FavoritesProvider><Harness /></FavoritesProvider>);
  await screen.findByText('order:1,line,2');

  // The screen reader's way to drag: swipe up on Harbor's grip.
  fireEvent(screen.getByRole('adjustable', { name: 'Reorder Harbor' }), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });

  expect(await screen.findByText('order:2,line,1')).toBeTruthy();
  const stored = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!);
  expect(stored.items.map((item: Favorite) => item.kind)).toEqual(['station', 'line', 'station']);
});
