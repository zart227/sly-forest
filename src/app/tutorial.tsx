import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardBack, cardImages, specialImages } from '@/assets';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

const pictures = [
  cardBack,
  cardImages.fox,
  cardImages.owl,
  cardImages.bear,
  specialImages.chameleon,
  specialImages.dormouse,
  specialImages.raven,
] as const;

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
  const picture = pictures[index] ?? cardBack;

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
          <Image source={picture} style={styles.picture} contentFit="contain" />
          <Text style={styles.copy}>{step}</Text>
        </View>
      </View>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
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
  picture: {
    width: 140,
    height: 180,
  },
  copy: {
    color: colors.ink,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
});
