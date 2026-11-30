import { expect, jest, test } from '@jest/globals';

import { formatIsraelClockTime } from '@/lib/format';
import { HAIFA, LOD, SAVIDOR, isoFromNow, railJourney, railLeg } from '@/test-utils/rail';
import { fireEvent, render, screen } from '@/test-utils/render';

import { TrainJourneyRow } from './train-journey-row';

const noTags = { arrivesFirst: false, lastInTime: null };

test('an upcoming direct train reads as one sentence with its countdown', async () => {
  const dep = isoFromNow(9);
  const arr = isoFromNow(55);
  const journey = railJourney([railLeg(SAVIDOR, dep, HAIFA, arr)]);
  const onPress = jest.fn();
  await render(<TrainJourneyRow journey={journey} now={new Date()} past={false} tags={{ arrivesFirst: true, lastInTime: null }} onPress={onPress} />);

  const row = screen.getByRole('button', {
    name: `Departs ${formatIsraelClockTime(dep)}, arrives ${formatIsraelClockTime(arr)}, 46 min, Direct, Train 123, towards Haifa Center HaShmona, leaves in 9 minutes, Arrives first`,
  });
  expect(screen.getByText('in 9 min')).toBeTruthy();
  await fireEvent.press(row);
  expect(onPress).toHaveBeenCalled();
});

test('a change under 5 minutes is named and tagged', async () => {
  const journey = railJourney([
    railLeg(SAVIDOR, isoFromNow(90), LOD, isoFromNow(110)),
    railLeg(LOD, isoFromNow(113), HAIFA, isoFromNow(200), { trainNumber: '456' }),
  ]);
  await render(<TrainJourneyRow journey={journey} now={new Date()} past={false} tags={noTags} onPress={() => {}} />);

  expect(screen.getByRole('button', { name: /Change at Lod, Tight change/ })).toBeTruthy();
  expect(screen.getByText('Tight change')).toBeTruthy();
});

test('a train that left says how long ago', async () => {
  const journey = railJourney([railLeg(SAVIDOR, isoFromNow(-3), HAIFA, isoFromNow(43))]);
  await render(<TrainJourneyRow journey={journey} now={new Date()} past tags={noTags} onPress={() => {}} />);

  expect(screen.getByRole('button', { name: /^Departed 3 minutes ago, Departed / })).toBeTruthy();
  expect(screen.getByText('Left 3 min ago')).toBeTruthy();
});
