import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TutorialMotion } from '@/components/menu/TutorialMotion';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { colors, hitSize } from '@/theme';

function readSteps(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

export default function TutorialScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const steps = readSteps(t('tutorial.steps', { returnObjects: true }));
  const [index, setIndex] = useState(0);
  const step = steps[index] ?? '';
  const last = steps.length === 0 || index >= steps.length - 1;

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('tutorial.title')} backLabel={t('common.back')} onBack={() => goBack('/')} />
      <View style={styles.body}>
        <View style={styles.dots} accessibilityLabel={`${index + 1}/${Math.max(steps.length, 1)}`}>
          {steps.map((item, dot) => (
            <View key={item} style={[styles.dot, dot === index && styles.dotOn]} />
          ))}
        </View>
        <View style={styles.card}>
          <TutorialMotion index={index} />
          <Text style={styles.copy}>{step}</Text>
        </View>
      </View>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          accessibilityState={{ disabled: index === 0 }}
          disabled={index === 0}
          onPress={() => setIndex((value) => Math.max(0, value - 1))}
          style={[styles.previous, index === 0 && styles.previousOff]}
        >
          <Text style={styles.previousText}>{t('common.back')}</Text>
        </Pressable>
        <View style={styles.next}>
          <PrimaryButton
            label={last ? t('tutorial.done') : t('tutorial.next')}
            onPress={() => {
              if (last) {
                router.replace('/mode');
                return;
              }
              setIndex((value) => value + 1);
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
  },
  body: {
    flex: 1,
    padding: 20,
    gap: 16,
    justifyContent: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.moss,
  },
  dotOn: {
    backgroundColor: colors.ember,
    width: 22,
  },
  card: {
    borderRadius: 28,
    backgroundColor: colors.cream,
    alignItems: 'center',
    gap: 16,
    padding: 20,
  },
  copy: {
    color: colors.ink,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  previous: {
    flex: 1,
    minHeight: hitSize,
    borderRadius: 16,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previousOff: {
    opacity: 0.4,
  },
  previousText: {
    color: colors.ink,
    fontWeight: '800',
  },
  next: {
    flex: 1,
  },
});
