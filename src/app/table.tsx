import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { useFxEnabled } from '@/animations/useReduceMotion';
import { ClaimBubble } from '@/components/ClaimBubble';
import { ClaimPicker } from '@/components/ClaimPicker';
import { Hand } from '@/components/Hand';
import { LastPlay } from '@/components/LastPlay';
import { Pile } from '@/components/Pile';
import { PlayerSeat } from '@/components/PlayerSeat';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TableFrame } from '@/components/TableFrame';
import { DealLayer } from '@/components/animations/DealLayer';
import type { Point } from '@/components/animations/FlyingCard';
import { PileDust } from '@/components/animations/PileDust';
import { PlaceLayer } from '@/components/animations/PlaceLayer';
import { QuartetShow } from '@/components/animations/QuadLayer';
import { ScreenFade } from '@/components/animations/ScreenFade';
import { QuartetStrip } from '@/components/QuartetStrip';
import { humanChallenge } from '@/features/table/challengeChoice';
import { nextQuartetIndex } from '@/features/table/quartetCue';
import { toggleCardSelection } from '@/features/table/selection';
import {
  acceptControlDisabled,
  addControlDisabled,
  openingPlayDisabled,
  showAnimalPicker,
} from '@/features/table/tableControls';
import type { Animal } from '@/engine';
import { playSound } from '@/services/feedback';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { cardSize, colors } from '@/theme';

type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

function sameBox(current: Box | null, next: Box): boolean {
  return (
    current !== null &&
    current.x === next.x &&
    current.y === next.y &&
    current.width === next.width &&
    current.height === next.height
  );
}

