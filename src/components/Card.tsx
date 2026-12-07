import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cardBack, cardFace } from '@/assets';
import type { Card as EngineCard } from '@/engine';
import { colors, hitSize } from '@/theme';

type Props = {
  card?: EngineCard;
  faceDown?: boolean;
  selected?: boolean;
  width: number;
  height: number;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

function CardComponent({
  card,
  faceDown = false,
  selected = false,
  width,
  height,
  onPress,
  disabled,
  accessibilityLabel,
}: Props) {
  const { t } = useTranslation();
  const source = faceDown || !card ? cardBack : cardFace(card);
  const label =
    accessibilityLabel ??
    (faceDown || !card
      ? t('a11y.back')
      : t('a11y.card', {
          name:
            card.kind === 'animal'
              ? t(`animals.${card.animal}`)
              : t(`specials.${card.special}`),
        }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={selected ? `${label}, ${t('a11y.selected')}` : label}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.hit,
        { width: Math.max(width, hitSize), height: Math.max(height, hitSize) },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.card, { width, height }, selected && styles.selected]}>
        <Image source={source} style={styles.image} contentFit="cover" />
      </View>
    </Pressable>
  );
}

export const Card = memo(CardComponent);

const styles = StyleSheet.create({
  hit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.cream,
    backgroundColor: colors.feltDeep,
  },
  selected: {
    borderColor: colors.ember,
    transform: [{ translateY: -8 }],
  },
  image: {
    width: '100%',
    height: '100%',
  },
  pressed: {
    opacity: 0.9,
  },
});
