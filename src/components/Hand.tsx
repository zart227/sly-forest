import { memo, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { animationConfig } from '@/animations/animationConfig';
import { Card } from '@/components/Card';
import { layoutHand } from '@/components/handLayout';
import type { Card as EngineCard } from '@/engine';

type Props = {
  cards: readonly EngineCard[];
  selectedIds: readonly string[];
  width: number;
  height: number;
  availableWidth: number;
  onToggle: (id: string) => void;
  disabled?: boolean;
  faceDown?: boolean;
};

function HandComponent({
  cards,
  selectedIds,
  width,
  height,
  availableWidth,
  onToggle,
  disabled,
  faceDown,
}: Props) {
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const layout = useMemo(
    () =>
      layoutHand({
        cardCount: cards.length,
        cardWidth: width,
        availableWidth,
        fanStepDeg: animationConfig.hand.fanStepDeg,
        maxFanDeg: animationConfig.hand.maxFanDeg,
      }),
    [availableWidth, cards.length, width],
  );
  const frameHeight = height + 36;

  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      scrollEnabled={layout.scroll}
      showsHorizontalScrollIndicator={layout.scroll}
      style={{ width: availableWidth, height: frameHeight }}
      contentContainerStyle={[
        styles.content,
        {
          width: Math.max(layout.contentWidth, availableWidth),
          height: frameHeight,
          justifyContent: layout.scroll ? 'flex-start' : 'center',
        },
      ]}
    >
      <View style={{ width: layout.contentWidth, height: height + 16 }}>
        {cards.map((card, index) => (
          <View
            key={card.id}
            style={[
              styles.slot,
              {
                left: index * layout.step,
                transform: [{ rotate: `${layout.angles[index] ?? 0}deg` }],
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
        ))}
      </View>
    </ScrollView>
  );
}

export const Hand = memo(HandComponent);

const styles = StyleSheet.create({
  content: {
    alignItems: 'flex-end',
  },
  slot: {
    position: 'absolute',
    bottom: 0,
  },
});
