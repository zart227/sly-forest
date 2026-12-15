import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cardImages, specialImages } from '@/assets';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

export default function RulesScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('rules.title')} backLabel={t('common.back')} onBack={() => goBack('/')} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <Text style={styles.copy}>{t('rules.body')}</Text>
        </View>
        <View style={styles.grid}>
          {Object.entries(cardImages).map(([name, source]) => (
            <View key={name} style={styles.tile}>
              <Image
                source={source}
                style={styles.cardImage}
                contentFit="contain"
                accessibilityLabel={t(`animals.${name}`)}
              />
              <Text style={styles.caption}>{t(`animals.${name}`)}</Text>
            </View>
          ))}
          {Object.entries(specialImages).map(([name, source]) => (
            <View key={name} style={styles.tile}>
              <Image
                source={source}
                style={styles.cardImage}
                contentFit="contain"
                accessibilityLabel={t(`specials.${name}`)}
              />
              <Text style={styles.caption}>{t(`specials.${name}`)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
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
  card: {
    borderRadius: 22,
    backgroundColor: colors.cream,
    padding: 16,
  },
  copy: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 24,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tile: {
    width: '30%',
    borderRadius: 18,
    backgroundColor: colors.cream,
    alignItems: 'center',
    gap: 6,
    padding: 8,
  },
  cardImage: {
    width: '100%',
    aspectRatio: 2 / 3,
  },
  caption: {
    color: colors.ink,
    fontWeight: '800',
    textAlign: 'center',
  },
});
