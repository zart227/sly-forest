import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Появление экрана: прозрачность и сдвиг на 24 px за 250 мс. */
export function ScreenFade({ children, style }: Props) {
  const motionScale = useMotionScale();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: scaleDuration(animationConfig.screen.durationMs, motionScale),
      easing: Easing.out(Easing.cubic),
    });
  }, [motionScale, progress]);

  const fadeStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * animationConfig.screen.shiftPx }],
  }));

  return <Animated.View style={[styles.fill, style, fadeStyle]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
