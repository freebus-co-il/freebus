import { useTranslation } from 'react-i18next';

import { ListRow, ListSection } from '@/design-system';
import { hapticSelected } from '@/lib/haptics';

import type { HomeWidgetEditorProps } from '../../registry';

import { TRAIN_ROW_COUNTS, type TrainsWidgetOptions } from './trains-options';

/**
 * How many saved routes the Trains widget lists. Saved routes are listed in
 * the order they were saved.
 */
export function TrainsOptions({ value, onChange }: HomeWidgetEditorProps<TrainsWidgetOptions>) {
  const { t } = useTranslation();
  return (
    <ListSection title={t('trains.optionsRows')}>
      {TRAIN_ROW_COUNTS.map((rows) => {
        const selected = value.rows === rows;
        return (
          <ListRow
            key={rows}
            title={t('trains.optionsSummary', { count: rows })}
            accessory="check"
            selected={selected}
            // Re-picking the chosen count changes nothing, so it does not buzz.
            onPress={() => {
              if (selected) return;
              hapticSelected();
              onChange({ ...value, rows });
            }}
          />
        );
      })}
    </ListSection>
  );
}
