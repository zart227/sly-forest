import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { FlyingCard, type Point } from '@/components/animations/FlyingCard';

type Props = {
  from: Point;
  to: Point;
  count: number;
  cardWidth: number;
  cardHeight: number;
};

/** Выкладывание: карты летят из руки в стопку и уменьшаются. */
export function PlaceLayer({ from, to, count, cardWidth, cardHeight }: Props) {
  const enabled = useFxEnabled();
  const { flightMs, staggerMs, scale, arcPx } = animationConfig.place;
  const [visible, setVisible] = useState(true);
  const total = Math.max(0, count - 1) * staggerMs + flightMs;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const timer = setTimeout(() => setVisible(false), total + 40);
    return () => clearTimeout(timer);
  }, [enabled, total]);

  if (!enabled || !visible || count <= 0) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: count }, (_, index) => (
        <FlyingCard
          key={index}
          from={from}
          to={to}
          width={cardWidth}
          height={cardHeight}
          durationMs={flightMs}
          delayMs={index * staggerMs}
          rotateFromDeg={2}
          rotateToDeg={-4}
          endScale={scale}
          arcPx={arcPx}
        />
      ))}
    </View>
  );
}
