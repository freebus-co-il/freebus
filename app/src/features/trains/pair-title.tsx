import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Space, Text } from '@/design-system';

/**
 * "From -> To" as two names and a directional arrow; each name shrinks and
 * truncates on its own, so a long origin cannot push the destination away.
 * Each name is keyed by itself, so when a reverse swaps them React moves the
 * two views rather than retyping them, and a layout transition on the row
 * (`layout`) animates the crossing.
 */
export function PairTitle({ from, to, layout }: { from: string; to: string; layout?: ComponentProps<typeof Animated.View>['layout'] }) {
  const name = (text: string, key: string) => (
    <Animated.View key={key} layout={layout} style={styles.name}>
      <Text variant="callout" emphasized numberOfLines={1}>{text}</Text>
    </Animated.View>
  );
  return (
    <View style={styles.row}>
      {name(from, `name:${from}`)}
      <Icon key="arrow" name="arrowForward" size="xs" color="textSecondary" />
      {name(to, `name:${to}`)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  name: { flexShrink: 1 },
});