export default function TableScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const setup = useGame((state) => state.setup);
  const state = useGame((state) => state.state);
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
  const [quartetSeen, setQuartetSeen] = useState<{ seed: number; count: number }>({ seed: -1, count: 0 });
  const [claim, setClaim] = useState<Animal | null>(null);
  const [revealPick, setRevealPick] = useState<{ key: string; cardId: string } | null>(null);
  const [seatsBox, setSeatsBox] = useState<Box | null>(null);
  const [handBox, setHandBox] = useState<Box | null>(null);
  const [pileBox, setPileBox] = useState<Box | null>(null);
  const [placeSeq, setPlaceSeq] = useState<number | null>(null);
  const screenRef = useRef<ComponentRef<typeof View>>(null);
  const seatsRef = useRef<ComponentRef<typeof View>>(null);
  const handRef = useRef<ComponentRef<typeof View>>(null);
  const pileRef = useRef<ComponentRef<typeof View>>(null);

  const measure = useCallback(() => {
    const screen = screenRef.current;
    if (!screen) {
      return;
    }
    screen.measureInWindow((originX, originY) => {
      const read = (node: ComponentRef<typeof View> | null, apply: (box: Box) => void) => {
        node?.measureInWindow((x, y, boxWidth, boxHeight) => {
          if (boxWidth === 0 && boxHeight === 0) {
            return;
          }
          apply({
            x: Math.round(x - originX),
            y: Math.round(y - originY),
            width: Math.round(boxWidth),
            height: Math.round(boxHeight),
          });
        });
      };
      read(seatsRef.current, (next) => {
        setSeatsBox((current) => (sameBox(current, next) ? current : next));
      });
      read(handRef.current, (next) => {
        setHandBox((current) => (sameBox(current, next) ? current : next));
      });
      read(pileRef.current, (next) => {
        setPileBox((current) => (sameBox(current, next) ? current : next));
      });
    });
  }, []);

  const current = state?.players[state.currentPlayerIndex];
  const fishWaiterId =
    state?.pendingSpecial?.kind === 'fish' && state.pendingSpecial.waitingFor.length > 0
      ? state.pendingSpecial.waitingFor[0]
      : undefined;
  const selfId = setup?.mode === 'pass' ? (fishWaiterId ?? current?.id) : 'p0';
  const self = state?.players.find((player) => player.id === selfId);
  const opponents = useMemo(
    () => state?.players.filter((player) => player.id !== selfId) ?? [],
    [selfId, state],
  );
  const pileCount = state?.pile.reduce((sum, play) => sum + play.cards.length, 0) ?? 0;
  const lastCount = state?.pile[state.pile.length - 1]?.cards.length ?? 0;
  const lastPlayCards = state?.pile[state.pile.length - 1]?.cards ?? [];
  const lastPlayKey = lastPlayCards.map((card) => card.id).join(',');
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
        y: handBox.y + handBox.height - Math.min(handBox.height, size.height) / 2,
      },
    ];
  }, [handBox, opponents, seatsBox, size.height]);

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
    const timer = setTimeout(() => router.push('/reveal'), 0);
    return () => clearTimeout(timer);
  }, [revealPending]);

  useEffect(() => {
    let last = useGame.getState().playSeq;
    return useGame.subscribe((next) => {
      if (next.playSeq !== last) {
        last = next.playSeq;
        setPlaceSeq(last);
      }
    });
  }, []);

  const pending = state?.pendingSpecial ?? null;
  const offering = Boolean(pending?.kind === 'fish' && self && pending.waitingFor.includes(self.id));
  const revealing = Boolean(
    pending?.kind === 'fish' && self && pending.waitingFor.length === 0 && pending.playerId === self.id,
  );
  const canAct = Boolean(
    state && self && !inputLocked && !covered && (offering || revealing || (!pending && current?.id === self.id)),
  );
  const min = state?.rules.minCardsPerMove ?? 1;
  const max = state?.rules.maxCardsPerMove ?? 5;
  const chosen = selected
    .filter((id) => self?.hand.some((card) => card.id === id) ?? false)
    .slice(0, offering ? 1 : max);
  const lone = chosen.length === 1 ? self?.hand.find((card) => card.id === chosen[0]) : undefined;
  const loneSpecial = lone?.kind === 'special' && lone.special !== 'chameleon' ? lone : null;
  const countOk = chosen.length >= min && chosen.length <= max;

  useEffect(() => {
    measure();
  }, [lastPlayKey, measure, self?.hand.length, width]);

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
    canAct && !pending && state?.rules.revealMode === 'one' && state.claim !== null && lastPlayCards.length > 0,
  );
  if (
    state &&
    revealPending &&
    (quartetSeen.seed !== state.seed || quartetSeen.count < state.discards.length)
  ) {
    setQuartetSeen({ seed: state.seed, count: state.discards.length });
  }
  if (!state || !setup || !self || !current) {
    return null;
  }

  if (revealPending) {
    return <View style={styles.cover} />;
  }

  if (covered) {
    return (
      <View style={styles.cover}>
        <Text style={styles.coverText}>{t('cover.pass', { name: self.name })}</Text>
        <PrimaryButton label={t('cover.ready', { name: self.name })} onPress={uncover} />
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
        y: handBox.y + handBox.height - size.height / 2,
      }
    : null;
  const placeTo = pileBox ? { x: pileBox.x + pileBox.width / 2, y: pileBox.y + pileBox.height / 2 } : null;
  const seenCount = quartetSeen.seed === state.seed ? quartetSeen.count : 0;
  const quartetIndex = nextQuartetIndex(seenCount, state.discards.length);
  const quartetNow = quartetIndex !== null && !dealPending ? state.discards[quartetIndex] : undefined;
  const quartetName = quartetNow
    ? (state.players.find((player) => player.id === quartetNow.playerId)?.name ?? '')
    : '';
  const quartetNotes = state.discards.map((entry, index) => ({
    key: `${entry.playerId}-${entry.animal}-${index}`,
    text: t('table.quartet', {
      name: state.players.find((player) => player.id === entry.playerId)?.name ?? '',
      animal: t(`animals.${entry.animal}`),
    }),
  }));
  const olderPile = state.pile.slice(0, -1);
  const pileWidth = Math.round(size.width * 0.72);
  const pileHeight = Math.round((pileWidth * 3) / 2);
  const exit = () => {
    leave();
    router.replace('/');
  };

  return (
    <ScreenFade style={styles.fill}>
      <TableFrame
        ref={screenRef}
        top={
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              hitSlop={8}
              onPress={exit}
              style={styles.back}
            >
              <Text style={styles.backText}>{t('common.back')}</Text>
            </Pressable>
            <View ref={seatsRef} collapsable={false} onLayout={measure} style={styles.seats}>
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
          </>
        }
        center={
          <>
            <QuartetStrip title={t('table.quartets')} notes={quartetNotes} />
            <ClaimBubble animal={state.claim} count={lastCount || pileCount} />
            <View ref={pileRef} collapsable={false} onLayout={measure} style={styles.playZone}>
              <Animated.View style={pileStyle}>
                {state.pile.length === 0 ? (
                  <Pile pile={[]} width={pileWidth} height={pileHeight} />
                ) : (
                  <>
                    {olderPile.length > 0 ? (
                      <View pointerEvents="none" style={styles.older}>
                        <Pile pile={olderPile} width={pileWidth} height={pileHeight} />
                      </View>
                    ) : null}
                    <LastPlay
                      ids={lastPlayCards.map((card) => card.id)}
                      selectedId={choosingReveal ? revealCardId : null}
                      cardWidth={Math.min(size.width, 78)}
                      availableWidth={Math.max(width - 16, size.width)}
                      disabled={!choosingReveal}
                      onSelect={(id) => setRevealPick({ key: lastPlayKey, cardId: id })}
                    />
                  </>
                )}
              </Animated.View>
            </View>
            <Text style={styles.hint} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.8}>
              {pending?.kind === 'slap'
                ? t('table.slapHint')
                : pending?.kind === 'fish'
                  ? t('table.fishHint', { animal: t(`animals.${pending.claim}`) })
                  : canAct
                    ? t('table.yourTurn')
                    : t('table.botTurn')}
              {errorCode ? ` · ${t(`errors.${errorCode}`)}` : ''}
            </Text>
            {choosingReveal ? (
              <Text style={styles.hint} maxFontSizeMultiplier={1.8}>
                {t('table.pickReveal')}
              </Text>
            ) : null}
          </>
        }
        dock={
          <>
            <View ref={handRef} collapsable={false} onLayout={measure} style={styles.hand}>
              <Hand
                cards={self.hand}
                selectedIds={chosen}
                width={size.width}
                height={size.height}
                availableWidth={width}
                disabled={!canAct}
                faceDown={false}
                onToggle={(id) =>
                  setSelected((currentIds) =>
                    toggleCardSelection(
                      currentIds.filter((item) => self.hand.some((card) => card.id === item)),
                      id,
                      offering ? 1 : max,
                    ),
                  )
                }
              />
            </View>
            {showAnimalPicker(state.claim === null && !pending && !loneSpecial, chosen.length) ? (
              <ClaimPicker selected={claim} disabled={!canAct} onSelect={setClaim} />
            ) : null}
            <Text style={styles.count} maxFontSizeMultiplier={1.8}>
              {t('table.count', { min, max })}
            </Text>
            <View style={styles.actions}>
              {pending?.kind === 'slap' ? (
                state.players
                  .filter((player) => !pending.slapped.includes(player.id))
                  .filter((player) => setup.mode === 'pass' || player.id === self.id)
                  .map((player) => (
                    <PrimaryButton
                      key={player.id}
                      label={t('table.slap', { name: player.name })}
                      disabled={inputLocked || covered}
                      onPress={() => dispatch({ type: 'slap', playerId: player.id })}
                    />
                  ))
              ) : pending?.kind === 'fish' && offering ? (
                <PrimaryButton
                  label={t('table.fishOffer')}
                  disabled={!canAct || chosen.length !== 1}
                  onPress={() => {
                    const cardId = chosen[0];
                    if (!cardId) {
                      return;
                    }
                    dispatch({ type: 'fishOffer', playerId: self.id, cardId });
                    setSelected([]);
                  }}
                />
              ) : pending?.kind === 'fish' && revealing ? (
                pending.offers.map((offer) => (
                  <PrimaryButton
                    key={offer.playerId}
                    label={t('table.fishReveal', {
                      name: state.players.find((player) => player.id === offer.playerId)?.name ?? '',
                    })}
                    disabled={!canAct}
                    onPress={() =>
                      dispatch({ type: 'fishReveal', playerId: self.id, targetPlayerId: offer.playerId })
                    }
                  />
                ))
              ) : loneSpecial ? (
                <PrimaryButton
                  label={t(loneSpecial.special === 'dormouse' ? 'table.playDormouse' : 'table.playRaven')}
                  disabled={!canAct}
                  onPress={() => {
                    dispatch({ type: 'playSpecial', playerId: self.id, cardId: loneSpecial.id });
                    setSelected([]);
                    setClaim(null);
                  }}
                />
              ) : state.pendingEmptyPlayerId ? (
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
                  disabled={openingPlayDisabled({ canAct, countOk, claim })}
                  onPress={() => {
                    if (!claim) {
                      return;
                    }
                    dispatch({ type: 'play', playerId: self.id, claim, cardIds: chosen });
                    setSelected([]);
                    setClaim(null);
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
                      dispatch({ type: 'add', playerId: self.id, cardIds: chosen });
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
          </>
        }
      >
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
        {quartetNow ? (
          <QuartetShow
            key={`${state.seed}-${seenCount}`}
            animal={quartetNow.animal}
            label={t('table.quartet', {
              name: quartetName,
              animal: t(`animals.${quartetNow.animal}`),
            })}
            cardWidth={Math.round(size.width * 0.9)}
            cardHeight={Math.round(size.height * 0.9)}
            onDone={() => setQuartetSeen({ seed: state.seed, count: seenCount + 1 })}
          />
        ) : null}
      </TableFrame>
    </ScreenFade>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 2,
  },
  backText: {
    color: colors.cream,
    fontWeight: '700',
    fontSize: 16,
  },
  seats: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
    gap: 8,
  },
  playZone: {
    width: '100%',
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  older: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hand: {
    width: '100%',
    overflow: 'visible',
  },
  hint: {
    color: colors.cream,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  count: {
    color: colors.cream,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    paddingHorizontal: 16,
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
