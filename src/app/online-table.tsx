import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/menu/ConfirmDialog';
import { QuartetShow } from '@/components/animations/QuadLayer';
import { ClaimBubble } from '@/components/ClaimBubble';
import { ClaimPicker } from '@/components/ClaimPicker';
import { Hand } from '@/components/Hand';
import { LastPlay } from '@/components/LastPlay';
import { Pile } from '@/components/Pile';
import { PlayerSeat } from '@/components/PlayerSeat';
import { PrimaryButton } from '@/components/PrimaryButton';
import { QuartetStrip } from '@/components/QuartetStrip';
import { TableFrame } from '@/components/TableFrame';
import { nextQuartetIndex } from '@/features/table/quartetCue';
import { toggleCardSelection } from '@/features/table/selection';
import {
  acceptControlDisabled,
  addControlDisabled,
  openingPlayDisabled,
  showAnimalPicker,
} from '@/features/table/tableControls';
import { DEFAULT_RULES, type Animal, type Card as EngineCard, type PilePlay } from '@/engine';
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
import { cardSize, colors } from '@/theme';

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
  const [claim, setClaim] = useState<Animal | null>(null);
  const [revealPick, setRevealPick] = useState<{ version: number; index: number } | null>(null);
  const [dismissedReveal, setDismissedReveal] = useState<string | null>(null);
  const [notices, setNotices] = useState<readonly { slot: number; text: string }[]>([]);
  const [trackedReplaced, setTrackedReplaced] = useState('');
  const [youReplaced, setYouReplaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [quartetSeen, setQuartetSeen] = useState(0);
  const [discardBaseline, setDiscardBaseline] = useState(0);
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
        setClaim(null);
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
    setConfirmLeave(true);
  }

  async function confirmLeaveRoom(): Promise<void> {
    if (!view || leaving) {
      return;
    }
    setLeaving(true);
    try {
      const result = await callRoom('leave', { roomId: view.roomId });
      if (result.ok || isFatalRoomError(result.error)) {
        clearRoomSession();
        router.replace('/mode');
        return;
      }
      setError(result.error);
      setConfirmLeave(false);
    } finally {
      setLeaving(false);
    }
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
  const revealOpen = Boolean(revealIdentity && dismissedReveal !== revealIdentity);
  if (!revealOpen && discardBaseline !== view.discards.length) {
    setDiscardBaseline(view.discards.length);
  }
  const freshDiscards = view.discards.slice(revealOpen ? discardBaseline : view.discards.length);
  if (revealOpen && quartetSeen < view.discards.length) {
    setQuartetSeen(view.discards.length);
  }
  const tableView = view;
  function quartetPlayer(playerId: string): string {
    const slot = playerId.startsWith('s') ? Number(playerId.slice(1)) : Number.NaN;
    const seat = tableView.seats.find((item) => item.slot === slot);
    return seat ? seatLine(seat) : playerId;
  }
  if (revealOpen && revealIdentity) {
    const matched = view.revealed[0]?.matched === true;
    return (
      <View style={styles.cover}>
        <Text style={styles.coverTitle}>{matched ? t('reveal.honest') : t('reveal.caught')}</Text>
        <View style={styles.top}>
          {view.revealed.map((item) => {
            const card = openedCard(item);
            return card ? (
              <View key={item.cardId} style={styles.revealCard}>
                <Card card={card} width={size.width * 1.4} height={size.height * 1.4} />
                <Text style={styles.coverText}>
                  {t('reveal.opened', {
                    name:
                      card.kind === 'animal' ? t(`animals.${card.animal}`) : t(`specials.${card.special}`),
                  })}
                </Text>
              </View>
            ) : null;
          })}
        </View>
        {notices.map((notice) => (
          <Text key={notice.slot} style={styles.notice}>
            {notice.text}
          </Text>
        ))}
        {freshDiscards.map((entry, index) => {
          const label = t('table.quartet', {
            name: quartetPlayer(entry.playerId),
            animal: t(`animals.${entry.animal}`),
          });
          return (
            <View key={`${entry.playerId}-${entry.animal}-${index}`} style={styles.quartet}>
              <View style={styles.quartetStage}>
                <QuartetShow
                  animal={entry.animal}
                  label={label}
                  cardWidth={Math.round(size.width * 0.72)}
                  cardHeight={Math.round(size.height * 0.72)}
                />
              </View>
              <Text style={styles.coverText}>{label}</Text>
            </View>
          );
        })}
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
  const chosen = selected.filter((id) => handIds.has(id)).slice(0, DEFAULT_RULES.maxCardsPerMove);
  const pending = view.pending;
  const youSlap =
    pending?.kind === 'slap' && view.yourSlot !== null && !pending.slappedSlots.includes(view.yourSlot);
  const youOffer =
    pending?.kind === 'fish' && view.yourSlot !== null && pending.waitingSlots.includes(view.yourSlot);
  const youReveal =
    pending?.kind === 'fish' &&
    view.yourSlot !== null &&
    pending.waitingSlots.length === 0 &&
    pending.actorSlot === view.yourSlot;
  const yourTurn =
    view.status === 'playing' &&
    (youSlap ||
      youOffer ||
      youReveal ||
      (!pending && view.currentSlot !== null && view.currentSlot === view.yourSlot));
  const canAct = yourTurn && !busy;
  const countOk =
    chosen.length >= DEFAULT_RULES.minCardsPerMove && chosen.length <= DEFAULT_RULES.maxCardsPerMove;
  const mustResolve = !pending && view.claim !== null && view.seats.some((seat) => seat.cardCount === 0);
  const chosenCards = view.yourHand.filter((card) => chosen.includes(card.id));
  const lone = chosenCards.length === 1 ? chosenCards[0] : undefined;
  const loneSpecial = lone?.kind === 'special' && lone.special !== 'chameleon' ? lone : null;
  const revealIndex =
    revealPick && revealPick.version === view.version && revealPick.index < view.lastPlayCount
      ? revealPick.index
      : null;
  const waitingName = current ? seatLine(current) : '';
  const offline = error === 'room.offline';
  const olderCount = Math.max(0, view.pileCount - view.lastPlayCount);
  const pileWidth = Math.round(size.width * 0.72);
  const pileHeight = Math.round((pileWidth * 3) / 2);
  const lastIds = Array.from({ length: view.lastPlayCount }, (_, index) => `${view.version}-${index}`);
  const choosingReveal = canAct && !pending && view.claim !== null && view.lastPlayCount > 0;
  const quartetIndex = nextQuartetIndex(quartetSeen, view.discards.length);
  const quartetNow = quartetIndex === null ? undefined : view.discards[quartetIndex];
  const quartetNotes = view.discards.map((entry, index) => ({
    key: `${entry.playerId}-${entry.animal}-${index}`,
    text: t('table.quartet', {
      name: quartetPlayer(entry.playerId),
      animal: t(`animals.${entry.animal}`),
    }),
  }));

  return (
    <TableFrame
      top={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('online.leave')}
            hitSlop={8}
            onPress={leave}
            style={styles.back}
          >
            <Text style={styles.backText}>{t('online.leave')}</Text>
          </Pressable>
          <View style={styles.seats}>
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
        </>
      }
      center={
        <>
          <QuartetStrip title={t('table.quartets')} notes={quartetNotes} />
          {offline ? <Text style={styles.banner}>{t('online.offline')}</Text> : null}
          {notices.map((notice) => (
            <Text key={notice.slot} style={styles.notice}>
              {notice.text}
            </Text>
          ))}
          <ClaimBubble animal={view.claim} count={view.lastPlayCount} />
          <View style={styles.playZone}>
            {view.pileCount === 0 ? (
              <Pile pile={[]} width={pileWidth} height={pileHeight} />
            ) : (
              <>
                {olderCount > 0 ? (
                  <View pointerEvents="none" style={styles.older}>
                    <Pile pile={faceDownPile(olderCount, view.claim)} width={pileWidth} height={pileHeight} />
                  </View>
                ) : null}
                <LastPlay
                  ids={lastIds}
                  selectedId={revealIndex === null ? null : (lastIds[revealIndex] ?? null)}
                  cardWidth={Math.min(size.width, 78)}
                  availableWidth={Math.max(width - 16, size.width)}
                  disabled={!choosingReveal}
                  onSelect={(id) => {
                    const index = lastIds.indexOf(id);
                    if (index >= 0) {
                      setRevealPick({ version: view.version, index });
                    }
                  }}
                />
              </>
            )}
          </View>
          <Text style={styles.hint}>
            {pending?.kind === 'slap'
              ? t('table.slapHint')
              : pending?.kind === 'fish'
                ? t('table.fishHint', { animal: t(`animals.${view.claim ?? 'bear'}`) })
                : yourTurn
                  ? t('table.yourTurn')
                  : t('online.waiting', { name: waitingName })}
            {error && !offline ? ` · ${errorText(error, t)}` : ''}
          </Text>
          {choosingReveal ? <Text style={styles.hint}>{t('table.pickReveal')}</Text> : null}
        </>
      }
      dock={
        <>
          <View style={styles.hand}>
            <Hand
              cards={view.yourHand}
              selectedIds={chosen}
              width={size.width}
              height={size.height}
              availableWidth={width}
              disabled={!canAct}
              faceDown={false}
              onToggle={(id) =>
                setSelected((currentIds) =>
                  toggleCardSelection(
                    currentIds.filter((item) => view.yourHand.some((card) => card.id === item)),
                    id,
                    youOffer ? 1 : DEFAULT_RULES.maxCardsPerMove,
                  ),
                )
              }
            />
          </View>
          {showAnimalPicker(view.claim === null && !pending && !loneSpecial, chosen.length) ? (
            <ClaimPicker selected={claim} disabled={!canAct} onSelect={setClaim} />
          ) : null}
          <Text style={styles.count}>
            {t('table.count', { min: DEFAULT_RULES.minCardsPerMove, max: DEFAULT_RULES.maxCardsPerMove })}
          </Text>
          <View style={styles.actions}>
            {youSlap ? (
              <PrimaryButton
                label={t('table.slap', {
                  name: view.seats.find((seat) => seat.slot === view.yourSlot)?.name ?? '',
                })}
                disabled={!canAct}
                onPress={() => void send({ type: 'slap' })}
              />
            ) : youOffer ? (
              <PrimaryButton
                label={t('table.fishOffer')}
                disabled={!canAct || chosen.length !== 1}
                onPress={() => {
                  const cardId = chosen[0];
                  if (cardId) {
                    void send({ type: 'fishOffer', cardId });
                  }
                }}
              />
            ) : youReveal && pending?.kind === 'fish' ? (
              pending.offerSlots.map((slot) => (
                <PrimaryButton
                  key={slot}
                  label={t('table.fishReveal', {
                    name: view.seats.find((seat) => seat.slot === slot)?.name ?? '',
                  })}
                  disabled={!canAct}
                  onPress={() => void send({ type: 'fishReveal', targetSlot: slot })}
                />
              ))
            ) : loneSpecial ? (
              <PrimaryButton
                label={t(loneSpecial.special === 'dormouse' ? 'table.playDormouse' : 'table.playRaven')}
                disabled={!canAct}
                onPress={() => void send({ type: 'playSpecial', cardId: loneSpecial.id })}
              />
            ) : mustResolve ? (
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
                disabled={openingPlayDisabled({ canAct, countOk, claim })}
                onPress={() => {
                  if (claim) {
                    void send({ type: 'play', cardIds: chosen, claim });
                  }
                }}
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
        </>
      }
    >
      {quartetNow ? (
        <QuartetShow
          key={`${view.roomId}-${quartetSeen}`}
          animal={quartetNow.animal}
          label={t('table.quartet', {
            name: quartetPlayer(quartetNow.playerId),
            animal: t(`animals.${quartetNow.animal}`),
          })}
          cardWidth={Math.round(size.width * 0.9)}
          cardHeight={Math.round(size.height * 0.9)}
          onDone={() => setQuartetSeen(quartetSeen + 1)}
        />
      ) : null}
      {confirmLeave ? (
        <ConfirmDialog
          title={t('online.leave')}
          message={t('online.leaveBot')}
          cancelLabel={t('common.back')}
          confirmLabel={leaving ? t('online.leaving') : t('online.leave')}
          busy={leaving}
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => void confirmLeaveRoom()}
        />
      ) : null}
    </TableFrame>
  );
}

const styles = StyleSheet.create({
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
  top: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  revealCard: {
    alignItems: 'center',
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
  notice: {
    color: colors.cream,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  banner: {
    color: colors.danger,
    fontWeight: '700',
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
  quartet: {
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  quartetStage: {
    height: 210,
    alignSelf: 'stretch',
  },
});
