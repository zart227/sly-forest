import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { FlyingCard, type Point } from '@/components/animations/FlyingCard';

type Props = {
  from: Point;
  targets: readonly Point[];
  cardWidth: number;
  cardHeight: number;
  onDone?: () => void;
};

/**
 * Раздача: карты летят из центра стола к игрокам по очереди.
 * Слой абсолютный, координаты считаются от родителя.
 */
export function DealLayer({ from, targets, cardWidth, cardHeight, onDone }: Props) {
  const enabled = useFxEnabled();
  const { flightMs, staggerMs, tiltDeg, perPlayer, arcPx } = animationConfig.deal;
  const [visible, setVisible] = useState(true);

  const total = Math.max(0, (targets.length * perPlayer - 1) * staggerMs) + flightMs;

  useEffect(() => {
    if (!enabled) {
      onDone?.();
      return;
    }
    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, total + 40);
    return () => clearTimeout(timer);
  }, [enabled, onDone, total]);

  if (!enabled || !visible || targets.length === 0) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {targets.flatMap((target, targetIndex) =>
        Array.from({ length: perPlayer }, (_, cardIndex) => {
          const order = targetIndex + cardIndex * targets.length;
          return (
            <FlyingCard
              key={`${targetIndex}-${cardIndex}`}
              from={from}
              to={target}
              width={cardWidth}
              height={cardHeight}
              durationMs={flightMs}
              delayMs={order * staggerMs}
              rotateFromDeg={tiltDeg}
              rotateToDeg={-tiltDeg}
              arcPx={arcPx}
            />
          );
        }),
      )}
    </View>
  );
}
