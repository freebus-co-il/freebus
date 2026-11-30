import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, { withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Motion, Space } from '@/design-system';

const SPRING = { duration: Motion.snappy.duration, dampingRatio: Motion.snappy.dampingRatio };
const START = { translateY: Space.lg, scale: 0.9 };

/** Rises and grows in on the snappy spring; the reverse on the way out. The
 *  motion is on this wrapper, never on the glass itself (see `Glass`), and
 *  Reanimated drops it under Reduce Motion. */
function entering() {
  'worklet';
  return {
    initialValues: { transform: [{ translateY: START.translateY }, { scale: START.scale }] },
    animations: { transform: [{ translateY: withSpring(0, SPRING) }, { scale: withSpring(1, SPRING) }] },
  };
}

function exiting() {
  'worklet';
  return {
    initialValues: { transform: [{ translateY: 0 }, { scale: 1 }] },
    animations: { transform: [{ translateY: withSpring(START.translateY, SPRING) }, { scale: withSpring(START.scale, SPRING) }] },
  };
}

/** The floating "Now" button over today's list, pointing at the next train
 *  when it has scrolled out of view. */
export function NowPill({ above, onPress }: { above: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={entering} exiting={exiting} style={[styles.wrap, { bottom: insets.bottom + Space.lg }]} pointerEvents="box-none">
      <Button
        variant="glass"
        size="sm"
        icon={above ? 'chevronUp' : 'chevronDown'}
        label={t('trains.jumpToNow')}
        accessibilityLabel={t('trains.jumpToNowA11y')}
        onPress={onPress}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignSelf: 'center' },
});
