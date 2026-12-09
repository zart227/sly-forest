import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { cardBack } from '@/assets';

export type Point = { readonly x: number; readonly y: number };

type Props = {
  from: Point;
  to: Point;
  width: number;
  height: number;
  durationMs: number;
  delayMs?: number;
  rotateFromDeg?: number;
  rotateToDeg?: number;
  endScale?: number;
  arcPx?: number;
};

/** Карта, летящая из точки в точку по дуге. Рисуется рубашкой вверх. */
export function FlyingCard({
  from,
  to,
  width,
  height,
  durationMs,
  delayMs = 0,
  rotateFromDeg = 0,
  rotateToDeg = 0,
  endScale = 1,
  arcPx = 0,
}: Props) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withDelay(
      delayMs,
      withTiming(1, { duration: durationMs, easing: Easing.out(Easing.cubic) }),
    );
  }, [delayMs, durationMs, progress]);

  const style = useAnimatedStyle(() => {
    const t = progress.value;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * arcPx;
    return {
      transform: [
        { translateX: x - width / 2 },
        { translateY: y - height / 2 },
        { rotate: `${rotateFromDeg + (rotateToDeg - rotateFromDeg) * t}deg` },
        { scale: 1 + (endScale - 1) * t },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.card, { width, height, borderRadius: Math.round(width * 0.08) }, style]}
    >
      <Image source={cardBack} style={styles.image} contentFit="cover" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
