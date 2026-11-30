/** The Trains home widget's id. Stable forever: it keys the stored layout. */
export const TRAINS_WIDGET_ID = 'trains';

/**
 * The home layout after the rider's first saved train route, or `null` to
 * leave it. The same placement rule as `offerFavoritesWidget`: first on a page
 * the rider never arranged, last on one they did.
 */
export function offerTrainsWidget(layout: readonly string[], arranged: boolean): string[] | null {
  if (layout.includes(TRAINS_WIDGET_ID)) return null;
  return arranged ? [...layout, TRAINS_WIDGET_ID] : [TRAINS_WIDGET_ID, ...layout];
}
