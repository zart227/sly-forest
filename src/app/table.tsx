import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { tableBackground } from '@/assets';
import { Card } from '@/components/Card';
import { ClaimBubble } from '@/components/ClaimBubble';
import { Hand } from '@/components/Hand';
import { Pile } from '@/components/Pile';
import { PlayerSeat } from '@/components/PlayerSeat';
import { PrimaryButton } from '@/components/PrimaryButton';
import { DealLayer } from '@/components/animations/DealLayer';
import type { Point } from '@/components/animations/FlyingCard';
import { PileDust } from '@/components/animations/PileDust';
import { PlaceLayer } from '@/components/animations/PlaceLayer';
import { QuadLayer } from '@/components/animations/QuadLayer';
import { ScreenFade } from '@/components/animations/ScreenFade';
import { humanChallenge } from '@/features/table/challengeChoice';
import { acceptControlDisabled, addControlDisabled } from '@/features/table/tableControls';
import { ANIMALS, type Animal, type GameEvent } from '@/engine';
import { playSound } from '@/services/feedback';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { cardSize, colors, hitSize } from '@/theme';

type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export default function TableScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const setup = useGame((state) => state.setup);
  const state = useGame((state) => state.state);
  const events = useGame((store) => store.events);
  const inputLocked = useGame((state) => state.inputLocked);
  const covered = useGame((state) => state.covered);
  const revealPending = useGame((state) => state.revealPending);
  const dealPending = useGame((state) => state.dealPending);
  const errorCode = useGame((state) => state.errorCode);
  const dispatch = useGame((state) => state.dispatch);
  const uncover = useGame((state) => state.uncover);
  const finishDeal = useGame((state) => state.finishDeal);
  const leave = useGame((state) => state.leave);
  const [selected, setSelected] = useState<string[]>([]);
  const [claim, setClaim] = useState<Animal>('fox');
  const [revealPick, setRevealPick] = useState<{ key: string; cardId: string } | null>(null);
  const [seatsBox, setSeatsBox] = useState<Box | null>(null);
  const [handBox, setHandBox] = useState<Box | null>(null);
  const [pileBox, setPileBox] = useState<Box | null>(null);
  const [placeSeq, setPlaceSeq] = useState<number | null>(null);

  const current = state?.players[state.currentPlayerIndex];
  const selfId = setup?.mode === 'pass' ? current?.id : 'p0';
  const self = state?.players.find((player) => player.id === selfId);
  const opponents = useMemo(
    () => state?.players.filter((player) => player.id !== selfId) ?? [],
    [selfId, state],
  );
  const pileCount = state?.pile.reduce((sum, play) => sum + play.cards.length, 0) ?? 0;
  const lastCount = state?.pile[state.pile.length - 1]?.cards.length ?? 0;
  const lastPlayCards = state?.pile[state.pile.length - 1]?.cards ?? [];
  const lastPlayKey = lastPlayCards.map((card) => card.id).join(',');
  const quadDiscard = events.find(
    (event): event is Extract<GameEvent, { type: 'QuadDiscarded' }> => event.type === 'QuadDiscarded',
  );
  const revealCardId = revealPick?.key === lastPlayKey ? revealPick.cardId : null;
  const fxEnabled = useFxEnabled();
  const tensionTotal =
    animationConfig.tension.shakeMs + animationConfig.tension.zoomMs + animationConfig.tension.holdMs;
  const tension = useSharedValue(0);
  const turnPlayed = useRef(false);
  const currentId = current?.id ?? null;
  const pileStyle = useAnimatedStyle(() => {
    const elapsed = tension.value * tensionTotal;
    const shakeProgress = Math.min(1, elapsed / animationConfig.tension.shakeMs);
    const shakeX =
      elapsed < animationConfig.tension.shakeMs
        ? Math.sin(shakeProgress * Math.PI * 6) * animationConfig.tension.shakePx * (1 - shakeProgress)
        : 0;
    const zoom =
      1 + (animationConfig.tension.zoom - 1) * Math.min(1, elapsed / animationConfig.tension.zoomMs);
    return { transform: [{ translateX: shakeX }, { scale: zoom }] };
  });

  useEffect(() => {
    tension.value = 0;
    if (revealPending && fxEnabled) {
      tension.value = withTiming(1, {
        duration: tensionTotal,
        easing: Easing.linear,
      });
    }
  }, [fxEnabled, revealPending, tension, tensionTotal]);

  useEffect(() => {
    if (!currentId) {
      return;
    }
    if (!turnPlayed.current) {
      turnPlayed.current = true;
      return;
    }
    playSound('turn', useSettings.getState());
  }, [currentId]);

  const dealTargets = useMemo<readonly Point[]>(() => {
    if (!seatsBox || !handBox || opponents.length === 0) {
      return [];
    }
    const seats = opponents.map((_, index) => ({
      x: seatsBox.x + (seatsBox.width * (index + 0.5)) / opponents.length,
      y: seatsBox.y + seatsBox.height / 2,
    }));
    return [
      ...seats,
      {
        x: handBox.x + handBox.width / 2,
        y: handBox.y + Math.min(handBox.height, 80) / 2,
      },
    ];
  }, [handBox, opponents, seatsBox]);

  useEffect(() => {
    if (!state) {
      router.replace('/');
      return;
    }
    if (revealPending) {
      return;
    }
    if (state.phase === 'finished') {
      router.replace('/results');
    }
  }, [revealPending, state]);

  useEffect(() => {
    if (!revealPending) {
      return;
    }
    const timer = setTimeout(() => router.push('/reveal'), fxEnabled ? tensionTotal : 0);
    return () => clearTimeout(timer);
  }, [fxEnabled, revealPending, tensionTotal]);

  useEffect(() => {
    let last = useGame.getState().playSeq;
    return useGame.subscribe((next) => {
      if (next.playSeq !== last) {
        last = next.playSeq;
        setPlaceSeq(last);
      }
    });
  }, []);

  const canAct = Boolean(state && self && current?.id === self.id && !inputLocked && !covered);
  const min = state?.rules.minCardsPerMove ?? 1;
  const max = state?.rules.maxCardsPerMove ?? 5;
  const countOk = selected.length >= min && selected.length <= max;

  const claimChoices = useMemo(() => ANIMALS, []);
  const challengeAction =
    state && self
      ? humanChallenge({
          playerId: self.id,
          revealMode: state.rules.revealMode,
          lastPlayCardIds: lastPlayCards.map((card) => card.id),
          selectedId: revealCardId,
        })
      : null;
  const choosingReveal = Boolean(
    canAct && state?.rules.revealMode === 'one' && state.claim !== null && lastPlayCards.length > 0,
  );
  const revealCardWidth = Math.min(size.width, 56);
  const revealCardHeight = Math.round((revealCardWidth * 3) / 2);

  if (!state || !setup || !self || !current) {
    return null;
  }

  if (covered) {
    return (
      <View style={styles.cover}>
        <Text style={styles.coverText}>{t('cover.pass', { name: current.name })}</Text>
        <PrimaryButton label={t('cover.ready', { name: current.name })} onPress={uncover} />
      </View>
    );
  }

  const dealFrom =
    seatsBox && handBox
      ? {
          x: handBox.x + handBox.width / 2,
          y: (seatsBox.y + seatsBox.height + handBox.y) / 2,
        }
      : null;
  const placeFrom = handBox
    ? {
        x: handBox.x + handBox.width / 2,
        y: handBox.y + Math.min(handBox.height, 120) / 2,
      }
    : null;
  const placeTo = pileBox ? { x: pileBox.x + pileBox.width / 2, y: pileBox.y + pileBox.height / 2 } : null;

  return (
    <ScreenFade style={styles.screen}>
      <Image source={tableBackground} style={StyleSheet.absoluteFill} contentFit="cover" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={styles.top} onLayout={(event) => setSeatsBox(event.nativeEvent.layout)}>
          {opponents.map((player, index) => (
            <PlayerSeat
              key={player.id}
              name={player.name}
              cardCount={player.hand.length}
              index={index + 1}
              active={player.id === current.id}
            />
          ))}
        </View>
        <ClaimBubble animal={state.claim} count={lastCount || pileCount} />
        <View onLayout={(event) => setPileBox(event.nativeEvent.layout)}>
          <Animated.View style={pileStyle}>
            <Pile pile={state.pile} width={size.width} height={size.height} />
          </Animated.View>
        </View>
        <Text style={styles.hint} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.8}>
          {canAct ? t('table.yourTurn') : t('table.botTurn')}
          {errorCode ? ` · ${t(`errors.${errorCode}`)}` : ''}
        </Text>
        <View onLayout={(event) => setHandBox(event.nativeEvent.layout)}>
          <Hand
            cards={self.hand}
            selectedIds={selected}
            width={size.width}
            height={size.height}
            availableWidth={Math.max(width - 24, size.width)}
            disabled={!canAct}
            faceDown={false}
            onToggle={(id) =>
              setSelected((currentIds) =>
                currentIds.includes(id) ? currentIds.filter((item) => item !== id) : [...currentIds, id],
              )
            }
          />
        </View>
        {state.claim === null ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.claims}
          >
            {claimChoices.map((animal) => (
              <Pressable
                key={animal}
                accessibilityRole="button"
                accessibilityLabel={t(`animals.${animal}`)}
                accessibilityState={{ selected: claim === animal }}
                onPress={() => setClaim(animal)}
                style={[styles.claimChip, claim === animal && styles.claimOn]}
              >
                <Text style={styles.claimText} maxFontSizeMultiplier={1.8}>
                  {claim === animal ? '✓ ' : ''}
                  {t(`animals.${animal}`)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <Text style={styles.count} maxFontSizeMultiplier={1.8}>
          {t('table.count', { min, max })}
        </Text>
        {choosingReveal ? (
          <View style={styles.revealPick}>
            <Text style={styles.hint}>{t('table.pickReveal')}</Text>
            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.revealRow}
            >
              {lastPlayCards.map((card, index) => (
                <Card
                  key={card.id}
                  card={card}
                  faceDown
                  selected={revealCardId === card.id}
                  width={revealCardWidth}
                  height={revealCardHeight}
                  accessibilityLabel={t('a11y.revealChoice', { index: index + 1 })}
                  onPress={() => setRevealPick({ key: lastPlayKey, cardId: card.id })}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={styles.actions}>
          {state.pendingEmptyPlayerId ? (
            <>
              <PrimaryButton
                label={t('table.accept')}
                disabled={acceptControlDisabled({
                  canAct,
                  allowBelieveOnLastCard: state.rules.allowBelieveOnLastCard,
                })}
                onPress={() => dispatch({ type: 'accept', playerId: self.id })}
              />
              <PrimaryButton
                label={t('table.challenge')}
                tone="danger"
                disabled={!canAct || challengeAction === null}
                onPress={() => {
                  if (challengeAction) {
                    dispatch(challengeAction);
                  }
                }}
              />
            </>
          ) : state.claim === null ? (
            <PrimaryButton
              label={t('table.play')}
              disabled={!canAct || !countOk}
              onPress={() => {
                dispatch({ type: 'play', playerId: self.id, claim, cardIds: selected });
                setSelected([]);
              }}
            />
          ) : (
            <>
              <PrimaryButton
                label={t('table.add')}
                disabled={addControlDisabled({
                  canAct,
                  countOk,
                  allowBelieveOnLastCard: state.rules.allowBelieveOnLastCard,
                })}
                onPress={() => {
                  dispatch({ type: 'add', playerId: self.id, cardIds: selected });
                  setSelected([]);
                }}
              />
              <PrimaryButton
                label={t('table.challenge')}
                tone="danger"
                disabled={!canAct || challengeAction === null}
                onPress={() => {
                  if (challengeAction) {
                    dispatch(challengeAction);
                  }
                }}
              />
            </>
          )}
        </View>
        <PrimaryButton
          label={t('common.back')}
          onPress={() => {
            leave();
            router.replace('/');
          }}
        />
        {dealPending && dealFrom && dealTargets.length > 0 ? (
          <DealLayer
            key="deal"
            from={dealFrom}
            targets={dealTargets}
            cardWidth={Math.round(size.width * 0.9)}
            cardHeight={Math.round(size.height * 0.9)}
            onDone={finishDeal}
          />
        ) : null}
        {placeSeq !== null && placeFrom && placeTo ? (
          <PlaceLayer
            key={`place-${placeSeq}`}
            from={placeFrom}
            to={placeTo}
            count={Math.max(1, lastPlayCards.length)}
            cardWidth={size.width}
            cardHeight={size.height}
          />
        ) : null}
        {placeSeq !== null && placeTo ? (
          <PileDust
            key={`dust-${placeSeq}`}
            x={placeTo.x}
            y={placeTo.y}
            size={96}
            durationMs={animationConfig.place.dustMs}
          />
        ) : null}
        {quadDiscard && placeTo ? (
          <QuadLayer
            key={`quad-${placeSeq ?? 0}`}
            animal={quadDiscard.animal}
            cardWidth={size.width}
            cardHeight={size.height}
            center={placeTo}
          />
        ) : null}
      </ScrollView>
    </ScreenFade>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 24,
    paddingHorizontal: 12,
    gap: 12,
  },
  top: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
    gap: 8,
  },
  hint: {
    color: colors.cream,
  },
  count: {
    color: colors.moss,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  claims: {
    gap: 8,
    paddingHorizontal: 8,
  },
  revealPick: {
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
  },
  revealRow: {
    gap: 8,
    paddingHorizontal: 8,
    alignItems: 'flex-end',
  },
  claimChip: {
    minHeight: hitSize,
    minWidth: 64,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimOn: {
    backgroundColor: colors.ember,
  },
  claimText: {
    color: colors.cream,
    textAlign: 'center',
  },
  cover: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: 24,
  },
  coverText: {
    color: colors.cream,
    fontSize: 22,
    textAlign: 'center',
  },
});
