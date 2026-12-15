import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, hitSize } from '@/theme';

type Props = {
  title: string;
  backLabel?: string;
  onBack?: () => void;
  right?: ReactNode;
};

export function ScreenHeader({ title, backLabel, onBack, right }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
      {onBack && backLabel ? (
        <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.side}>
          <Text style={styles.mark}>‹</Text>
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: colors.felt,
  },
  side: {
    width: hitSize,
    height: hitSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    color: colors.cream,
    fontSize: 34,
    lineHeight: 36,
    fontWeight: '600',
  },
  title: {
    flex: 1,
    color: colors.cream,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
});
