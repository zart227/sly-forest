import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';

type Props = {
  active: boolean;
  children: ReactNode;
  amplitude?: number;
  durationMs?: number;
  style?: StyleProp<ViewStyle>;
};

/** Тряска содержимого: затухающие колебания по горизонтали. */
export function ShakeView({
  active,
  children,
  amplitude = animationConfig.caught.shakePx,
  durationMs = animationConfig.caught.shakeMs,
  style,
}: Props) {
  const motionScale = useMotionScale();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    if (!active) {
      return;
    }
    progress.value = withTiming(1, {
      duration: scaleDuration(durationMs, motionScale),
      easing: Easing.linear,
    });
  }, [active, durationMs, motionScale, progress]);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          Math.sin(progress.value * Math.PI * 6) * amplitude * (1 - progress.value),
      },
    ],
  }));

  return <Animated.View style={[styles.wrap, style, shakeStyle]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
