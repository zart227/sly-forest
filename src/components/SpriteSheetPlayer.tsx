import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';

type Props = {
  source: number;
  duration: number;
  frames?: number;
  loop?: boolean;
  size?: number;
  playKey?: string | number;
  style?: StyleProp<ViewStyle>;
};

export function SpriteSheetPlayer({
  source,
  duration,
  frames = animationConfig.sprites.frames,
  loop = false,
  size = animationConfig.sprites.size,
  playKey = 0,
  style,
}: Props) {
  const scale = useMotionScale();
  const progress = useSharedValue(0);
  const { columns, rows } = animationConfig.sprites;

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
    const step = withTiming(frames, {
      duration: scaleDuration(duration, scale),
      easing: Easing.linear,
    });
    progress.value = loop ? withRepeat(step, -1, false) : step;
    return () => {
      cancelAnimation(progress);
    };
  }, [duration, frames, loop, playKey, progress, scale]);

  const frameStyle = useAnimatedStyle(() => {
    const frame = Math.min(frames - 1, Math.floor(progress.value));
    return {
      transform: [
        { translateX: -(frame % columns) * size },
        { translateY: -Math.floor(frame / columns) * size },
      ],
    };
  });

  return (
    <View style={[styles.clip, { width: size, height: size }, style]} pointerEvents="none">
      <Animated.View style={[{ width: size * columns, height: size * rows }, frameStyle]}>
        <Image
          source={source}
          style={{ width: size * columns, height: size * rows }}
          contentFit="fill"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
