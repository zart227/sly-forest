import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { overlaySize } from '@/animations/motion';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';

type Props = {
  source: number;
  cardHeight: number;
  duration: number;
  loop?: boolean;
  playKey?: string | number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Эффект поверх карты. Лист ложится так, чтобы рамка внутри ячейки совпала
 * с краями карты, поэтому родитель должен быть позиционирован и не обрезать детей.
 */
export function CardEffect({ source, cardHeight, duration, loop, playKey, style }: Props) {
  return (
    <View style={[styles.wrap, style]} pointerEvents="none">
      <SpriteSheetPlayer
        source={source}
        size={overlaySize(cardHeight)}
        duration={duration}
        loop={loop}
        playKey={playKey}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
