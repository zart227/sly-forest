import { Image, type ImageProps } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, hitSize } from '@/theme';

type Props = {
  title: string;
  hint: string;
  source: ImageProps['source'];
  onPress: () => void;
  disabled?: boolean;
};

export function ChoiceCard({ title, hint, source, onPress, disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.card, disabled && styles.disabled]}
    >
      <Image source={source} style={styles.image} contentFit="contain" accessibilityElementsHidden />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: hitSize,
    borderRadius: 22,
    backgroundColor: colors.cream,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
  },
  disabled: {
    opacity: 0.45,
  },
  image: {
    width: 72,
    height: 96,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  hint: {
    color: colors.feltDeep,
    fontSize: 14,
  },
});
