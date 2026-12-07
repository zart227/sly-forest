import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCallback, useState } from 'react';

import { PrimaryButton } from '@/components/PrimaryButton';
import { readValue, storageKeys } from '@/services/storage';
import { useGame } from '@/store/gameStore';
import { useStats } from '@/store/statsStore';
import { colors } from '@/theme';

export default function MenuScreen() {
  const { t } = useTranslation();
  const resume = useGame((state) => state.resume);
  const stats = useStats();
  const [hasSave, setHasSave] = useState(() => Boolean(readValue(storageKeys.match)));

  useFocusEffect(
    useCallback(() => {
      setHasSave(Boolean(readValue(storageKeys.match)));
    }, []),
  );

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('menu.title')}</Text>
      <Text style={styles.stats}>
        {stats.games}/{stats.wins}
      </Text>
      <View style={styles.actions}>
        {hasSave ? (
          <PrimaryButton
            label={t('menu.continue')}
            onPress={() => {
              if (resume()) {
                router.push('/table');
              }
            }}
          />
        ) : null}
        <PrimaryButton label={t('menu.play')} onPress={() => router.push('/mode')} />
        <PrimaryButton label={t('menu.tutorial')} onPress={() => router.push('/tutorial')} />
        <PrimaryButton label={t('menu.rules')} onPress={() => router.push('/rules')} />
        <PrimaryButton label={t('menu.settings')} onPress={() => router.push('/settings')} />
        <PrimaryButton label={t('menu.demo')} onPress={() => router.push('/demo')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 36,
    fontWeight: '800',
  },
  stats: {
    color: colors.moss,
  },
  actions: {
    width: '100%',
    maxWidth: 320,
    gap: 12,
  },
});
