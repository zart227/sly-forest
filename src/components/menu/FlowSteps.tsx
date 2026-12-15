import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors } from '@/theme';

const steps = ['online.stepCreate', 'online.stepLobby', 'online.stepTable'] as const;

type Props = {
  index: number;
};

export function FlowSteps({ index }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {steps.map((key, step) => {
        const current = step === index;
        const done = step < index;
        return (
          <View key={key} style={styles.step} accessibilityRole="tab" accessibilityState={{ selected: current }}>
            <View style={styles.track}>
              <View style={[styles.dot, (current || done) && styles.dotOn]} />
              {step < steps.length - 1 ? <View style={[styles.line, done && styles.lineOn]} /> : null}
            </View>
            <Text style={[styles.label, current && styles.labelOn]} numberOfLines={2}>
              {t(key)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  track: {
    height: 16,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.moss,
    zIndex: 1,
  },
  dotOn: {
    backgroundColor: colors.ember,
  },
  line: {
    position: 'absolute',
    left: '50%',
    right: '-50%',
    height: 3,
    backgroundColor: colors.moss,
  },
  lineOn: {
    backgroundColor: colors.ember,
  },
  label: {
    color: colors.moss,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  labelOn: {
    color: colors.cream,
    fontWeight: '800',
  },
});
