import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { avatarList, effects } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { BounceView } from '@/components/animations/BounceView';
import { ScreenFade } from '@/components/animations/ScreenFade';
import { useGame } from '@/store/gameStore';
import { colors } from '@/theme';

export default function ResultsScreen() {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const state = useGame((store) => store.state);
  const setup = useGame((store) => store.setup);
  const startGame = useGame((store) => store.startGame);
  const leave = useGame((store) => store.leave);
  const [confetti, setConfetti] = useState(true);
  const fx = useFxEnabled();

  useEffect(() => {
    const timer = setTimeout(() => setConfetti(false), animationConfig.win.confettiMs);
    return () => clearTimeout(timer);
  }, []);

  const winnerIndex = state?.players.findIndex((player) => player.id === state.winnerId) ?? -1;
  const loserIndex = state?.players.findIndex((player) => player.id === state.loserId) ?? -1;
  const winner = winnerIndex >= 0 ? state?.players[winnerIndex] : undefined;
  const loser = loserIndex >= 0 ? state?.players[loserIndex] : undefined;
  const winnerAvatar = winnerIndex >= 0 ? avatarList[winnerIndex % avatarList.length] : undefined;
  const loserAvatar = loserIndex >= 0 ? avatarList[loserIndex % avatarList.length] : undefined;
  const confettiSize = Math.max(width, height);

  if (!state || !setup) {
    return null;
  }

  return (
    <ScreenFade style={styles.screen}>
      {confetti && fx ? (
        <View style={styles.confetti} pointerEvents="none">
          <SpriteSheetPlayer
            source={effects.confetti}
            size={confettiSize}
            duration={animationConfig.confetti.durationMs}
            loop
          />
        </View>
      ) : null}
      <Text style={styles.title} accessibilityRole="header">
        {t('results.title')}
      </Text>
      <View style={styles.players}>
        <View style={styles.player}>
          <View style={styles.crown} pointerEvents="none">
            <SpriteSheetPlayer source={effects.crown} size={200} duration={animationConfig.win.crownMs} />
          </View>
          <BounceView active>
            {winnerAvatar ? (
              <Image
                source={winnerAvatar}
                style={[styles.avatar, styles.winnerAvatar]}
                contentFit="cover"
                accessibilityRole="image"
                accessibilityLabel={t('a11y.winner', { name: winner?.name ?? '' })}
              />
            ) : null}
          </BounceView>
          <Text style={styles.line}>{t('results.winner', { name: winner?.name ?? '' })}</Text>
        </View>
        <View style={styles.player}>
          <View style={styles.cloud} pointerEvents="none">
            <SpriteSheetPlayer
              source={effects.cloud}
              size={150}
              duration={animationConfig.lose.durationMs}
              loop
            />
          </View>
          {loserAvatar ? (
            <Image
              source={loserAvatar}
              style={styles.avatar}
              contentFit="cover"
              accessibilityRole="image"
              accessibilityLabel={t('a11y.loser', { name: loser?.name ?? '' })}
            />
          ) : null}
          <Text style={styles.line}>{t('results.loser', { name: loser?.name ?? '' })}</Text>
        </View>
      </View>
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
    </ScreenFade>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.feltDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  confetti: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  title: {
    color: colors.cream,
    fontSize: 30,
    fontWeight: '800',
  },
  players: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  player: {
    alignItems: 'center',
    gap: 8,
    minWidth: 120,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.moss,
  },
  winnerAvatar: {
    borderWidth: 3,
    borderColor: colors.ember,
  },
  crown: {
    position: 'absolute',
    top: -58,
    zIndex: 2,
  },
  cloud: {
    position: 'absolute',
    top: -44,
    zIndex: 2,
  },
  line: {
    color: colors.moss,
    fontSize: 16,
    textAlign: 'center',
  },
});
