import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { tableBackground } from '@/assets';
import { Card } from '@/components/Card';
import { ClaimBubble } from '@/components/ClaimBubble';
import { Hand } from '@/components/Hand';
import { Pile } from '@/components/Pile';
import { PlayerSeat } from '@/components/PlayerSeat';
import { PrimaryButton } from '@/components/PrimaryButton';
import { acceptControlDisabled, addControlDisabled } from '@/features/table/tableControls';
import { ANIMALS, DEFAULT_RULES, type Animal, type Card as EngineCard, type PilePlay } from '@/engine';
import type { ClientAction, PrivateView, PublicSeat } from '@/online/types';
import {
  adoptView,
  callRoom,
  clearRoomSession,
  isFatalRoomError,
  peekView,
  readReplacedSeen,
  reconnectSeatLabel,
  rememberReplaced,
  seatTitle,
  unseenReplacedSeats,
  useNowWhile,
  useRoomConnection,
} from '@/services/onlineApi';
import { readValue, storageKeys } from '@/services/storage';
import { recordOnlineFinish } from '@/store/statsStore';
import { cardSize, colors, hitSize } from '@/theme';

function errorText(code: string, translate: (key: string) => string): string {
  return code.startsWith('room.') ? translate(`online.${code}`) : translate(`errors.${code}`);
}

function openedCard(item: PrivateView['revealed'][number]): EngineCard | null {
  if (item.animal) {
    return { id: item.cardId, kind: 'animal', animal: item.animal };
  }
  if (item.special) {
    return { id: item.cardId, kind: 'special', special: item.special };
  }
  return null;
}

function faceDownPile(count: number, claim: Animal | null): PilePlay[] {
  if (count <= 0) {
    return [];
  }
  const animal = claim ?? 'fox';
  return [
    {
      playerId: 'pile',
      claim: animal,
      cards: Array.from({ length: count }, (_, index) => ({
        id: `pile-${index}`,
        kind: 'animal' as const,
        animal,
      })),
    },
  ];
}

