import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useFxEnabled, useMotionScale } from '@/animations/useReduceMotion';
import { effects } from '@/assets';
import { Card } from '@/components/Card';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { quartetFaces } from '@/features/table/quartetCue';
import type { Animal } from '@/engine';
import { colors } from '@/theme';

type Props = {
  animal: Animal;
  cardWidth: number;
  cardHeight: number;
  center: { x: number; y: number };
  /** Who discarded the quartet, and which animal. */
  label?: string;
  onDone?: () => void;
};

const cardCount = 4;
const columnGap = 0.72;
const gatheredGap = 8;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Сброс четвёрки: четыре лица собираются в центре, держатся и улетают. */
export function QuadLayer({ animal, cardWidth, cardHeight, center, label, onDone }: Props) {
  const fx = useFxEnabled();
  const motionScale = useMotionScale();
  const { flipMs, gatherMs, holdMs, flightMs, scale } = animationConfig.quad;
  const total = scaleDuration(flipMs + gatherMs + holdMs + flightMs, motionScale);
  const progress = useSharedValue(0);
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: total, easing: Easing.linear });
    const timer = setTimeout(() => doneRef.current?.(), total + 80);
    return () => clearTimeout(timer);
  }, [progress, total]);

  const moveStart = flipMs / (flipMs + gatherMs + holdMs + flightMs);
  const moveEnd = (flipMs + gatherMs) / (flipMs + gatherMs + holdMs + flightMs);
  const holdEnd = (flipMs + gatherMs + holdMs) / (flipMs + gatherMs + holdMs + flightMs);
  const cards = quartetFaces(animal);
  const bannerStyle = useAnimatedStyle(() => {
    const riseT = clamp01((progress.value - holdEnd) / Math.max(0.001, 1 - holdEnd));
    const growT = clamp01((progress.value - moveEnd) / Math.max(0.001, holdEnd - moveEnd));
    return { opacity: growT * (1 - riseT) };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {fx ? (
        <View style={[styles.burst, { left: center.x - 110, top: center.y - cardHeight }]}>
          <SpriteSheetPlayer source={effects.quad} size={220} duration={Math.max(400, holdMs)} loop={false} />
        </View>
      ) : null}
      {cards.map((card, index) => (
        <QuadCard
          key={card.id}
          index={index}
          progress={progress}
          center={center}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          moveStart={moveStart}
          moveEnd={moveEnd}
          holdEnd={holdEnd}
          scale={scale}
          card={card}
        />
      ))}
      {label ? (
        <Animated.View
          style={[
            styles.banner,
            { left: center.x - 150, top: center.y + cardHeight / 2 + 10, width: 300 },
            bannerStyle,
          ]}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.bannerText}>{label}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

type CardProps = {
  index: number;
  progress: { value: number };
  center: { x: number; y: number };
  cardWidth: number;
  cardHeight: number;
  moveStart: number;
  moveEnd: number;
  holdEnd: number;
  scale: number;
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
  card,
}: CardProps) {
  const offset = index - (cardCount - 1) / 2;
  const startX = offset * cardWidth * columnGap;
  const endX = offset * gatheredGap;

  const style = useAnimatedStyle(() => {
    const moveT = clamp01((progress.value - moveStart) / Math.max(0.001, moveEnd - moveStart));
    const x = startX + (endX - startX) * moveT;
    const riseT = clamp01((progress.value - holdEnd) / Math.max(0.001, 1 - holdEnd));
    const growT = clamp01((progress.value - moveEnd) / Math.max(0.001, holdEnd - moveEnd));
    return {
      transform: [{ translateX: x }, { translateY: -70 * riseT }, { scale: 0.86 + (scale - 0.86) * growT }],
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
          zIndex: cardCount - Math.abs(offset),
        },
        style,
      ]}
    >
      <Card card={card} width={cardWidth} height={cardHeight} />
    </Animated.View>
  );
}

type ShowProps = {
  animal: Animal;
  label: string;
  cardWidth: number;
  cardHeight: number;
  onDone?: () => void;
};

/** Full-screen quartet flight. Measures its own box so the cards sit in the middle. */
export function QuartetShow({ animal, label, cardWidth, cardHeight, onDone }: ShowProps) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.show]}
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((current) =>
          current?.width === width && current.height === height ? current : { width, height },
        );
      }}
    >
      {box ? (
        <QuadLayer
          animal={animal}
          label={label}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          center={{ x: box.width / 2, y: Math.max(cardHeight, box.height * 0.38) }}
          onDone={onDone}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  show: {
    zIndex: 6,
  },
  card: {
    position: 'absolute',
  },
  burst: {
    position: 'absolute',
  },
  banner: {
    position: 'absolute',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.ink,
  },
  bannerText: {
    color: colors.cream,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
});
