import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { effects } from '@/assets';
import { FlyingCard, type Point } from '@/components/animations/FlyingCard';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';

type Props = {
  from: Point;
  to: Point;
  count: number;
  cardWidth: number;
  cardHeight: number;
};

const maxCards = 8;

/** Забор стопки: карты летят по дуге в сторону забравшего, у цели вспыхивает swoosh. */
export function TakePileLayer({ from, to, count, cardWidth, cardHeight }: Props) {
  const enabled = useFxEnabled();
  const { flightMs, staggerMs } = animationConfig.swoosh;
  const [visible, setVisible] = useState(true);
  const cards = Math.min(count, maxCards);
  const total = Math.max(0, cards - 1) * staggerMs + flightMs;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const timer = setTimeout(() => setVisible(false), total + 120);
    return () => clearTimeout(timer);
  }, [enabled, total]);

  if (!enabled || !visible || count <= 0) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: cards }, (_, index) => (
        <FlyingCard
          key={index}
          from={from}
          to={to}
          width={cardWidth}
          height={cardHeight}
          durationMs={flightMs}
          delayMs={index * staggerMs}
          rotateFromDeg={index % 2 === 0 ? 8 : -8}
          rotateToDeg={0}
          arcPx={60}
        />
      ))}
      <View style={[styles.swoosh, { left: to.x - 70, top: to.y - 70 }]}>
        <SpriteSheetPlayer source={effects.swoosh} size={140} duration={flightMs} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  swoosh: {
    position: 'absolute',
    width: 140,
    height: 140,
  },
});
