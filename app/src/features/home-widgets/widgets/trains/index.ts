import { TRAINS_WIDGET_ID } from '@/features/trains/offer-widget';

import type { HomeWidgetDefinition } from '../../registry';

import { TrainsOptions } from './trains-options-editor';
import { DEFAULT_TRAINS_OPTIONS, parseTrainsOptions, trainsSummary, type TrainsWidgetOptions } from './trains-options';
import { TrainsWidget } from './trains-widget';

/** The next trains on the rider's saved and recent routes. Not on by
 *  default: it joins the page on the rider's first saved route (see
 *  `offerTrainsWidget`) or when they add it themselves. */
export const trainsWidget: HomeWidgetDefinition<TrainsWidgetOptions> = {
  id: TRAINS_WIDGET_ID,
  icon: 'train',
  titleKey: 'homeWidgets.trainsTitle',
  descriptionKey: 'homeWidgets.trainsDescription',
  defaultOn: false,
  Component: TrainsWidget,
  options: {
    defaults: DEFAULT_TRAINS_OPTIONS,
    parse: parseTrainsOptions,
    summaryKey: trainsSummary,
    Editor: TrainsOptions,
  },
};
