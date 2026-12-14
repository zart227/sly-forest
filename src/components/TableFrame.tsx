import { Image } from 'expo-image';
import { forwardRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tableBackground } from '@/assets';
import { colors } from '@/theme';

type Props = {
  top: ReactNode;
  center: ReactNode;
  dock: ReactNode;
  children?: ReactNode;
};

export const TableFrame = forwardRef<ComponentRef<typeof View>, Props>(function TableFrame(
  { top, center, dock, children },
  ref,
) {
  const insets = useSafeAreaInsets();

  return (
    <View ref={ref} collapsable={false} style={styles.screen}>
      <Image
        source={tableBackground}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        pointerEvents="none"
      />
      <View
        style={[styles.column, { paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom, 8) }]}
      >
        <View style={styles.top}>{top}</View>
        <View style={styles.center}>{center}</View>
        <View style={styles.dock}>{dock}</View>
      </View>
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  column: {
    flex: 1,
  },
  top: {
    width: '100%',
    alignItems: 'center',
    zIndex: 2,
  },
  center: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    zIndex: 1,
  },
  dock: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    zIndex: 3,
    flexShrink: 0,
    overflow: 'visible',
  },
});
