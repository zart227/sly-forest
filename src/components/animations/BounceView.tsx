import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useFxEnabled, useMotionScale } from '@/animations/useReduceMotion';

type Props = {
  children: ReactNode;
  active?: boolean;
  amplitude?: number;
  cycles?: number;
  style?: StyleProp<ViewStyle>;
};

/** Подпрыгивание: несколько затухающих скачков вверх. */
export function BounceView({ children, active = true, amplitude = 12, cycles = 3, style }: Props) {
  const motionScale = useMotionScale();
  const fx = useFxEnabled();
  const rise = useSharedValue(0);
  const step = scaleDuration(animationConfig.win.bounceMs / 4, motionScale);

  useEffect(() => {
    rise.value = 0;
    if (!active || !fx) {
      return;
    }
    rise.value = withRepeat(
      withSequence(
        withTiming(1, { duration: step, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: step, easing: Easing.in(Easing.quad) }),
      ),
      cycles,
      false,
    );
  }, [active, cycles, fx, rise, step]);

  const bounceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -amplitude * rise.value }],
  }));

  return <Animated.View style={[styles.wrap, style, bounceStyle]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
});
