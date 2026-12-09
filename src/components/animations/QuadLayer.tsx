import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { effects } from '@/assets';
import { FlipCard } from '@/components/animations/FlipCard';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import type { Animal } from '@/engine';

type Props = {
  animal: Animal;
  cardWidth: number;
  cardHeight: number;
  center: { x: number; y: number };
};

const cardCount = 4;
const columnGap = 0.62;
const gatheredGap = 6;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Сброс четвёрки: четыре карты вскрываются, собираются, растут и улетают. */
export function QuadLayer({ animal, cardWidth, cardHeight, center }: Props) {
  const enabled = useFxEnabled();
  const { flipMs, gatherMs, holdMs, flightMs, scale } = animationConfig.quad;
  const [visible, setVisible] = useState(true);
  const total = flipMs + gatherMs + holdMs + flightMs;
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, { duration: total, easing: Easing.linear });
    const timer = setTimeout(() => setVisible(false), total + 80);
    return () => clearTimeout(timer);
  }, [enabled, progress, total]);

  if (!enabled || !visible) {
    return null;
  }

  const moveStart = flipMs / total;
  const moveEnd = (flipMs + gatherMs) / total;
  const holdEnd = (flipMs + gatherMs + holdMs) / total;
  const cards = Array.from({ length: cardCount }, (_, index) => ({
    id: `quad-${animal}-${index}`,
    kind: 'animal' as const,
    animal,
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {cards.map((card, index) => (
        <QuadCard
          key={card.id}
          index={index}
          progress={progress}
          center={center}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          flipMs={flipMs}
          total={total}
          moveStart={moveStart}
          moveEnd={moveEnd}
          holdEnd={holdEnd}
          scale={scale}
          flipDurationMs={flipMs}
          card={card}
        />
      ))}
      <View style={[styles.burst, { left: center.x - 110, top: center.y - 110 }]}>
        <SpriteSheetPlayer
          source={effects.quad}
          size={220}
          duration={Math.max(400, holdMs)}
          loop={false}
        />
      </View>
    </View>
  );
}

type CardProps = {
  index: number;
  progress: { value: number };
  center: { x: number; y: number };
  cardWidth: number;
  cardHeight: number;
  flipMs: number;
  total: number;
  moveStart: number;
  moveEnd: number;
  holdEnd: number;
  scale: number;
  flipDurationMs: number;
  card: { id: string; kind: 'animal'; animal: Animal };
};

function QuadCard({
  index,
  progress,
  center,
  cardWidth,
  cardHeight,
  moveStart,
  moveEnd,
  holdEnd,
  scale,
  flipDurationMs,
  card,
}: CardProps) {
  const offset = index - (cardCount - 1) / 2;
  const startX = offset * cardWidth * columnGap;
  const endX = offset * gatheredGap;

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const moveT = clamp01((p - moveStart) / Math.max(0.001, moveEnd - moveStart));
    const x = startX + (endX - startX) * moveT;
    const riseT = clamp01((p - holdEnd) / Math.max(0.001, 1 - holdEnd));
    const growT = clamp01((p - moveEnd) / Math.max(0.001, holdEnd - moveEnd));
    return {
      transform: [
        { translateX: x },
        { translateY: -60 * riseT },
        { scale: 1 + (scale - 1) * growT },
      ],
      opacity: 1 - riseT,
    };
  });

  return (
    <Animated.View
      style={[
        styles.card,
        {
          left: center.x - cardWidth / 2,
          top: center.y - cardHeight / 2,
        },
        style,
      ]}
    >
      <FlipCard card={card} width={cardWidth} height={cardHeight} durationMs={flipDurationMs} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
  },
  burst: {
    position: 'absolute',
  },
});
