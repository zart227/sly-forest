import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { humanChallenge } from '@/features/table/challengeChoice';
import { acceptControlDisabled, addControlDisabled } from '@/features/table/tableControls';
import { tableBackground } from '@/assets';
import { Card } from '@/components/Card';
import { ClaimBubble } from '@/components/ClaimBubble';
import { Hand } from '@/components/Hand';
import { Pile } from '@/components/Pile';
import { PlayerSeat } from '@/components/PlayerSeat';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ANIMALS, type Animal } from '@/engine';
import { useGame } from '@/store/gameStore';
import { cardSize, colors, hitSize } from '@/theme';

export default function TableScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const setup = useGame((state) => state.setup);
  const state = useGame((state) => state.state);
  const inputLocked = useGame((state) => state.inputLocked);
  const covered = useGame((state) => state.covered);
  const revealPending = useGame((state) => state.revealPending);
  const errorCode = useGame((state) => state.errorCode);
  const dispatch = useGame((state) => state.dispatch);
  const uncover = useGame((state) => state.uncover);
  const leave = useGame((state) => state.leave);
  const [selected, setSelected] = useState<string[]>([]);
  const [claim, setClaim] = useState<Animal>('fox');
  const [revealPick, setRevealPick] = useState<{ key: string; cardId: string } | null>(null);
  const lastPlayKey = state?.pile[state.pile.length - 1]?.cards.map((card) => card.id).join(',') ?? '';
  const revealCardId = revealPick?.key === lastPlayKey ? revealPick.cardId : null;

  useEffect(() => {
    if (!state) {
      router.replace('/');
      return;
    }
    if (revealPending) {
      router.push('/reveal');
      return;
    }
    if (state.phase === 'finished') {
      router.replace('/results');
    }
  }, [revealPending, state]);

  const current = state?.players[state.currentPlayerIndex];
  const selfId = setup?.mode === 'pass' ? current?.id : 'p0';
  const self = state?.players.find((player) => player.id === selfId);
  const opponents = state?.players.filter((player) => player.id !== selfId) ?? [];
  const pileCount = state?.pile.reduce((sum, play) => sum + play.cards.length, 0) ?? 0;
  const lastCount = state?.pile[state.pile.length - 1]?.cards.length ?? 0;
  const canAct = Boolean(state && self && current?.id === self.id && !inputLocked && !covered);
  const min = state?.rules.minCardsPerMove ?? 1;
  const max = state?.rules.maxCardsPerMove ?? 5;
  const countOk = selected.length >= min && selected.length <= max;

  const claimChoices = useMemo(() => ANIMALS, []);
  const lastPlayCards = state?.pile[state.pile.length - 1]?.cards ?? [];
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

  return (
    <View style={styles.screen}>
      <Image source={tableBackground} style={StyleSheet.absoluteFill} contentFit="cover" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={styles.top}>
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
        <Pile pile={state.pile} width={size.width} height={size.height} />
        <Text style={styles.hint}>
          {canAct ? t('table.yourTurn') : t('table.botTurn')}
          {errorCode ? ` · ${t(`errors.${errorCode}`)}` : ''}
        </Text>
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
                onPress={() => setClaim(animal)}
                style={[styles.claimChip, claim === animal && styles.claimOn]}
              >
                <Text style={styles.claimText}>{t(`animals.${animal}`)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <Text style={styles.count}>{t('table.count', { min, max })}</Text>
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
      </ScrollView>
    </View>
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
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimOn: {
    backgroundColor: colors.ember,
  },
  claimText: {
    color: colors.cream,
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
