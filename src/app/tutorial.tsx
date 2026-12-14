import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

export default function TutorialScreen() {
  const { t } = useTranslation();
  const steps = t('tutorial.steps', { returnObjects: true }) as string[];
  const [index, setIndex] = useState(0);
  const last = index >= steps.length - 1;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('tutorial.title')}</Text>
      <Text style={styles.body}>{steps[index]}</Text>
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
      <PrimaryButton label={t('common.back')} onPress={() => goBack('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  body: {
    color: colors.moss,
    fontSize: 18,
    lineHeight: 26,
  },
});
