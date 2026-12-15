import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { avatarList, avatars } from '@/assets';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { BotLevel } from '@/engine';
import { DEFAULT_RULES } from '@/engine';
import { NAME_MAX } from '@/online/constants';
import { goBack } from '@/navigation/goBack';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import type { MatchMode } from '@/store/types';
import { colors, hitSize } from '@/theme';

const levels: BotLevel[] = ['easy', 'medium', 'hard'];

type Seat = {
  readonly id: number;
  readonly bot: boolean;
  readonly name: string;
  readonly level: BotLevel;
};

function shiftLevel(current: BotLevel, direction: -1 | 1): BotLevel {
  const index = levels.indexOf(current);
  const nextIndex = (index + direction + levels.length) % levels.length;
  return levels[nextIndex] ?? current;
}

function portrait(id: number) {
  return avatarList[id % avatarList.length] ?? avatars.raccoon;
}

export default function SetupScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: MatchMode = params.mode === 'pass' ? 'pass' : 'bots';
  const startGame = useGame((state) => state.startGame);
  const savedName = useSettings((state) => state.name).trim();
  const updateSettings = useSettings((state) => state.update);
  const nextId = useRef(2);
  const [specials, setSpecials] = useState(false);
  const [seats, setSeats] = useState<Seat[]>(() => {
    const you = savedName.length > 0 ? savedName : t('setup.you');
    if (mode === 'pass') {
      return [
        { id: 0, bot: false, name: you, level: 'easy' },
        { id: 1, bot: false, name: t('setup.name', { index: 2 }), level: 'easy' },
      ];
    }
    return [
      { id: 0, bot: false, name: you, level: 'easy' },
      { id: 1, bot: true, name: '', level: 'easy' },
    ];
  });

  function rename(id: number, name: string): void {
    setSeats((current) => current.map((seat) => (seat.id === id ? { ...seat, name } : seat)));
  }

  function setLevel(id: number, level: BotLevel): void {
    setSeats((current) => current.map((seat) => (seat.id === id ? { ...seat, level } : seat)));
  }

  function removeSeat(id: number): void {
    setSeats((current) => {
      if (current.length <= DEFAULT_RULES.minPlayers) {
        return current;
      }
      const target = current.find((seat) => seat.id === id);
      if (!target || (mode === 'bots' && !target.bot)) {
        return current;
      }
      return current.filter((seat) => seat.id !== id);
    });
  }

  function addSeat(): void {
    setSeats((current) => {
      if (current.length >= DEFAULT_RULES.maxPlayers) {
        return current;
      }
      const id = nextId.current;
      nextId.current += 1;
      if (mode === 'bots') {
        return [...current, { id, bot: true, name: '', level: 'easy' }];
      }
      return [...current, { id, bot: false, name: t('setup.name', { index: current.length + 1 }), level: 'easy' }];
    });
  }

  function begin(): void {
    const names = seats.map((seat, index) => {
      if (seat.bot) {
        const botNumber = seats.slice(0, index + 1).filter((item) => item.bot).length;
        return t('online.botName', { n: botNumber });
      }
      return seat.name.trim() || t('setup.name', { index: index + 1 });
    });
    const yours = seats.find((seat) => !seat.bot)?.name.trim();
    if (yours) {
      updateSettings({ name: yours });
    }
    const botLevels = seats.filter((seat) => seat.bot).map((seat) => seat.level);
    startGame({
      mode,
      playerCount: seats.length,
      botLevel: botLevels[0] ?? 'easy',
      botLevels,
      names,
      specialCardsEnabled: specials,
    });
    router.replace('/table');
  }

  const canAdd = seats.length < DEFAULT_RULES.maxPlayers;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={mode === 'bots' ? t('mode.bots') : t('mode.pass')}
        backLabel={t('common.back')}
        onBack={() => goBack('/mode')}
      />
      <ScrollView contentContainerStyle={styles.body}>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: specials }}
          onPress={() => setSpecials((value) => !value)}
          style={[styles.specials, specials && styles.specialsOn]}
        >
          <Text style={styles.specialsText}>
            {t('setup.specials')}: {specials ? t('common.on') : t('common.off')}
          </Text>
        </Pressable>
        <View style={styles.grid}>
          {seats.map((seat, index) => {
            const botNumber = seats.slice(0, index + 1).filter((item) => item.bot).length;
            const canRemove = seats.length > DEFAULT_RULES.minPlayers && (mode === 'pass' || seat.bot);
            return (
              <View key={seat.id} style={styles.seat}>
                {seat.bot ? (
                  <Text style={styles.badge} numberOfLines={1}>
                    {t('online.botName', { n: botNumber })}
                  </Text>
                ) : (
                  <TextInput
                    value={seat.name}
                    onChangeText={(text) => rename(seat.id, text)}
                    maxLength={NAME_MAX}
                    style={styles.name}
                    accessibilityLabel={t('setup.name', { index: index + 1 })}
                  />
                )}
                {canRemove ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={seat.bot ? t('online.removeBot') : t('setup.removePlayer')}
                    onPress={() => removeSeat(seat.id)}
                    style={styles.close}
                  >
                    <Text style={styles.closeMark}>×</Text>
                  </Pressable>
                ) : null}
                <Image source={portrait(seat.id)} style={styles.avatar} contentFit="contain" />
                {seat.bot ? (
                  <View style={styles.levelRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('online.easier')}
                      onPress={() => setLevel(seat.id, shiftLevel(seat.level, -1))}
                      style={styles.arrow}
                    >
                      <Text style={styles.arrowText}>‹</Text>
                    </Pressable>
                    <Text style={styles.levelName} numberOfLines={1}>
                      {t(`levels.${seat.level}`)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('online.harder')}
                      onPress={() => setLevel(seat.id, shiftLevel(seat.level, 1))}
                      style={styles.arrow}
                    >
                      <Text style={styles.arrowText}>›</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
          {canAdd ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === 'bots' ? t('online.addBot') : t('setup.addPlayer')}
              onPress={addSeat}
              style={[styles.seat, styles.empty]}
            >
              <Text style={styles.emptyText}>{mode === 'bots' ? t('online.addBot') : t('setup.addPlayer')}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton label={t('setup.start')} onPress={begin} />
      </View>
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
  specials: {
    minHeight: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: colors.felt,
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
    paddingVertical: 8,
    paddingHorizontal: 28,
  },
  name: {
    alignSelf: 'stretch',
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.cream,
    color: colors.ink,
    fontWeight: '800',
    textAlign: 'center',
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
  avatar: {
    width: 72,
    height: 72,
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
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
});
