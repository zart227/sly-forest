import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettings();
  const toggle = (key: 'sound' | 'music' | 'haptics' | 'reduceMotion') => {
    settings.update({ [key]: !settings[key] });
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('settings.title')}</Text>
      {(
        [
          ['sound', settings.sound],
          ['music', settings.music],
          ['haptics', settings.haptics],
          ['motion', settings.reduceMotion],
        ] as const
      ).map(([label, value]) => (
        <Pressable
          key={label}
          accessibilityRole="switch"
          accessibilityState={{ checked: value }}
          onPress={() => toggle(label === 'motion' ? 'reduceMotion' : label)}
          style={[styles.row, value && styles.on]}
        >
          <Text style={styles.text}>
            {t(`settings.${label}`)}: {value ? t('common.on') : t('common.off')}
          </Text>
        </Pressable>
      ))}
      <Text style={styles.label}>{t('settings.language')}</Text>
      {(['system', 'ru', 'en'] as const).map((language) => (
        <Pressable
          key={language}
          accessibilityRole="button"
          onPress={() => settings.update({ language })}
          style={[styles.row, settings.language === language && styles.on]}
        >
          <Text style={styles.text}>
            {language === 'system'
              ? t('settings.system')
              : language === 'ru'
                ? t('settings.russian')
                : t('settings.english')}
          </Text>
        </Pressable>
      ))}
      <PrimaryButton label={t('common.back')} onPress={() => router.back()} />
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
