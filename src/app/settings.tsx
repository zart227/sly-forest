import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { goBack } from '@/navigation/goBack';
import { NAME_MAX } from '@/online/constants';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const toggle = (key: 'sound' | 'music' | 'haptics' | 'reduceMotion') => {
    settings.update({ [key]: !settings[key] });
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('settings.title')} backLabel={t('common.back')} onBack={() => goBack('/')} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.name')}</Text>
          <Text style={styles.hint}>{t('settings.nameHint')}</Text>
          <TextInput
            value={settings.name}
            onChangeText={(name) => settings.update({ name })}
            maxLength={NAME_MAX}
            style={styles.input}
            accessibilityLabel={t('settings.name')}
          />
        </View>
        {(
          [
            ['sound', settings.sound],
            ['music', settings.music],
            ['haptics', settings.haptics],
            ['motion', settings.reduceMotion],
          ] as const
        ).map(([label, value]) => {
          const name = t(`settings.${label}`);
          const state = value ? t('common.on') : t('common.off');
          return (
            <Pressable
              key={label}
              accessibilityRole="switch"
              accessibilityLabel={`${name}: ${state}`}
              accessibilityState={{ checked: value }}
              onPress={() => toggle(label === 'motion' ? 'reduceMotion' : label)}
              style={styles.row}
            >
              <Text style={styles.rowTitle}>{name}</Text>
              <Text style={[styles.pill, value && styles.pillOn]}>{state}</Text>
            </Pressable>
          );
        })}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.language')}</Text>
          <View style={styles.languages}>
            {(['system', 'ru', 'en'] as const).map((language) => {
              const name =
                language === 'system'
                  ? t('settings.system')
                  : language === 'ru'
                    ? t('settings.russian')
                    : t('settings.english');
              const selected = settings.language === language;
              return (
                <Pressable
                  key={language}
                  accessibilityRole="radio"
                  accessibilityLabel={`${name}${selected ? `, ${t('a11y.selected')}` : ''}`}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => settings.update({ language })}
                  style={[styles.language, selected && styles.languageOn]}
                >
                  <Text style={[styles.languageText, selected && styles.languageTextOn]}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('menu.demo')}
          onPress={() => router.push('/demo')}
          style={styles.row}
        >
          <Text style={styles.rowTitle}>{t('menu.demo')}</Text>
        </Pressable>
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
    gap: 12,
  },
  card: {
    borderRadius: 22,
    backgroundColor: colors.cream,
    padding: 14,
    gap: 8,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  hint: {
    color: colors.felt,
    fontSize: 14,
  },
  input: {
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.ok,
    color: colors.ink,
    fontWeight: '700',
    paddingHorizontal: 12,
  },
  row: {
    minHeight: hitSize,
    borderRadius: 22,
    backgroundColor: colors.cream,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowTitle: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  pill: {
    minHeight: 36,
    minWidth: 64,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.ok,
    color: colors.ink,
    fontWeight: '800',
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pillOn: {
    backgroundColor: colors.ember,
    color: colors.cream,
  },
  languages: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  language: {
    minHeight: hitSize,
    borderRadius: 14,
    backgroundColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  languageOn: {
    backgroundColor: colors.ember,
  },
  languageText: {
    color: colors.ink,
    fontWeight: '800',
  },
  languageTextOn: {
    color: colors.cream,
  },
});