export default function OnlineTableScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = cardSize(width);
  const [view, setView] = useState<PrivateView | null>(() => peekView());
  const [selected, setSelected] = useState<string[]>([]);
  const [claim, setClaim] = useState<Animal>('fox');
  const [revealPick, setRevealPick] = useState<{ version: number; index: number } | null>(null);
  const [dismissedReveal, setDismissedReveal] = useState<string | null>(null);
  const [notices, setNotices] = useState<readonly { slot: number; text: string }[]>([]);
  const [trackedReplaced, setTrackedReplaced] = useState('');
  const [youReplaced, setYouReplaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const youReplacedRef = useRef(false);
  const roomId = view?.roomId ?? readValue(storageKeys.roomId) ?? null;
  const reconnecting = view?.seats.some((seat) => seat.presence === 'reconnecting') ?? false;
  const now = useNowWhile(reconnecting);

  function adopt(next: PrivateView): void {
    setView((current) => adoptView(current, next));
  }

  function fail(code: string): void {
    if (youReplacedRef.current) {
      return;
    }
    const status = view?.status ?? peekView()?.status ?? null;
    if (code === 'room.seatGone' && status === 'playing') {
      youReplacedRef.current = true;
      setYouReplaced(true);
      return;
    }
    if (isFatalRoomError(code, status)) {
      clearRoomSession();
      router.replace('/mode');
      return;
    }
    setError(code);
  }

  useRoomConnection(
    roomId,
    (next) => {
      adopt(next);
      setError((current) => (current === 'room.offline' ? null : current));
    },
    fail,
  );

  useEffect(() => {
    const storedId = readValue(storageKeys.roomId);
    if (!storedId) {
      router.replace('/online');
      return undefined;
    }
    let stopped = false;
    void callRoom('view', { roomId: storedId }).then((result) => {
      if (stopped) {
        return;
      }
      if (result.ok) {
        adopt(result.view);
        return;
      }
      if (result.view) {
        adopt(result.view);
      }
      fail(result.error);
    });
    return () => {
      stopped = true;
    };
  }, []);

  function labelFor(seat: PublicSeat): string {
    return seatTitle(seat, t('online.botName', { n: seat.slot }), t('online.botMark'));
  }

  function seatLine(seat: PublicSeat): string {
    return reconnectSeatLabel(seat, labelFor(seat), t('online.reconnecting'), now);
  }

  const replacedKey = view
    ? `${view.roomId}:${view.seats
        .filter((seat) => seat.replaced)
        .map((seat) => seat.slot)
        .join(',')}`
    : '';
  if (view && replacedKey !== trackedReplaced) {
    setTrackedReplaced(replacedKey);
    const fresh = unseenReplacedSeats(view.roomId, view.seats, readReplacedSeen());
    if (fresh.length > 0) {
      setNotices((current) => [
        ...current,
        ...fresh.map((seat) => ({ slot: seat.slot, text: t('online.replaced', { name: seat.name }) })),
      ]);
    }
  }

  useEffect(() => {
    if (!view) {
      return;
    }
    const fresh = unseenReplacedSeats(view.roomId, view.seats, readReplacedSeen());
    for (const seat of fresh) {
      rememberReplaced(view.roomId, seat.slot);
    }
  }, [replacedKey, view]);

  useEffect(() => {
    if (!view || view.status !== 'finished') {
      return;
    }
    const mine = view.seats.find((seat) => seat.slot === view.yourSlot);
    if (!mine || mine.replaced) {
      return;
    }
    recordOnlineFinish(view.roomId, view.winnerSlot === view.yourSlot);
  }, [view]);

  async function send(action: ClientAction): Promise<void> {
    if (!view || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await callRoom('action', {
        roomId: view.roomId,
        expectedVersion: view.version,
        action,
      });
      if (result.ok) {
        adopt(result.view);
        setSelected([]);
        setRevealPick(null);
        setError(null);
        return;
      }
      if (result.view) {
        adopt(result.view);
      }
      fail(result.error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function leave(): void {
    if (!view) {
      clearRoomSession();
      router.replace('/mode');
      return;
    }
    Alert.alert(t('online.leave'), t('online.leaveBot'), [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('online.leave'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const result = await callRoom('leave', { roomId: view.roomId });
            if (result.ok || isFatalRoomError(result.error)) {
              clearRoomSession();
              router.replace('/mode');
              return;
            }
            setError(result.error);
          })();
        },
      },
    ]);
  }

  function goMode(): void {
    clearRoomSession();
    router.replace('/mode');
  }

  if (youReplaced) {
    return (
      <View style={styles.cover}>
        <Text style={styles.coverTitle}>{t('online.youReplaced')}</Text>
        <PrimaryButton label={t('common.back')} onPress={goMode} />
      </View>
    );
  }

  if (!view) {
    return (
      <View style={styles.cover}>
        {error ? <Text style={styles.coverText}>{errorText(error, t)}</Text> : null}
        <PrimaryButton label={t('common.back')} onPress={goMode} />
      </View>
    );
  }

  const revealIdentity =
    view.revealed.length > 0 ? `${view.roomId}:${view.revealed.map((card) => card.cardId).join(',')}` : null;
  if (revealIdentity && dismissedReveal !== revealIdentity) {
    const matched = view.revealed[0]?.matched === true;
    return (
      <View style={styles.cover}>
        <Text style={styles.coverTitle}>{matched ? t('reveal.honest') : t('reveal.caught')}</Text>
        <View style={styles.top}>
          {view.revealed.map((item) => {
            const card = openedCard(item);
            return card ? (
              <Card key={item.cardId} card={card} width={size.width * 1.4} height={size.height * 1.4} />
            ) : null;
          })}
        </View>
        {notices.map((notice) => (
          <Text key={notice.slot} style={styles.notice}>
            {notice.text}
          </Text>
        ))}
        <PrimaryButton label={t('reveal.continue')} onPress={() => setDismissedReveal(revealIdentity)} />
      </View>
    );
  }

  if (view.status === 'finished' || view.status === 'abandoned') {
    const winner = view.seats.find((seat) => seat.slot === view.winnerSlot);
    const loser = view.seats.find((seat) => seat.slot === view.loserSlot);
    return (
      <View style={styles.cover}>
        <Text style={styles.coverTitle}>{t('results.title')}</Text>
        {view.status === 'abandoned' ? (
          <Text style={styles.coverText}>{t('online.room.abandoned')}</Text>
        ) : null}
        {winner ? (
          <Text style={styles.coverText}>{t('results.winner', { name: labelFor(winner) })}</Text>
        ) : null}
        {loser ? <Text style={styles.coverText}>{t('results.loser', { name: labelFor(loser) })}</Text> : null}
        {notices.map((notice) => (
          <Text key={notice.slot} style={styles.notice}>
            {notice.text}
          </Text>
        ))}
        <PrimaryButton label={t('common.back')} onPress={goMode} />
      </View>
    );
  }

  const opponents = view.seats.filter((seat) => seat.slot !== view.yourSlot);
  const current = view.seats.find((seat) => seat.slot === view.currentSlot);
  const handIds = new Set(view.yourHand.map((card) => card.id));
  const chosen = selected.filter((id) => handIds.has(id));
  const yourTurn =
    view.status === 'playing' && view.currentSlot !== null && view.currentSlot === view.yourSlot;
  const canAct = yourTurn && !busy;
  const countOk =
    chosen.length >= DEFAULT_RULES.minCardsPerMove && chosen.length <= DEFAULT_RULES.maxCardsPerMove;
  const mustResolve = view.claim !== null && view.seats.some((seat) => seat.cardCount === 0);
  const revealIndex =
    revealPick && revealPick.version === view.version && revealPick.index < view.lastPlayCount
      ? revealPick.index
      : null;
  const waitingName = current ? seatLine(current) : '';
  const revealCardWidth = Math.min(size.width, 56);
  const revealCardHeight = Math.round((revealCardWidth * 3) / 2);

  const offline = error === 'room.offline';

  return (
    <View style={styles.screen}>
      <Image source={tableBackground} style={StyleSheet.absoluteFill} contentFit="cover" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {offline ? <Text style={styles.banner}>{t('online.offline')}</Text> : null}
        {notices.map((notice) => (
          <Text key={notice.slot} style={styles.notice}>
            {notice.text}
          </Text>
        ))}
        <View style={styles.top}>
          {opponents.map((seat) => (
            <PlayerSeat
              key={seat.slot}
              name={seatLine(seat)}
              cardCount={seat.cardCount}
              index={seat.slot}
              active={seat.slot === view.currentSlot}
            />
          ))}
        </View>
        <ClaimBubble animal={view.claim} count={view.lastPlayCount} />
        <Pile pile={faceDownPile(view.pileCount, view.claim)} width={size.width} height={size.height} />
        <Text style={styles.hint}>
          {yourTurn ? t('table.yourTurn') : t('online.waiting', { name: waitingName })}
          {error && !offline ? ` · ${errorText(error, t)}` : ''}
        </Text>
        <Hand
          cards={view.yourHand}
          selectedIds={chosen}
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
        {view.claim === null ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.claims}
          >
            {ANIMALS.map((animal) => (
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
        <Text style={styles.count}>
          {t('table.count', { min: DEFAULT_RULES.minCardsPerMove, max: DEFAULT_RULES.maxCardsPerMove })}
        </Text>
        {view.claim !== null && view.lastPlayCount > 0 ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.claims}
          >
            {Array.from({ length: view.lastPlayCount }, (_, index) => (
              <Card
                key={`last-play-${view.version}-${index}`}
                faceDown
                selected={revealIndex === index}
                width={revealCardWidth}
                height={revealCardHeight}
                disabled={!canAct}
                accessibilityLabel={t('a11y.revealChoice', { index: index + 1 })}
                onPress={() => setRevealPick({ version: view.version, index })}
              />
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.actions}>
          {mustResolve ? (
            <>
              <PrimaryButton
                label={t('table.accept')}
                disabled={acceptControlDisabled({
                  canAct,
                  allowBelieveOnLastCard: DEFAULT_RULES.allowBelieveOnLastCard,
                })}
                onPress={() => void send({ type: 'accept' })}
              />
              <PrimaryButton
                label={t('table.challenge')}
                tone="danger"
                disabled={!canAct || revealIndex === null}
                onPress={() => {
                  if (revealIndex !== null) {
                    void send({ type: 'challenge', revealIndex });
                  }
                }}
              />
            </>
          ) : view.claim === null ? (
            <PrimaryButton
              label={t('table.play')}
              disabled={!canAct || !countOk}
              onPress={() => void send({ type: 'play', cardIds: chosen, claim })}
            />
          ) : (
            <>
              <PrimaryButton
                label={t('table.add')}
                disabled={addControlDisabled({
                  canAct,
                  countOk,
                  allowBelieveOnLastCard: DEFAULT_RULES.allowBelieveOnLastCard,
                })}
                onPress={() => void send({ type: 'add', cardIds: chosen })}
              />
              <PrimaryButton
                label={t('table.challenge')}
                tone="danger"
                disabled={!canAct || revealIndex === null}
                onPress={() => {
                  if (revealIndex !== null) {
                    void send({ type: 'challenge', revealIndex });
                  }
                }}
              />
            </>
          )}
        </View>
        <PrimaryButton label={t('online.leave')} onPress={leave} />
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
    textAlign: 'center',
  },
  notice: {
    color: colors.cream,
    textAlign: 'center',
  },
  banner: {
    color: colors.danger,
    fontWeight: '700',
    textAlign: 'center',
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
  coverTitle: {
    color: colors.cream,
    fontSize: 30,
    fontWeight: '800',
  },
  coverText: {
    color: colors.cream,
    fontSize: 22,
    textAlign: 'center',
  },
});
