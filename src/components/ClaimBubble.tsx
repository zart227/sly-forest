import { memo, useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import type { Animal } from '@/engine';
import { colors } from '@/theme';

type Props = {
  animal: Animal | null;
  count: number;
};

function ClaimBubbleComponent({ animal, count }: Props) {
  const { t } = useTranslation();
  const pop = useSharedValue(0);

  useEffect(() => {
    if (!animal || count <= 0) {
      return;
    }
    pop.value = 0;
    pop.value = withSpring(1, animationConfig.claim.spring);
  }, [animal, count, pop]);

  const popStyle = useAnimatedStyle(() => ({
    opacity: pop.value,
    transform: [{ scale: 0.8 + pop.value * 0.2 }],
  }));

  if (!animal || count <= 0) {
    return null;
  }

  return (
    <Animated.View
      style={[styles.bubble, popStyle]}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text} maxFontSizeMultiplier={1.8}>
        {t('table.said', { count, animal: t(`animals.${animal}`) })}
      </Text>
    </Animated.View>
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
