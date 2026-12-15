import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { avatarList, avatars } from '@/assets';
import { ConfirmDialog } from '@/components/menu/ConfirmDialog';
import { FlowSteps } from '@/components/menu/FlowSteps';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { BotLevel } from '@/engine';
import { MAX_SEATS, MIN_SEATS } from '@/online/constants';
import type { PrivateView, PublicSeat } from '@/online/types';
import {
  adoptView,
  callRoom,
  clearRoomSession,
  isFatalRoomError,
  peekView,
  reconnectSeatLabel,
  seatTitle,
  useNowWhile,
  useRoomConnection,
} from '@/services/onlineApi';
import { clearLobbyPassword, getLobbyPassword, restoreLobbyPassword } from '@/services/onlineLobbyMemory';
import { readValue, storageKeys } from '@/services/storage';
import { colors, hitSize } from '@/theme';

const levels: BotLevel[] = ['easy', 'medium', 'hard'];

type PendingChange = {
  readonly op: 'addBot' | 'removeBot' | 'kick' | 'setBotLevel' | 'setSpecials';
  readonly slot: number | null;
};

function shiftLevel(current: BotLevel, direction: -1 | 1): BotLevel {
  const index = levels.indexOf(current);
  const nextIndex = (index + direction + levels.length) % levels.length;
  return levels[nextIndex] ?? current;
}

function errorText(code: string, translate: (key: string) => string): string {
  return code.startsWith('room.') ? translate(`online.${code}`) : translate(`errors.${code}`);
}

function portrait(slot: number) {
  return avatarList[slot % avatarList.length] ?? avatars.raccoon;
}

