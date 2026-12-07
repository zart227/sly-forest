import { getLocales } from 'expo-localization';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/i18n/en.json';
import ru from '@/i18n/ru.json';

export function deviceLanguage(): 'ru' | 'en' {
  return getLocales()[0]?.languageCode === 'ru' ? 'ru' : 'en';
}

void i18next.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ru: { translation: ru },
  },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export function applyLanguage(language: 'system' | 'ru' | 'en'): void {
  void i18next.changeLanguage(language === 'system' ? deviceLanguage() : language);
}

export const i18n = i18next;
