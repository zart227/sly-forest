import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { avatars, cardBack, cardImages } from '@/assets';
import { ChoiceCard } from '@/components/menu/ChoiceCard';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

export default function ModeScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('mode.title')} backLabel={t('common.back')} onBack={() => goBack('/')} />
      <View style={styles.list}>
        <ChoiceCard
          title={t('mode.bots')}
          hint={t('mode.botsHint')}
          source={cardImages.fox}
          onPress={() => router.push({ pathname: '/setup', params: { mode: 'bots' } })}
        />
        <ChoiceCard
          title={t('mode.pass')}
          hint={t('mode.passHint')}
          source={cardBack}
          onPress={() => router.push({ pathname: '/setup', params: { mode: 'pass' } })}
        />
        <ChoiceCard
          title={t('mode.friends')}
          hint={t('mode.friendsHint')}
          source={avatars.raccoon}
          onPress={() => router.push('/online')}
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
  list: {
    flex: 1,
    padding: 20,
    gap: 14,
    justifyContent: 'center',
  },
});
