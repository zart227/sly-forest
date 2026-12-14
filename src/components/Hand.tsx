import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
  const [measuredWidth, setMeasuredWidth] = useState(availableWidth);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const layoutWidth = measuredWidth > 0 ? measuredWidth : availableWidth;
  const liftPx = Math.max(animationConfig.hand.liftPx, height);
  const layout = useMemo(
    () =>
      layoutHand({
        cardCount: cards.length,
        cardWidth: width,
        cardHeight: height,
        availableWidth: layoutWidth,
        fanStepDeg: animationConfig.hand.fanStepDeg,
        maxFanDeg: animationConfig.hand.maxFanDeg,
      }),
    [cards.length, height, layoutWidth, width],
  );
  const frameHeight = height + layout.topInset + liftPx;
  const drawOrder = useMemo(() => {
    const order = cards.map((_, index) => index);
    order.sort((left, right) => {
      const leftOn = selected.has(cards[left]?.id ?? '') ? 1 : 0;
      const rightOn = selected.has(cards[right]?.id ?? '') ? 1 : 0;
      return leftOn - rightOn || left - right;
    });
    return order;
  }, [cards, selected]);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.frame, { height: frameHeight }]}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        setMeasuredWidth((current) => (Math.abs(current - next) < 0.5 ? current : next));
      }}
    >
      <View pointerEvents="box-none" style={{ width: layout.contentWidth, height: frameHeight }}>
        {drawOrder.map((index) => {
          const card = cards[index];
          if (!card) {
            return null;
          }
          const isSelected = selected.has(card.id);
          return (
            <View
              key={card.id}
              pointerEvents="box-none"
              style={[
                styles.slot,
                {
                  left: layout.inset + index * layout.step,
                  width,
                  height: height + liftPx,
                  zIndex: isSelected ? cards.length + 10 : index,
                  elevation: isSelected ? 12 : 0,
                },
              ]}
            >
              {/* The whole face takes the tap. A later card is drawn above, so the overlap goes to the card you see. */}
              <Card
                card={card}
                faceDown={faceDown}
                selected={isSelected}
                width={width}
                height={height}
                liftPx={liftPx}
                angle={layout.angles[index] ?? 0}
                disabled={disabled}
                onPress={() => onToggle(card.id)}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

export const Hand = memo(HandComponent);

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  slot: {
    position: 'absolute',
    bottom: 0,
    overflow: 'visible',
  },
});
