import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Layout, Opacity, Radius, Size, Text, useColors } from '@/design-system';
import { SPINE_COLUMN_WIDTH, SPINE_WIDTH } from '@/features/lines/stop-spine';

/** As many dots as read as "and so on", each as wide as the spine. */
const DOT_COUNT = 3;

/**
 * The stops a train calls at between boarding and getting off, folded into
 * one row on the spine's column: "3 stops in between". Tapping it unfolds them
 * in place. The layout of `PreviousStopsRow`, plus a chevron and an expanded state.
 */
export function IntermediateStopsRow({ count, color, expanded, onPress }: {
  count: number; color: string; expanded: boolean; onPress: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const label = t('trains.stopsBetween', { count });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('trains.a11yStopsHint')}
      accessibilityState={{ expanded }}
      onPress={onPress}
      android_ripple={{ color: colors.fillPressed }}
      style={({ pressed }) => [styles.row, pressed && Platform.OS === 'ios' && { backgroundColor: colors.fillPressed }]}
    >
      <View style={styles.spineColumn}>
        {Array.from({ length: DOT_COUNT }, (_, index) => (
          <View key={index} style={[styles.dot, { backgroundColor: color }]} />
        ))}
      </View>
      <Text variant="subheadline" color="textSecondary" style={styles.label}>{label}</Text>
      <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size="sm" color="textTertiary" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingEnd: Layout.rowPaddingH, minHeight: Size.row.dense },
  spineColumn: {
    width: SPINE_COLUMN_WIDTH,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    opacity: Opacity.done,
  },
  dot: { width: SPINE_WIDTH, height: SPINE_WIDTH, borderRadius: Radius.full },
  label: { flex: 1 },
});
