import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { useMotionScale } from '@/animations/useReduceMotion';

type Props = {
  source: number;
  frames?: number;
  duration: number;
  loop?: boolean;
  width?: number;
  height?: number;
};

export function SpriteSheetPlayer({
  source,
  frames = animationConfig.sprites.frames,
  duration,
  loop = false,
  width = 128,
  height = 64,
}: Props) {
  const scale = useMotionScale();
  const progress = useSharedValue(0);
  const columns = animationConfig.sprites.columns;
  const rows = animationConfig.sprites.rows;

  useEffect(() => {
    progress.value = 0;
    const animation = withTiming(frames, { duration: Math.max(1, duration * scale) });
    progress.value = loop ? withRepeat(animation, -1, false) : animation;
    return () => {
      cancelAnimation(progress);
    };
  }, [duration, frames, loop, progress, scale]);

  const style = useAnimatedStyle(() => {
    const frame = Math.min(frames - 1, Math.floor(progress.value));
    const column = frame % columns;
    const row = Math.floor(frame / columns) % rows;
    return {
      transform: [{ translateX: -column * width }, { translateY: -row * height }],
    };
  });

  return (
    <View style={[styles.clip, { width, height }]}>
      <Animated.View style={[{ width: width * columns, height: height * rows }, style]}>
        <Image source={source} style={{ width: width * columns, height: height * rows }} contentFit="fill" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
