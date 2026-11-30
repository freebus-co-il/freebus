import { StyleSheet, View } from 'react-native';

import { Icon, Space, Text } from '@/design-system';

/** "From -> To" as two names and a directional arrow; each name shrinks and
 *  truncates on its own, so a long origin cannot push the destination away. */
export function PairTitle({ from, to }: { from: string; to: string }) {
  return (
    <View style={styles.row}>
      <Text variant="callout" emphasized numberOfLines={1} style={styles.name}>{from}</Text>
      <Icon name="arrowForward" size="xs" color="textSecondary" />
      <Text variant="callout" emphasized numberOfLines={1} style={styles.name}>{to}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  name: { flexShrink: 1 },
});
