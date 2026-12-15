import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { avatars, cardImages } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { readValue, storageKeys } from '@/services/storage';
import { useGame } from '@/store/gameStore';
import { colors, hitSize } from '@/theme';

export default function MenuScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const resume = useGame((state) => state.resume);
  const [hasSave, setHasSave] = useState(() => Boolean(readValue(storageKeys.match)));

  useFocusEffect(
    useCallback(() => {
      setHasSave(Boolean(readValue(storageKeys.match)));
    }, []),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.top}>
        <View style={styles.side} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('menu.settings')}
          onPress={() => router.push('/settings')}
          style={styles.gear}
        >
          <Text style={styles.gearMark}>⚙</Text>
        </Pressable>
      </View>
      <View style={styles.hero}>
        <Text style={styles.title} accessibilityRole="header">
          {t('menu.title')}
        </Text>
        <View style={styles.fan}>
          <Image source={cardImages.fox} style={[styles.card, styles.cardLeft]} contentFit="contain" />
          <Image source={avatars.raccoon} style={styles.heroAnimal} contentFit="contain" />
          <Image source={cardImages.owl} style={[styles.card, styles.cardRight]} contentFit="contain" />
        </View>
      </View>
      <View style={styles.actions}>
        {hasSave ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('menu.continue')}
            onPress={() => {
              if (resume()) {
                router.push('/table');
              }
            }}
            style={styles.continue}
          >
            <Text style={styles.continueText}>{t('menu.continue')}</Text>
          </Pressable>
        ) : null}
        <PrimaryButton label={t('menu.play')} onPress={() => router.push('/mode')} />
        <View style={styles.links}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('menu.tutorial')}
            onPress={() => router.push('/tutorial')}
            style={styles.link}
          >
            <Text style={styles.linkText}>{t('menu.tutorial')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('menu.rules')}
            onPress={() => router.push('/rules')}
            style={styles.link}
          >
            <Text style={styles.linkText}>{t('menu.rules')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    paddingHorizontal: 24,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  side: {
    width: hitSize,
  },
  gear: {
    width: hitSize,
    height: hitSize,
    borderRadius: hitSize / 2,
    backgroundColor: colors.felt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearMark: {
    color: colors.cream,
    fontSize: 22,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    color: colors.cream,
    fontSize: 40,
    fontWeight: '800',
    textAlign: 'center',
  },
  fan: {
    height: 180,
    width: 280,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  card: {
    position: 'absolute',
    width: 78,
    height: 112,
    bottom: 8,
  },
  cardLeft: {
    left: 28,
    transform: [{ rotate: '-14deg' }],
  },
  cardRight: {
    right: 28,
    transform: [{ rotate: '14deg' }],
  },
  heroAnimal: {
    width: 120,
    height: 150,
    zIndex: 1,
  },
  actions: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    gap: 12,
  },
  continue: {
    minHeight: hitSize,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  continueText: {
    color: colors.cream,
    fontWeight: '700',
    fontSize: 16,
  },
  links: {
    flexDirection: 'row',
    gap: 12,
  },
  link: {
    flex: 1,
    minHeight: hitSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    color: colors.moss,
    fontWeight: '700',
  },
});
