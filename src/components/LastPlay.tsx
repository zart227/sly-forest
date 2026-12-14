import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { Card } from '@/components/Card';

type Props = {
  ids: readonly string[];
  selectedId: string | null;
  cardWidth: number;
  availableWidth: number;
  disabled?: boolean;
  onSelect: (id: string) => void;
};

function LastPlayComponent({ ids, selectedId, cardWidth, availableWidth, disabled, onSelect }: Props) {
  const { t } = useTranslation();
  const gap = 8;
  const count = ids.length;
  const room = Math.max(0, availableWidth - gap * Math.max(0, count - 1));
  const fitted = count <= 1 ? cardWidth : Math.floor(room / Math.max(count, 1));
  const width = Math.min(cardWidth, Math.max(32, fitted));
  const height = Math.round((width * 3) / 2);
  const lift = animationConfig.hand.liftPx;

  return (
    <View style={[styles.row, { gap, paddingTop: lift + 8 }]}>
      {ids.map((id, index) => {
        const selected = id === selectedId;
        return (
          <View
            key={id}
            pointerEvents="box-none"
            style={{ width, zIndex: selected ? count + 2 : index, elevation: selected ? 8 : 0 }}
          >
            <Card
              faceDown
              selected={selected}
              width={width}
              height={height}
              liftPx={lift}
              hitWidth={width}
              disabled={disabled}
              accessibilityLabel={t('a11y.revealChoice', { index: index + 1 })}
              onPress={disabled ? undefined : () => onSelect(id)}
            />
          </View>
        );
      })}
    </View>
  );
}

export const LastPlay = memo(LastPlayComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    maxWidth: '100%',
  },
});
