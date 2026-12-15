import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors, hitSize } from '@/theme';

type Props = {
  label: string;
};

export function ConnectOverlay({ label }: Props) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.fill]} accessibilityViewIsModal accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={styles.card}>
        <ActivityIndicator size="large" color={colors.ink} />
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    backgroundColor: 'rgba(20, 53, 40, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 280,
    minHeight: hitSize * 3,
    borderRadius: 28,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  label: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
  },
});
