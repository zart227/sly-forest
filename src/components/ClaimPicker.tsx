import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cardImages } from '@/assets';
import { ANIMALS, type Animal } from '@/engine';
import { colors } from '@/theme';

type Props = {
  selected: Animal | null;
  disabled?: boolean;
  onSelect: (animal: Animal) => void;
};

const faceWidth = 56;
const faceHeight = 84;

function ClaimPickerComponent({ selected, disabled, onSelect }: Props) {
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      {ANIMALS.map((animal) => {
        const on = selected === animal;
        const name = t(`animals.${animal}`);
        return (
          <Pressable
            key={animal}
            accessibilityRole="button"
            accessibilityLabel={on ? `${name}, ${t('a11y.selected')}` : name}
            accessibilityState={{ selected: on, disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={() => onSelect(animal)}
            style={[styles.face, on && styles.faceOn]}
          >
            <Image
              source={cardImages[animal]}
              style={styles.image}
              contentFit="cover"
              accessibilityIgnoresInvertColors
            />
            {on ? (
              <View
                style={styles.badge}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Text style={styles.badgeText}>✓</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export const ClaimPicker = memo(ClaimPickerComponent);

const styles = StyleSheet.create({
  row: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  face: {
    width: faceWidth,
    height: faceHeight,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.cream,
    backgroundColor: colors.feltDeep,
  },
  faceOn: {
    borderColor: colors.ember,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 14,
  },
});
