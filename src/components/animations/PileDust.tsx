import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { effects } from '@/assets';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';

type Props = {
  x: number;
  y: number;
  size?: number;
  durationMs?: number;
};

/** Облачко пыли в точке приземления карты. */
export function PileDust({ x, y, size = 96, durationMs = 400 }: Props) {
  const enabled = useFxEnabled();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), durationMs + 40);
    return () => clearTimeout(timer);
  }, [durationMs]);

  if (!enabled || !visible) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { left: x - size / 2, top: y - size / 2, width: size, height: size }]}
    >
      <SpriteSheetPlayer source={effects.dust} size={size} duration={durationMs} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
  },
});
