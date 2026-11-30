import { expect, test } from '@jest/globals';
import { useState } from 'react';

import { Text } from '@/design-system';
import { fireEvent, render, screen } from '@/test-utils/render';

import { TrainsOptions } from './trains-options-editor';
import { DEFAULT_TRAINS_OPTIONS, type TrainsWidgetOptions } from './trains-options';

function Harness() {
  const [options, setOptions] = useState<TrainsWidgetOptions>(DEFAULT_TRAINS_OPTIONS);
  return (
    <>
      <TrainsOptions value={options} onChange={setOptions} scrollRef={{ current: null }} onDragChange={() => {}} />
      <Text>{`rows:${options.rows}`}</Text>
    </>
  );
}

test('picking a row count selects it', async () => {
  await render(<Harness />);
  expect(screen.getByRole('radio', { name: '4 routes' }).props.accessibilityState).toMatchObject({ selected: true });

  await fireEvent.press(screen.getByRole('radio', { name: '1 route' }));

  expect(screen.getByText('rows:1')).toBeTruthy();
  expect(screen.getByRole('radio', { name: '1 route' }).props.accessibilityState).toMatchObject({ selected: true });
});

