import { useTranslation } from 'react-i18next';

import { ListRow, ListSection } from '@/design-system';
import { hapticSelected } from '@/lib/haptics';

import type { HomeWidgetEditorProps } from '../../registry';

import { TRAIN_ROW_COUNTS, type TrainsWidgetOptions } from './trains-options';

/**
 * How many routes the Trains widget lists, and whether recent searches may
 * fill the rows saved routes leave empty. Saved routes are listed in the
 * order they were saved.
 */
export function TrainsOptions({ value, onChange }: HomeWidgetEditorProps<TrainsWidgetOptions>) {
  const { t } = useTranslation();
  return (
    <>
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

      <ListSection>
        <ListRow
          title={t('trains.optionsIncludeRecent')}
          accessory="check"
          selection="multiple"
          selected={value.includeRecent}
          onPress={() => {
            hapticSelected();
            onChange({ ...value, includeRecent: !value.includeRecent });
          }}
        />
      </ListSection>
    </>
  );
}
