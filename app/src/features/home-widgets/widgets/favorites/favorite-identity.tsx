import type { TFunction } from 'i18next';

import { LineBadge } from '@/components/line-badge';
import { StationIcon, stationKindOf } from '@/components/station-icon';
import type { Favorite } from '@/features/favorites/favorites';
import { formatHeadsign } from '@/features/results/itinerary-facts';

/**
 * What one favorite is called and how it is marked, the same on the widget
 * and on its options page, so the row the rider drags is recognisably the
 * row on their home screen.
 */
export function favoriteTitles(t: TFunction, favorite: Favorite): { title: string; subtitle?: string } {
  switch (favorite.kind) {
    case 'station':
      return { title: favorite.name };
    case 'line':
      return { title: favorite.longName ?? favorite.shortName ?? '' };
    case 'stopLine': {
      const towards = favorite.headsign.trim() === '' ? '' : formatHeadsign(favorite.headsign);
      return towards === ''
        ? { title: favorite.stopName }
        : { title: t('line.direction', { name: towards }), subtitle: favorite.stopName };
    }
  }
}

/** The name a screen reader and the remove prompt use. */
export function favoriteName(favorite: Favorite): string {
  switch (favorite.kind) {
    case 'station':
      return favorite.name;
    case 'line':
      return `${favorite.shortName ?? ''} ${favorite.longName ?? ''}`.trim();
    case 'stopLine':
      return `${favorite.shortName ?? ''} ${favorite.stopName}`.trim();
  }
}

export function FavoriteLeading({ favorite }: { favorite: Favorite }) {
  return favorite.kind === 'station'
    ? <StationIcon kind={stationKindOf(favorite)} />
    : <LineBadge route={favorite} />;
}
