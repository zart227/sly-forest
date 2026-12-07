import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { effects } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { useGame } from '@/store/gameStore';
import { colors } from '@/theme';

export default function ResultsScreen() {
  const { t } = useTranslation();
  const state = useGame((store) => store.state);
  const setup = useGame((store) => store.setup);
  const startGame = useGame((store) => store.startGame);
  const leave = useGame((store) => store.leave);
  const winner = state?.players.find((player) => player.id === state.winnerId);
  const loser = state?.players.find((player) => player.id === state.loserId);

  if (!state || !setup) {
    return null;
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('results.title')}</Text>
      <SpriteSheetPlayer source={effects.confetti} duration={3000} loop />
      <Text style={styles.line}>{t('results.winner', { name: winner?.name ?? '' })}</Text>
      <Text style={styles.line}>{t('results.loser', { name: loser?.name ?? '' })}</Text>
      <SpriteSheetPlayer source={effects.crown} duration={1200} />
      <PrimaryButton
        label={t('results.again')}
        onPress={() => {
          startGame(setup);
          router.replace('/table');
        }}
      />
      <PrimaryButton
        label={t('results.menu')}
        onPress={() => {
          leave();
          router.replace('/');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 30,
    fontWeight: '800',
  },
  line: {
    color: colors.moss,
    fontSize: 18,
  },
});
