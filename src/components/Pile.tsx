import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { Card } from '@/components/Card';
import { pileOffset } from '@/components/pileOffsets';
import type { PilePlay } from '@/engine';

type Props = {
  pile: readonly PilePlay[];
  width: number;
  height: number;
};

function PileComponent({ pile, width, height }: Props) {
  const { t } = useTranslation();
  const flat = pile.flatMap((play) => play.cards);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={t('a11y.pile', { count: flat.length })}
      style={[styles.wrap, { width: width + 24, height: height + 24 }]}
    >
      {flat.length === 0 ? (
        <View style={[styles.empty, { width, height }]} />
      ) : (
        flat.map((card) => {
          const offset = pileOffset(
            card.id,
            animationConfig.place.pileShiftPx,
            animationConfig.place.pileTiltDeg,
          );
          return (
            <View
              key={card.id}
              style={[
                styles.card,
                {
                  transform: [
                    { translateX: offset.x },
                    { translateY: offset.y },
                    { rotate: `${offset.rotateDeg}deg` },
                  ],
                },
              ]}
            >
              <Card card={card} faceDown width={width} height={height} />
            </View>
          );
        })
      )}
    </View>
  );
}

export const Pile = memo(PileComponent);

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(246,231,193,0.4)',
  },
  card: {
    position: 'absolute',
  },
});
