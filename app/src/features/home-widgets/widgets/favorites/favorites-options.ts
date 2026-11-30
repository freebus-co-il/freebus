import type { Favorite } from '@/features/favorites/favorites';

export type FavoriteKind = Favorite['kind'];

/** Every kind, in the order the options page lists them. */
export const FAVORITE_KINDS: readonly FavoriteKind[] = ['station', 'stopLine', 'line'];

/**
 * Which kinds of favorite the widget shows. Never empty: a widget showing
 * nothing is one the rider should take off the page instead, so the last
 * kind cannot be unticked (see `toggleKind`).
 */
export type FavoritesWidgetOptions = {
  kinds: FavoriteKind[];
};

/** What the widget showed before it had options: saved lines have no one stop
 *  to count down to, so they are opt-in. */
export const DEFAULT_FAVORITES_OPTIONS: FavoritesWidgetOptions = { kinds: ['station', 'stopLine'] };

/** Kept in `FAVORITE_KINDS` order with no repeats, so the summary key and the
 *  stored value do not depend on the order the rider ticked them in. */
function normalise(kinds: readonly FavoriteKind[]): FavoriteKind[] {
  return FAVORITE_KINDS.filter((kind) => kinds.includes(kind));
}

export function parseFavoritesOptions(raw: unknown): FavoritesWidgetOptions {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_FAVORITES_OPTIONS;
  const stored = (raw as { kinds?: unknown }).kinds;
  if (!Array.isArray(stored)) return DEFAULT_FAVORITES_OPTIONS;
  const kinds = normalise(stored.filter((kind): kind is FavoriteKind => FAVORITE_KINDS.includes(kind as FavoriteKind)));
  return kinds.length === 0 ? DEFAULT_FAVORITES_OPTIONS : { kinds };
}

/** Ticks or unticks one kind; unticking the only one left changes nothing. */
export function toggleKind(options: FavoritesWidgetOptions, kind: FavoriteKind): FavoritesWidgetOptions {
  if (!options.kinds.includes(kind)) return { kinds: normalise([...options.kinds, kind]) };
  if (options.kinds.length === 1) return options;
  return { kinds: options.kinds.filter((k) => k !== kind) };
}

/** The editor row's summary: one key per combination of kinds. */
export function favoritesSummaryKey(options: FavoritesWidgetOptions): string {
  const kinds = normalise(options.kinds);
  const name = kinds.length === FAVORITE_KINDS.length ? 'all' : kinds.join('_');
  return `homeWidgets.favoritesKinds.${name}`;
}

export function shownFavorites(items: readonly Favorite[], options: FavoritesWidgetOptions): Favorite[] {
  return items.filter((item) => options.kinds.includes(item.kind));
}
