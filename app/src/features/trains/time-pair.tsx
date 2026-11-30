import { StyleSheet, View } from 'react-native';

import { Icon, Space, Text, type TextProps } from '@/design-system';

type TimePairProps = {
  departure: string;
  arrival: string;
  variant: TextProps['variant'];
  iconSize: 'sm' | 'lg';
  /** Ink for both times; past rows read secondary. */
  color?: TextProps['color'];
  /** The departure struck through (a known delay), with the prediction after it. */
  predicted?: string | null;
};

/**
 * "07:12 -> 07:58" as two texts and a directional arrow, never one string, so
 * the arrow mirrors with the layout in Hebrew.
 */
export function TimePair({ departure, arrival, variant, iconSize, color, predicted = null }: TimePairProps) {
  return (
    <View style={styles.row}>
      {predicted === null ? (
        <Text variant={variant} emphasized numeric color={color}>{departure}</Text>
      ) : (
        <>
          <Text variant={variant} numeric color="textSecondary" style={styles.struck}>{departure}</Text>
          <Text variant={variant} emphasized numeric color="danger">{predicted}</Text>
        </>
      )}
      <Icon name="arrowForward" size={iconSize} color="textSecondary" />
      <Text variant={variant} numeric color={color}>{arrival}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  struck: { textDecorationLine: 'line-through' },
});
