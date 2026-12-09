import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';
import { cardBack, cardFace } from '@/assets';
import type { Card as EngineCard } from '@/engine';
import { colors } from '@/theme';

type Props = {
  card: EngineCard;
  width: number;
  height: number;
  durationMs?: number;
  playKey?: string | number;
};

/** Переворот карты по оси Y. Рубашка и лицо меняются на 90°, обрезки граней нет. */
export function FlipCard({
  card,
  width,
  height,
  durationMs = animationConfig.flip.durationMs,
  playKey = 0,
}: Props) {
  const motionScale = useMotionScale();
  const turn = useSharedValue(0);

  useEffect(() => {
    turn.value = 0;
    turn.value = withTiming(180, {
      duration: scaleDuration(durationMs, motionScale),
      easing: Easing.out(Easing.cubic),
    });
  }, [durationMs, motionScale, playKey, turn]);

  const turnStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: animationConfig.flip.perspective },
      { rotateY: `${turn.value}deg` },
    ],
  }));

  return (
    <Animated.View style={[{ width, height }, turnStyle]}>
      <View style={[styles.face, { width, height }]}>
        <Image source={cardBack} style={styles.image} contentFit="cover" />
      </View>
      <View style={[styles.face, styles.front, { width, height }]}>
        <Image source={cardFace(card)} style={styles.image} contentFit="cover" />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.cream,
    overflow: 'hidden',
    backgroundColor: colors.feltDeep,
    backfaceVisibility: 'hidden',
  },
  front: {
    transform: [{ rotateY: '180deg' }],
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
