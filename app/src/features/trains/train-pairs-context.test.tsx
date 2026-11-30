import { beforeEach, expect, test } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from 'react-native';

import { Text } from '@/design-system';
import { registerHomeWidget } from '@/features/home-widgets/registry';
import { useHomeLayout } from '@/features/home-widgets/use-home-widgets';
import { fireEvent, render, screen } from '@/test-utils/render';

import type { TrainPair } from './train-pairs';
import { TrainPairsProvider, useTrainPairs } from './train-pairs-context';

// A never-arranged home page shows the default-on nearby widget; `trains` is
// registered so the layout keeps it (the real one is the widget folder's).
registerHomeWidget({ id: 'nearby', icon: 'stations', titleKey: '', descriptionKey: '', defaultOn: true, Component: () => null });
registerHomeWidget({ id: 'trains', icon: 'train', titleKey: '', descriptionKey: '', defaultOn: false, Component: () => null });

const STORAGE_KEY = 'freebus.trainPairs.v1';
const ab: TrainPair = { fromId: 'a', fromName: 'Alpha', toId: 'b', toName: 'Beta' };
const ba: TrainPair = { fromId: 'b', fromName: 'Beta', toId: 'a', toName: 'Alpha' };

function Probe() {
  const { saved, recent, ready, toggleSaved, recordRecent, isSaved } = useTrainPairs();
  const { ids } = useHomeLayout();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="star" onPress={() => toggleSaved(ab)} />
      <Pressable accessibilityRole="button" accessibilityLabel="search back" onPress={() => recordRecent(ba)} />
      <Text>{`ready:${ready}`}</Text>
      <Text>{`saved:${saved.map((p) => `${p.fromId}>${p.toId}`).join(',')}`}</Text>
      <Text>{`recent:${recent.map((p) => `${p.fromId}>${p.toId}`).join(',')}`}</Text>
      <Text>{`isSaved:${isSaved(ba)}`}</Text>
      <Text>{`layout:${ids.join(',')}`}</Text>
    </>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('the first saved route puts the Trains widget first on a never-arranged home page, once', async () => {
  await render(<TrainPairsProvider><Probe /></TrainPairsProvider>);
  await screen.findByText('ready:true');

  await fireEvent.press(screen.getByRole('button', { name: 'star' }));
  expect(screen.getByText('saved:a>b')).toBeTruthy();
  // Saving A to B does not save the way back: each direction is its own route.
  expect(screen.getByText('isSaved:false')).toBeTruthy();
  expect(screen.getByText('layout:trains,nearby')).toBeTruthy();
  const stored = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!);
  expect(stored).toMatchObject({ saved: [ab], widgetOffered: true });
});

test('searching a saved route the other way records it as its own recent and leaves the saved one', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ saved: [ab], recent: [ab], widgetOffered: true }));
  await render(<TrainPairsProvider><Probe /></TrainPairsProvider>);
  await screen.findByText('saved:a>b');

  await fireEvent.press(screen.getByRole('button', { name: 'search back' }));
  expect(screen.getByText('saved:a>b')).toBeTruthy();
  expect(screen.getByText('recent:b>a,a>b')).toBeTruthy();
});

test('an unreadable file shows nothing and is not overwritten until something is recorded', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, '{broken');
  await render(<TrainPairsProvider><Probe /></TrainPairsProvider>);
  await screen.findByText('ready:true');

  expect(screen.getByText('saved:')).toBeTruthy();
  expect(await AsyncStorage.getItem(STORAGE_KEY)).toBe('{broken');
});
