import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { ERROR_TOAST_DISMISS_PX, ERROR_TOAST_MS, shouldDismissToast } from '@/components/toastDismiss';
import { colors } from '@/theme';

type Props = {
  message: string;
  onDismiss: () => void;
};

export function ErrorToast({ message, onDismiss }: Props) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  useEffect(() => {
    const timer = setTimeout(onDismiss, ERROR_TOAST_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const pan = Gesture.Pan()
    .onUpdate((event) => {
      x.value = event.translationX;
      y.value = event.translationY;
    })
    .onEnd((event) => {
      if (!shouldDismissToast(event.translationX, event.translationY, event.velocityX, event.velocityY)) {
        x.value = withTiming(0);
        y.value = withTiming(0);
        return;
      }
      const dx = event.translationX || event.velocityX || 0;
      const dy = event.translationY || event.velocityY || -ERROR_TOAST_DISMISS_PX;
      const distance = Math.sqrt(dx * dx + dy * dy) || 1;
      const scale = 280 / distance;
      x.value = withTiming(dx * scale, { duration: 180 });
      y.value = withTiming(dy * scale, { duration: 180 }, (finished) => {
        if (finished) {
          runOnJS(onDismiss)();
        }
      });
    });

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.toast, motion]}
      >
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    zIndex: 5,
    borderRadius: 16,
    backgroundColor: colors.danger,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  text: {
    color: colors.cream,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
});
