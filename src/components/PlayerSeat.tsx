import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useFxEnabled, useMotionScale } from '@/animations/useReduceMotion';
import { avatarList } from '@/assets';
import { colors, hitSize } from '@/theme';

type Props = {
  name: string;
  cardCount: number;
  index: number;
  active?: boolean;
};

function PlayerSeatComponent({ name, cardCount, index, active }: Props) {
  const { t } = useTranslation();
  const avatar = avatarList[index % avatarList.length];
  const motionScale = useMotionScale();
  const fx = useFxEnabled();
  const pulse = useSharedValue(0);
  const { pulseMs, scale } = animationConfig.turn;

  useEffect(() => {
    pulse.value = 0;
    if (!active || !fx) {
      return;
    }
    const half = scaleDuration(pulseMs / 2, motionScale);
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: half, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: half, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [active, fx, motionScale, pulse, pulseMs]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: active ? (fx ? 0.45 + 0.55 * pulse.value : 1) : 0,
    transform: [{ scale: 1 + (scale - 1) * pulse.value }],
  }));

  const baseLabel = t('a11y.avatar', { name, count: cardCount });
  const label = active ? `${baseLabel}, ${t('a11y.currentPlayer')}` : baseLabel;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active) }}
      style={styles.wrap}
    >
      <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]} />
      {active ? <View style={styles.dot} pointerEvents="none" /> : null}
      <Image source={avatar} style={styles.avatar} contentFit="cover" />
      <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.8}>
        {name}
      </Text>
      <Text style={styles.count} maxFontSizeMultiplier={1.8}>
        {t('table.cards', { count: cardCount })}
      </Text>
    </View>
  );
}

export const PlayerSeat = memo(PlayerSeatComponent);

const styles = StyleSheet.create({
  wrap: {
    minWidth: hitSize,
    minHeight: hitSize,
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 16,
  },
  ring: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.ember,
  },
  dot: {
    position: 'absolute',
    top: 6,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ember,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.moss,
  },
  name: {
    color: colors.cream,
    fontSize: 12,
    maxWidth: 84,
  },
  count: {
    color: colors.moss,
    fontSize: 12,
  },
});
