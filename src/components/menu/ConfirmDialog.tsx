import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, hitSize } from '@/theme';

type Props = {
  title: string;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({ title, message, cancelLabel, confirmLabel, busy, onCancel, onConfirm }: Props) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.fill]} accessibilityViewIsModal>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cancelLabel}
            disabled={busy}
            onPress={onCancel}
            style={styles.cancel}
          >
            <Text style={styles.cancelText}>{cancelLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
            accessibilityState={{ busy: Boolean(busy), disabled: Boolean(busy) }}
            disabled={busy}
            onPress={onConfirm}
            style={styles.confirm}
          >
            {busy ? <ActivityIndicator color={colors.cream} /> : null}
            <Text style={styles.confirmText}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    zIndex: 20,
    backgroundColor: 'rgba(20, 53, 40, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 28,
    backgroundColor: colors.cream,
    gap: 16,
    padding: 20,
  },
  title: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    color: colors.ink,
    fontSize: 16,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  cancel: {
    flex: 1,
    minHeight: hitSize,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ok,
  },
  cancelText: {
    color: colors.ink,
    fontWeight: '800',
  },
  confirm: {
    flex: 1,
    minHeight: hitSize,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.danger,
  },
  confirmText: {
    color: colors.cream,
    fontWeight: '800',
  },
});
