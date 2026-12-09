import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useMotionScale } from '@/animations/useReduceMotion';
import { avatarList, effects } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CardEffect } from '@/components/effects/CardEffect';
import { FlipCard } from '@/components/animations/FlipCard';
import { ShakeView } from '@/components/animations/ShakeView';
import { ScreenFade } from '@/components/animations/ScreenFade';
import { TakePileLayer } from '@/components/animations/TakePileLayer';
import type { Card as EngineCard } from '@/engine';
import { haptic, playSound } from '@/services/feedback';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { cardSize, colors } from '@/theme';

type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

type Stage = 'flip' | 'result' | 'taking';

export default function RevealScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const state = useGame((store) => store.state);
  const events = useGame((store) => store.events);
  const acknowledgeReveal = useGame((store) => store.acknowledgeReveal);
  const motionScale = useMotionScale();
  const [stage, setStage] = useState<Stage>('flip');
  const [taken, setTaken] = useState(0);
  const [cardBox, setCardBox] = useState<Box | null>(null);
  const [takerBox, setTakerBox] = useState<Box | null>(null);

  const challenge = state?.lastChallenge ?? null;
  const matched = challenge?.matched ?? false;
  const cardWidth = Math.round(size.width * 1.4);
  const cardHeight = Math.round(size.height * 1.4);
  const takenEvent = events.find((event) => event.type === 'PileTaken');
  const takenCount = takenEvent?.type === 'PileTaken' ? takenEvent.count : 0;
  const burned = takenEvent?.type === 'PileTaken' ? takenEvent.burned : false;
  const takerIndex = state?.players.findIndex((player) => player.id === challenge?.pileTakerId) ?? -1;
  const taker = takerIndex >= 0 ? state?.players[takerIndex] : undefined;
  const takerAvatar = takerIndex >= 0 ? avatarList[takerIndex % avatarList.length] : undefined;

  useEffect(() => {
    if (!challenge) {
      return;
    }
    playSound('flip', useSettings.getState());
    const timer = setTimeout(
      () => setStage('result'),
      scaleDuration(animationConfig.flip.durationMs, motionScale) + 60,
    );
    return () => clearTimeout(timer);
  }, [challenge, motionScale]);

  useEffect(() => {
    if (stage !== 'result' || !challenge) {
      return;
    }
    const settings = useSettings.getState();
    playSound(matched ? 'honest' : 'caught', settings);
    haptic(matched ? 'light' : 'heavy', settings);
    AccessibilityInfo.announceForAccessibility(matched ? t('reveal.honest') : t('reveal.caught'));
  }, [challenge, matched, stage, t]);

  useEffect(() => {
    if (stage !== 'taking') {
      return;
    }
    const cards = burned ? 0 : Math.min(takenCount, 8);
    const total = burned
      ? 600
      : animationConfig.swoosh.flightMs + Math.max(0, cards - 1) * animationConfig.swoosh.staggerMs;
    const stepMs = Math.max(40, Math.round(total / Math.max(1, takenCount)));
    const interval = burned
      ? null
      : setInterval(() => {
          setTaken((value) => (value >= takenCount ? value : value + 1));
        }, stepMs);
    const done = setTimeout(() => {
      acknowledgeReveal();
      router.replace(state?.phase === 'finished' ? '/results' : '/table');
    }, total + 250);
    return () => {
      if (interval !== null) {
        clearInterval(interval);
      }
      clearTimeout(done);
    };
  }, [acknowledgeReveal, burned, stage, state?.phase, takenCount]);

  if (!state || !challenge) {
    return null;
  }

  const first = challenge.revealed[0];
  const card: EngineCard | undefined =
    first === undefined
      ? undefined
      : first.kind === 'animal' && first.animal
        ? { id: first.id, kind: 'animal', animal: first.animal }
        : first.special
          ? { id: first.id, kind: 'special', special: first.special }
          : undefined;

  return (
    <ScreenFade style={styles.screen}>
      {stage === 'flip' ? null : (
        <Text style={styles.title} accessibilityRole="header">
          {matched ? t('reveal.honest') : t('reveal.caught')}
        </Text>
      )}
      <View style={styles.cardArea} onLayout={(event) => setCardBox(event.nativeEvent.layout)}>
        <ShakeView active={stage === 'result' && !matched} style={styles.cardShake}>
          {card ? (
            <FlipCard card={card} width={cardWidth} height={cardHeight} playKey={challenge.challengerId} />
          ) : null}
        </ShakeView>
        {stage === 'flip' ? null : (
          <CardEffect
            source={matched ? effects.honest : effects.caught}
            cardHeight={cardHeight}
            duration={matched ? animationConfig.honest.spriteMs : animationConfig.caught.spriteMs}
            playKey={stage}
          />
        )}
      </View>
      {stage === 'result' && matched && state.rules.honestPileGoesTo === 'discard' ? (
        <Text style={styles.note}>{t('reveal.burned')}</Text>
      ) : null}
      {stage === 'result' ? (
        <PrimaryButton label={t('reveal.continue')} onPress={() => setStage('taking')} />
      ) : null}
      {stage === 'taking' && burned ? <Text style={styles.note}>{t('reveal.burned')}</Text> : null}
      {stage === 'taking' && !burned ? (
        <>
          <Text style={styles.note}>{t('reveal.taken', { name: taker?.name ?? '', count: taken })}</Text>
          <View style={styles.taker} onLayout={(event) => setTakerBox(event.nativeEvent.layout)}>
            {takerAvatar ? <Image source={takerAvatar} style={styles.avatar} contentFit="cover" /> : null}
            <Text style={styles.note}>{taker?.name}</Text>
          </View>
        </>
      ) : null}
      {stage === 'taking' && !burned && cardBox && takerBox ? (
        <TakePileLayer
          from={{ x: cardBox.x + cardBox.width / 2, y: cardBox.y + cardBox.height / 2 }}
          to={{ x: takerBox.x + takerBox.width / 2, y: takerBox.y + takerBox.height / 2 }}
          count={takenCount}
          cardWidth={Math.round(size.width * 0.8)}
          cardHeight={Math.round(size.height * 0.8)}
        />
      ) : null}
    </ScreenFade>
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
  cardArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardShake: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    color: colors.moss,
  },
  taker: {
    alignItems: 'center',
    gap: 6,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.moss,
  },
});
