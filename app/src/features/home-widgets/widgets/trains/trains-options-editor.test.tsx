import { expect, jest, test } from '@jest/globals';
import { useState } from 'react';

import { Text } from '@/design-system';
import { fireEvent, render, screen } from '@/test-utils/render';

import { TrainsOptions } from './trains-options-editor';
import { DEFAULT_TRAINS_OPTIONS, type TrainsWidgetOptions } from './trains-options';

jest.mock('@/features/trains/train-pairs', () => ({ pairKey: () => '' }));

function Harness() {
  const [options, setOptions] = useState<TrainsWidgetOptions>(DEFAULT_TRAINS_OPTIONS);
  return (
    <>
      <TrainsOptions value={options} onChange={setOptions} scrollRef={{ current: null }} onDragChange={() => {}} />
      <Text>{`rows:${options.rows} recent:${options.includeRecent}`}</Text>
    </>
  );
}

test('picking a row count selects it', async () => {
  await render(<Harness />);
  expect(screen.getByRole('radio', { name: '3 routes' }).props.accessibilityState).toMatchObject({ selected: true });

  await fireEvent.press(screen.getByRole('radio', { name: '1 route' }));

  expect(screen.getByText('rows:1 recent:true')).toBeTruthy();
  expect(screen.getByRole('radio', { name: '1 route' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('recent searches can be turned off', async () => {
  await render(<Harness />);

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Include recent searches' }));

  expect(screen.getByText('rows:3 recent:false')).toBeTruthy();
});
