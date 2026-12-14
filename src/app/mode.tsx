import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

export default function ModeScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('mode.title')}</Text>
      <PrimaryButton
        label={t('mode.bots')}
        onPress={() => router.push({ pathname: '/setup', params: { mode: 'bots' } })}
      />
      <PrimaryButton
        label={t('mode.pass')}
        onPress={() => router.push({ pathname: '/setup', params: { mode: 'pass' } })}
      />
      <PrimaryButton label={t('mode.online')} onPress={() => router.push('/online')} />
      <PrimaryButton label={t('common.back')} onPress={() => goBack('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 12,
  },
});