export default function LobbyScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<PrivateView | null>(() => peekView());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const busyRef = useRef(false);
  const roomId = view?.roomId ?? readValue(storageKeys.roomId) ?? null;
  const [password, setPassword] = useState<string | null>(() => getLobbyPassword(roomId));
  const reconnecting = view?.seats.some((seat) => seat.presence === 'reconnecting') ?? false;
  const now = useNowWhile(reconnecting);

  function adopt(next: PrivateView): void {
    setView((current) => adoptView(current, next));
  }

  function fail(code: string): void {
    const status = view?.status ?? peekView()?.status ?? null;
    if (code === 'room.seatGone' && status === 'playing') {
      router.replace('/online-table');
      return;
    }
    if (isFatalRoomError(code, status)) {
      clearLobbyPassword();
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
    // Room load runs once. fail reads the latest status when the response arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (view?.status === 'playing') {
      router.replace('/online-table');
    }
  }, [view?.status]);

  useEffect(() => {
    let stopped = false;
    void restoreLobbyPassword(roomId).then((value) => {
      if (!stopped) {
        setPassword(value);
      }
    });
    return () => {
      stopped = true;
    };
  }, [roomId]);

  function seatName(seat: PublicSeat): string {
    const title = seatTitle(seat, t('online.botName', { n: seat.slot }), t('online.botMark'));
    return reconnectSeatLabel(seat, title, t('online.reconnecting'), now);
  }

  async function changeRoom(
    op: 'addBot' | 'removeBot' | 'kick' | 'setBotLevel' | 'setSpecials',
    body: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setPending({ op, slot: typeof body.slot === 'number' ? body.slot : null });
    try {
      const result = await callRoom(op, body);
      if (result.ok) {
        adopt(result.view);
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
      setPending(null);
    }
  }

  async function startMatch(): Promise<void> {
    if (!view || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await callRoom('start', { roomId: view.roomId });
      if (result.ok) {
        adopt(result.view);
        setError(null);
        if (result.view.status === 'playing') {
          router.replace('/online-table');
        }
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

  async function shareInvite(): Promise<void> {
    if (!view || !password) {
      return;
    }
    await Share.share({
      message: t('online.shareMessage', { code: view.code, password }),
    });
  }

  function leave(): void {
    if (!view) {
      clearLobbyPassword();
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
        clearLobbyPassword();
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

  const seats = [...(view?.seats ?? [])].sort((a, b) => a.slot - b.slot);
  const offline = error === 'room.offline';
  const canAdd = Boolean(view?.youAreHost) && seats.length < MAX_SEATS;

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('online.lobby')} backLabel={t('online.leave')} onBack={leave} />
      <ScrollView contentContainerStyle={styles.body}>
        <FlowSteps index={1} />
        {offline ? <Text style={styles.banner}>{t('online.offline')}</Text> : null}
        {view ? (
          <>
            <View style={styles.codeCard}>
              <Text style={styles.codeLabel}>{t('online.roomCode')}</Text>
              <Text style={styles.code}>{view.code}</Text>
              {view.youAreHost ? (
                <>
                  <Text style={styles.host}>{t('online.youAreHost')}</Text>
                  {password ? (
                    <>
                      <Text style={styles.codeLabel}>{t('online.password')}</Text>
                      <Text style={styles.code}>{showPassword ? password : '••••••'}</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={showPassword ? t('online.hidePassword') : t('online.showPassword')}
                        onPress={() => setShowPassword((value) => !value)}
                        style={styles.reveal}
                      >
                        <Text style={styles.revealText}>
                          {showPassword ? t('online.hidePassword') : t('online.showPassword')}
                        </Text>
                      </Pressable>
                      <PrimaryButton label={t('online.share')} onPress={() => void shareInvite()} />
                    </>
                  ) : (
                    <Text style={styles.host}>{t('online.passwordLost')}</Text>
                  )}
                </>
              ) : null}
              {view.youAreHost ? (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{
                    checked: pending?.op === 'setSpecials' ? !view.specialCards : view.specialCards,
                    busy: pending?.op === 'setSpecials',
                  }}
                  accessibilityLiveRegion="polite"
                  disabled={busy}
                  onPress={() =>
                    void changeRoom('setSpecials', { roomId: view.roomId, specialCards: !view.specialCards })
                  }
                  style={[
                    styles.specials,
                    (pending?.op === 'setSpecials' ? !view.specialCards : view.specialCards) && styles.specialsOn,
                  ]}
                >
                  {pending?.op === 'setSpecials' ? <ActivityIndicator color={colors.cream} /> : null}
                  <Text style={styles.specialsText}>
                    {pending?.op === 'setSpecials'
                      ? t('online.updatingSpecials')
                      : `${t('setup.specials')}: ${view.specialCards ? t('common.on') : t('common.off')}`}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.host}>
                  {t('setup.specials')}: {view.specialCards ? t('common.on') : t('common.off')}
                </Text>
              )}
            </View>
            <View style={styles.grid}>
              {seats.map((seat) => {
                const mine = seat.slot === view.yourSlot;
                const botLevel = seat.isBot ? (seat.botLevel ?? 'easy') : null;
                const hostBot = Boolean(view.youAreHost && botLevel && !seat.replaced);
                const levelBusy = pending?.op === 'setBotLevel' && pending.slot === seat.slot;
                return (
                  <View key={seat.slot} style={styles.seat}>
                    <Text style={styles.badge} numberOfLines={1}>
                      {seatName(seat)}
                    </Text>
                    {view.youAreHost && seat.isBot && !seat.replaced ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('online.removeBot')}
                        accessibilityState={{ busy: pending?.op === 'removeBot' && pending.slot === seat.slot }}
                        disabled={busy}
                        onPress={() => void changeRoom('removeBot', { roomId: view.roomId, slot: seat.slot })}
                        style={styles.close}
                      >
                        {pending?.op === 'removeBot' && pending.slot === seat.slot ? (
                          <ActivityIndicator color={colors.cream} />
                        ) : (
                          <Text style={styles.closeMark}>×</Text>
                        )}
                      </Pressable>
                    ) : null}
                    <Image source={portrait(seat.slot)} style={styles.avatar} contentFit="contain" />
                    {hostBot && botLevel ? (
                      <View style={styles.levelRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('online.easier')}
                          disabled={busy}
                          onPress={() =>
                            void changeRoom('setBotLevel', {
                              roomId: view.roomId,
                              slot: seat.slot,
                              level: shiftLevel(botLevel, -1),
                            })
                          }
                          style={styles.arrow}
                        >
                          <Text style={styles.arrowText}>‹</Text>
                        </Pressable>
                        {levelBusy ? (
                          <ActivityIndicator color={colors.cream} />
                        ) : (
                          <Text style={styles.levelName} numberOfLines={1}>
                            {t(`levels.${botLevel}`)}
                          </Text>
                        )}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('online.harder')}
                          disabled={busy}
                          onPress={() =>
                            void changeRoom('setBotLevel', {
                              roomId: view.roomId,
                              slot: seat.slot,
                              level: shiftLevel(botLevel, 1),
                            })
                          }
                          style={styles.arrow}
                        >
                          <Text style={styles.arrowText}>›</Text>
                        </Pressable>
                      </View>
                    ) : botLevel ? (
                      <Text style={styles.meta}>{t(`levels.${botLevel}`)}</Text>
                    ) : null}
                    {mine && !view.youAreHost ? <Text style={styles.meta}>{t('online.waitingSeat')}</Text> : null}
                    {view.youAreHost && !seat.isBot && seat.slot !== view.yourSlot ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('online.kick')}
                        disabled={busy}
                        onPress={() => void changeRoom('kick', { roomId: view.roomId, slot: seat.slot })}
                        style={[styles.mini, styles.miniDanger]}
                      >
                        {pending?.op === 'kick' && pending.slot === seat.slot ? (
                          <ActivityIndicator color={colors.cream} />
                        ) : (
                          <Text style={[styles.miniText, styles.miniTextLight]}>{t('online.kick')}</Text>
                        )}
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
              {canAdd && pending?.op === 'addBot' ? (
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={t('online.addingBot')}
                  accessibilityLiveRegion="polite"
                  style={[styles.seat, styles.pending]}
                >
                  <ActivityIndicator color={colors.cream} />
                  <Text style={styles.emptyText}>{t('online.addingBot')}</Text>
                  <Text style={styles.meta}>{t('levels.easy')}</Text>
                </View>
              ) : null}
              {canAdd && pending?.op !== 'addBot' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('online.addBot')}
                  disabled={busy}
                  onPress={() => void changeRoom('addBot', { roomId: view.roomId, level: 'easy' })}
                  style={[styles.seat, styles.empty]}
                >
                  <Text style={styles.emptyText}>{t('online.addBot')}</Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
        {error && !offline ? <Text style={styles.error}>{errorText(error, t)}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {view?.youAreHost ? (
          <PrimaryButton
            label={t('online.ready')}
            disabled={busy || seats.length < MIN_SEATS}
            onPress={() => void startMatch()}
          />
        ) : (
          <Text style={styles.wait}>{t('online.waitingSeat')}</Text>
        )}
      </View>
      {confirmLeave ? (
        <ConfirmDialog
          title={t('online.leave')}
          message={t('online.leaveConfirm')}
          cancelLabel={t('common.back')}
          confirmLabel={leaving ? t('online.leaving') : t('online.leave')}
          busy={leaving}
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => void confirmLeaveRoom()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
  },
  body: {
    padding: 16,
    gap: 14,
  },
  banner: {
    color: colors.danger,
    fontWeight: '700',
  },
  codeCard: {
    borderRadius: 22,
    backgroundColor: colors.felt,
    padding: 16,
    gap: 8,
  },
  codeLabel: {
    color: colors.moss,
    fontWeight: '700',
  },
  code: {
    color: colors.cream,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 4,
  },
  host: {
    color: colors.moss,
  },
  reveal: {
    minHeight: hitSize,
    justifyContent: 'center',
  },
  revealText: {
    color: colors.cream,
    fontWeight: '700',
  },
  specials: {
    minHeight: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  specialsOn: {
    backgroundColor: colors.ember,
    borderColor: colors.ember,
  },
  specialsText: {
    color: colors.cream,
    fontWeight: '800',
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  seat: {
    width: '47%',
    maxWidth: '48%',
    minHeight: 180,
    borderRadius: 22,
    backgroundColor: colors.felt,
    alignItems: 'center',
    padding: 12,
    gap: 8,
  },
  empty: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.cream,
    backgroundColor: 'transparent',
    justifyContent: 'center',
  },
  pending: {
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.ember,
  },
  emptyText: {
    color: colors.cream,
    fontWeight: '800',
    textAlign: 'center',
  },
  badge: {
    alignSelf: 'stretch',
    backgroundColor: colors.ember,
    color: colors.cream,
    fontWeight: '800',
    textAlign: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    paddingVertical: 4,
    paddingHorizontal: 28,
  },
  close: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: hitSize,
    height: hitSize,
    borderRadius: hitSize / 2,
    backgroundColor: colors.feltDeep,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  closeMark: {
    color: colors.cream,
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '700',
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  arrow: {
    width: hitSize,
    height: hitSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    color: colors.cream,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
  },
  levelName: {
    flex: 1,
    color: colors.cream,
    fontWeight: '800',
    textAlign: 'center',
  },
  avatar: {
    width: 72,
    height: 72,
  },
  meta: {
    color: colors.moss,
    fontWeight: '600',
  },
  mini: {
    minHeight: hitSize,
    alignSelf: 'stretch',
    borderRadius: 14,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  miniDanger: {
    backgroundColor: colors.danger,
  },
  miniText: {
    color: colors.ink,
    fontWeight: '700',
    textAlign: 'center',
  },
  miniTextLight: {
    color: colors.cream,
  },
  error: {
    color: colors.danger,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  wait: {
    minHeight: hitSize,
    color: colors.cream,
    fontWeight: '800',
    fontSize: 18,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
});
