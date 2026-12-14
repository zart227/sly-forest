import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cardImages } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { colors } from '@/theme';

export default function RulesScreen() {
  const { t } = useTranslation();
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title}>{t('rules.title')}</Text>
      <Text style={styles.body}>{t('rules.body')}</Text>
      <View style={styles.row}>
        {Object.entries(cardImages).map(([name, source]) => (
          <Image key={name} source={source} style={styles.card} contentFit="cover" />
        ))}
      </View>
      <PrimaryButton label={t('common.back')} onPress={() => goBack('/')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    backgroundColor: colors.feltDeep,
    padding: 24,
    gap: 16,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  body: {
    color: colors.moss,
    fontSize: 16,
    lineHeight: 24,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    width: 54,
    height: 81,
    borderRadius: 8,
  },
});
