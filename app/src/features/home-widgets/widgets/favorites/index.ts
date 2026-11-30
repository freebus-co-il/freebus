import { FAVORITES_WIDGET_ID } from '@/features/favorites/offer-widget';

import type { HomeWidgetDefinition } from '../../registry';

import { FavoritesOptions } from './favorites-options-editor';
import {
  DEFAULT_FAVORITES_OPTIONS, favoritesSummaryKey, parseFavoritesOptions, type FavoritesWidgetOptions,
} from './favorites-options';
import { FavoritesWidget } from './favorites-widget';

/** Saved stations, pinned lines and lines, the kinds and order the rider
 *  picks. Not on by default: it joins the page on the rider's first save (see
 *  `useFavoriteToggle`). */
export const favoritesWidget: HomeWidgetDefinition<FavoritesWidgetOptions> = {
  id: FAVORITES_WIDGET_ID,
  icon: 'star',
  titleKey: 'homeWidgets.favoritesTitle',
  descriptionKey: 'homeWidgets.favoritesDescription',
  Component: FavoritesWidget,
  options: {
    defaults: DEFAULT_FAVORITES_OPTIONS,
    parse: parseFavoritesOptions,
    summaryKey: favoritesSummaryKey,
    Editor: FavoritesOptions,
  },
};
