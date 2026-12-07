import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Animal } from '@/engine';
import { colors } from '@/theme';

type Props = {
  animal: Animal | null;
  count: number;
};

function ClaimBubbleComponent({ animal, count }: Props) {
  const { t } = useTranslation();
  if (!animal || count <= 0) {
    return null;
  }
  return (
    <View style={styles.bubble}>
      <Text style={styles.text}>{t('table.said', { count, animal: t(`animals.${animal}`) })}</Text>
    </View>
  );
}

export const ClaimBubble = memo(ClaimBubbleComponent);

const styles = StyleSheet.create({
  bubble: {
    backgroundColor: colors.cream,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: {
    color: colors.ink,
    fontWeight: '700',
  },
});
