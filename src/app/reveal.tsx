import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { effects } from '@/assets';
import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { haptic, playSound } from '@/services/feedback';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { cardSize, colors } from '@/theme';
import { useEffect } from 'react';

export default function RevealScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const state = useGame((store) => store.state);
  const acknowledgeReveal = useGame((store) => store.acknowledgeReveal);
  const settings = useSettings();
  const challenge = state?.lastChallenge;

  useEffect(() => {
    if (!challenge) {
      return;
    }
    playSound(challenge.matched ? 'honest' : 'caught', settings);
    haptic(challenge.matched ? 'light' : 'heavy', settings);
  }, [challenge, settings]);

  if (!state || !challenge) {
    return null;
  }

  const first = challenge.revealed[0];
  const card =
    first === undefined
      ? undefined
      : first.kind === 'animal' && first.animal
        ? { id: first.id, kind: 'animal' as const, animal: first.animal }
        : first.special
          ? { id: first.id, kind: 'special' as const, special: first.special }
          : undefined;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{challenge.matched ? t('reveal.honest') : t('reveal.caught')}</Text>
      <SpriteSheetPlayer
        source={challenge.matched ? effects.honest : effects.caught}
        duration={challenge.matched ? 400 : 500}
      />
      {card ? <Card card={card} width={size.width * 1.4} height={size.height * 1.4} /> : null}
      {challenge.matched && state.rules.honestPileGoesTo === 'discard' ? (
        <Text style={styles.note}>{t('reveal.burned')}</Text>
      ) : null}
      <PrimaryButton
        label={t('reveal.continue')}
        onPress={() => {
          acknowledgeReveal();
          router.replace(state.phase === 'finished' ? '/results' : '/table');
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
    gap: 16,
    padding: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 32,
    fontWeight: '800',
  },
  note: {
    color: colors.moss,
  },
});
