import { Pressable, StyleSheet, Text } from 'react-native';

import { playSound } from '@/services/feedback';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
};

export function PrimaryButton({ label, onPress, disabled, tone = 'default' }: Props) {
  const settings = useSettings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        playSound('click', settings);
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        tone === 'danger' && styles.danger,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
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
  pressed: {
    transform: [{ scale: 0.96 }],
  },
  label: {
    color: colors.cream,
    fontWeight: '700',
    fontSize: 16,
  },
});
