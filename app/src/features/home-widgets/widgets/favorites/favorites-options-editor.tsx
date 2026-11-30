import { useTranslation } from 'react-i18next';

import { ListRow, ListSection, Text } from '@/design-system';
import { favoriteKey } from '@/features/favorites/favorites';
import { useFavorites } from '@/features/favorites/favorites-context';
import { hapticSelected } from '@/lib/haptics';

import type { HomeWidgetEditorProps } from '../../registry';
import { ReorderableRows } from '../../reorderable-rows';

import { FavoriteLeading, favoriteName, favoriteTitles } from './favorite-identity';
import { FAVORITE_KINDS, shownFavorites, toggleKind, type FavoritesWidgetOptions } from './favorites-options';

/**
 * Which kinds of favorite the widget shows, and the order it shows them in.
 *
 * The order is the favorites' own, not a copy kept for the widget: the
 * Stations and Lines tabs list favorites in the same order, so the rider
 * arranges them once. Only the kinds the widget shows are listed here, and
 * moving one leaves the hidden ones where they were (see `moveFavorite`).
 */
export function FavoritesOptions({ value, onChange, scrollRef, onDragChange }: HomeWidgetEditorProps<FavoritesWidgetOptions>) {
  const { t } = useTranslation();
  const { items, move } = useFavorites();
  const shown = shownFavorites(items, value);
  const keys = shown.map(favoriteKey);

  return (
    <>
      <ListSection title={t('homeWidgets.favoritesShowTitle')} footer={t('homeWidgets.favoritesShowFooter')}>
        {FAVORITE_KINDS.map((kind) => {
          const selected = value.kinds.includes(kind);
          // The last kind left stays: a widget that shows nothing is one to
          // take off the page instead.
          const locked = selected && value.kinds.length === 1;
          return (
            <ListRow
              key={kind}
              title={t(`homeWidgets.favoritesKind.${kind}`)}
              subtitle={t(`homeWidgets.favoritesKind.${kind}Hint`)}
              accessory="check"
              selected={selected}
              disabled={locked}
              onPress={() => {
                hapticSelected();
                onChange(toggleKind(value, kind));
              }}
            />
          );
        })}
      </ListSection>

      <ListSection title={t('homeWidgets.favoritesOrderTitle')} footer={shown.length > 1 ? t('homeWidgets.favoritesOrderFooter') : undefined}>
        {shown.length === 0 ? (
          <ListRow title={<Text variant="subheadline" color="textSecondary">{t('homeWidgets.favoritesOrderEmpty')}</Text>} />
        ) : (
          <ReorderableRows
            items={shown}
            keyOf={favoriteKey}
            onMove={(from, to) => move(keys, from, to)}
            onDragChange={onDragChange}
            scrollRef={scrollRef}
            handleLabel={(favorite) => t('homeWidgets.reorder', { name: favoriteName(favorite) })}
            positionLabel={(index, count) => t('homeWidgets.position', { index: index + 1, count })}
            renderRow={(favorite, _index, grip) => {
              const { title, subtitle } = favoriteTitles(t, favorite);
              return (
                <ListRow
                  leading={<FavoriteLeading favorite={favorite} />}
                  title={title}
                  subtitle={subtitle}
                  titleLines={1}
                  trailing={grip}
                />
              );
            }}
          />
        )}
      </ListSection>
    </>
  );
}
