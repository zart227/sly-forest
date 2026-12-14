import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import type { BotLevel } from '@/engine';
import { goBack } from '@/navigation/goBack';
import { useGame } from '@/store/gameStore';
import type { MatchMode } from '@/store/types';
import { colors, hitSize } from '@/theme';

const levels: BotLevel[] = ['easy', 'medium', 'hard'];

export default function SetupScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: MatchMode = params.mode === 'pass' ? 'pass' : 'bots';
  const startGame = useGame((state) => state.startGame);
  const [playerCount, setPlayerCount] = useState(3);
  const [botLevel, setBotLevel] = useState<BotLevel>('easy');
  const [specials, setSpecials] = useState(false);
  const [names, setNames] = useState(() =>
    Array.from({ length: 6 }, (_, index) => (index === 0 ? t('setup.you') : t('setup.name', { index: index + 1 }))),
  );

  const visibleNames = useMemo(() => names.slice(0, playerCount), [names, playerCount]);

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('setup.title')}</Text>
      <Text style={styles.label}>{t('setup.players')}: {playerCount}</Text>
      <View style={styles.row}>
        {[2, 3, 4, 5, 6].map((count) => (
          <Pressable
            key={count}
            accessibilityRole="button"
            accessibilityLabel={String(count)}
            onPress={() => setPlayerCount(count)}
            style={[styles.chip, playerCount === count && styles.chipOn]}
          >
            <Text style={styles.chipText}>{count}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'bots' ? (
        <>
          <Text style={styles.label}>{t('setup.level')}</Text>
          <View style={styles.row}>
            {levels.map((level) => (
              <Pressable
                key={level}
                accessibilityRole="button"
                accessibilityLabel={t(`levels.${level}`)}
                onPress={() => setBotLevel(level)}
                style={[styles.chip, botLevel === level && styles.chipOn]}
              >
                <Text style={styles.chipText}>{t(`levels.${level}`)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: specials }}
        onPress={() => setSpecials((value) => !value)}
        style={[styles.chip, specials && styles.chipOn]}
      >
        <Text style={styles.chipText}>
          {t('setup.specials')}: {specials ? t('common.on') : t('common.off')}
        </Text>
      </Pressable>
      {visibleNames.map((name, index) => (
        <TextInput
          key={`name-${index}`}
          value={name}
          onChangeText={(text) =>
            setNames((current) => current.map((item, itemIndex) => (itemIndex === index ? text : item)))
          }
          style={styles.input}
          accessibilityLabel={t('setup.name', { index: index + 1 })}
        />
      ))}
      <PrimaryButton
        label={t('setup.start')}
        onPress={() => {
          startGame({
            mode,
            playerCount,
            botLevel,
            specialCardsEnabled: specials,
            names: visibleNames,
          });
          router.replace('/table');
        }}
      />
      <PrimaryButton label={t('common.back')} onPress={() => goBack('/mode')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    padding: 24,
    gap: 10,
    justifyContent: 'center',
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  label: {
    color: colors.moss,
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
  input: {
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.cream,
    color: colors.ink,
    paddingHorizontal: 12,
  },
});
