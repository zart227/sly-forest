import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettings();
  const toggle = (key: 'sound' | 'music' | 'haptics' | 'reduceMotion') => {
    settings.update({ [key]: !settings[key] });
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        {t('settings.title')}
      </Text>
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
            style={[styles.row, value && styles.on]}
          >
            <Text style={styles.text}>
              {name}: {state}
            </Text>
          </Pressable>
        );
      })}
      <Text style={styles.label}>{t('settings.language')}</Text>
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
            style={[styles.row, selected && styles.on]}
          >
            <Text style={styles.text}>
              {selected ? '✓ ' : ''}
              {name}
            </Text>
          </Pressable>
        );
      })}
      <PrimaryButton label={t('menu.demo')} onPress={() => router.push('/demo')} />
      <PrimaryButton label={t('common.back')} onPress={() => goBack('/')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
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
    marginTop: 8,
  },
  row: {
    minHeight: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  on: {
    backgroundColor: colors.ember,
    borderColor: colors.ember,
  },
  text: {
    color: colors.cream,
    fontWeight: '600',
  },
});
