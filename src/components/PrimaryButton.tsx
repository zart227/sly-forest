import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';
import { playSound } from '@/services/feedback';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
};

export function PrimaryButton({ label, onPress, disabled, tone = 'default' }: Props) {
  const settings = useSettings();
  const motionScale = useMotionScale();
  const press = useSharedValue(0);
  const duration = scaleDuration(animationConfig.button.durationMs, motionScale);

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - (1 - animationConfig.button.scale) * press.value }],
  }));

  const animate = (value: number) => {
    press.value = withTiming(value, { duration, easing: Easing.out(Easing.quad) });
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPressIn={() => animate(1)}
      onPressOut={() => animate(0)}
      onPress={() => {
        playSound('click', settings);
        onPress();
      }}
      style={[styles.button, tone === 'danger' && styles.danger, disabled && styles.disabled, pressStyle]}
    >
      <Text style={styles.label}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: hitSize,
    minWidth: hitSize,
    borderRadius: 16,
    backgroundColor: colors.ember,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  danger: {
    backgroundColor: colors.danger,
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    color: colors.cream,
    fontWeight: '700',
    fontSize: 16,
    textAlign: 'center',
    flexShrink: 1,
  },
});
