import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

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
import { clearLobbyPassword, getLobbyPassword } from '@/services/onlineLobbyMemory';
import { readValue, storageKeys } from '@/services/storage';
import { colors, hitSize } from '@/theme';

const levels: BotLevel[] = ['easy', 'medium', 'hard'];

function errorText(code: string, translate: (key: string) => string): string {
  return code.startsWith('room.') ? translate(`online.${code}`) : translate(`errors.${code}`);
}

export default function LobbyScreen() {
  const { t } = useTranslation();
  const [view, setView] = useState<PrivateView | null>(() => peekView());
  const [level, setLevel] = useState<BotLevel>('easy');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const busyRef = useRef(false);
  const roomId = view?.roomId ?? readValue(storageKeys.roomId) ?? null;
  const password = getLobbyPassword(roomId);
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
  }, []);

  useEffect(() => {
    if (view?.status === 'playing' && !starting) {
      router.replace('/online-table');
    }
  }, [starting, view?.status]);

  function seatName(seat: PublicSeat): string {
    const title = seatTitle(seat, t('online.botName', { n: seat.slot }), t('online.botMark'));
    return reconnectSeatLabel(seat, title, t('online.reconnecting'), now);
  }

  async function changeRoom(
    op: 'addBot' | 'removeBot' | 'kick',
    body: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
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
    }
  }

  async function startMatch(): Promise<void> {
    if (!view || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setStarting(true);
    setBusy(true);
    try {
      const result = await callRoom('start', { roomId: view.roomId });
      if (result.ok) {
        adopt(result.view);
        setError(null);
        if (result.view.status === 'playing') {
          router.push('/online-table');
          return;
        }
        setStarting(false);
        return;
      }
      setStarting(false);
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
    Alert.alert(t('online.leave'), t('online.leaveConfirm'), [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('online.leave'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const result = await callRoom('leave', { roomId: view.roomId });
            if (result.ok || isFatalRoomError(result.error)) {
              clearLobbyPassword();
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

  const seats = [...(view?.seats ?? [])].sort((a, b) => a.slot - b.slot);
  const offline = error === 'room.offline';

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title}>{t('online.lobby')}</Text>
      {offline ? <Text style={styles.banner}>{t('online.offline')}</Text> : null}
      {view ? (
        <>
          <Text style={styles.code}>
            {t('online.code')}: {view.code}
          </Text>
          {view.youAreHost ? (
            <>
              <Text style={styles.host}>{t('online.youAreHost')}</Text>
              {password ? (
                <>
                  <Text style={styles.host}>
                    {t('online.password')}: {showPassword ? password : '••••••••'}
                  </Text>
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
          {seats.map((seat) => (
            <View key={seat.slot} style={styles.seat}>
              <Text style={styles.seatName}>{seatName(seat)}</Text>
              {view.youAreHost && seat.isBot && !seat.replaced ? (
                <PrimaryButton
                  label={t('online.removeBot')}
                  disabled={busy}
                  onPress={() => void changeRoom('removeBot', { roomId: view.roomId, slot: seat.slot })}
                />
              ) : null}
              {view.youAreHost && !seat.isBot && seat.slot !== view.yourSlot ? (
                <PrimaryButton
                  label={t('online.kick')}
                  tone="danger"
                  disabled={busy}
                  onPress={() => void changeRoom('kick', { roomId: view.roomId, slot: seat.slot })}
                />
              ) : null}
            </View>
          ))}
          {view.youAreHost ? (
            <>
              <View style={styles.row}>
                {levels.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={t(`levels.${item}`)}
                    onPress={() => setLevel(item)}
                    style={[styles.chip, level === item && styles.chipOn]}
                  >
                    <Text style={styles.chipText}>{t(`levels.${item}`)}</Text>
                  </Pressable>
                ))}
              </View>
              <PrimaryButton
                label={t('online.addBot')}
                disabled={busy || seats.length >= MAX_SEATS}
                onPress={() => void changeRoom('addBot', { roomId: view.roomId, level })}
              />
              <PrimaryButton
                label={t('online.start')}
                disabled={busy || seats.length < MIN_SEATS}
                onPress={() => void startMatch()}
              />
            </>
          ) : null}
        </>
      ) : null}
      {error && !offline ? <Text style={styles.error}>{errorText(error, t)}</Text> : null}
      <PrimaryButton label={t('online.leave')} onPress={leave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    backgroundColor: colors.feltDeep,
    padding: 24,
    gap: 12,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  code: {
    color: colors.cream,
    fontSize: 22,
    fontWeight: '700',
  },
  host: {
    color: colors.moss,
  },
  banner: {
    color: colors.danger,
    fontWeight: '700',
  },
  reveal: {
    minHeight: hitSize,
    justifyContent: 'center',
  },
  revealText: {
    color: colors.cream,
    fontWeight: '600',
  },
  seat: {
    gap: 8,
  },
  seatName: {
    color: colors.cream,
    fontSize: 18,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: hitSize,
    minWidth: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  chipOn: {
    backgroundColor: colors.ember,
    borderColor: colors.ember,
  },
  chipText: {
    color: colors.cream,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
  },
});
