import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import type { Card as EngineCard } from '@/engine';
import { animationConfig } from '@/animations/animationConfig';

type Props = {
  cards: readonly EngineCard[];
  selectedIds: readonly string[];
  width: number;
  height: number;
  onToggle: (id: string) => void;
  disabled?: boolean;
  faceDown?: boolean;
};

function HandComponent({ cards, selectedIds, width, height, onToggle, disabled, faceDown }: Props) {
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const step = Math.min(width * 0.55, 36);
  const total = Math.max(0, (cards.length - 1) * step + width);

  return (
    <View style={[styles.row, { width: total, height: height + 16 }]}>
      {cards.map((card, index) => {
        const angle = (index - (cards.length - 1) / 2) * animationConfig.hand.fanStepDeg;
        return (
          <View
            key={card.id}
            style={[
              styles.slot,
              {
                left: index * step,
                transform: [{ rotate: `${angle}deg` }],
                zIndex: index,
              },
            ]}
          >
            <Card
              card={card}
              faceDown={faceDown}
              selected={selected.has(card.id)}
              width={width}
              height={height}
              disabled={disabled}
              onPress={() => onToggle(card.id)}
            />
          </View>
        );
      })}
    </View>
  );
}

export const Hand = memo(HandComponent);

const styles = StyleSheet.create({
  row: {
    alignSelf: 'center',
  },
  slot: {
    position: 'absolute',
    bottom: 0,
  },
});
