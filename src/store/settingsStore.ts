import { create } from 'zustand';

import { applyLanguage } from '@/i18n';
import { syncMusic } from '@/services/feedback';
import { readValue, storageKeys, writeValue } from '@/services/storage';
import { defaultSettings, type Settings } from '@/store/types';

type SettingsStore = Settings & {
  update: (patch: Partial<Settings>) => void;
};

function readSettings(): Settings {
  const raw = readValue(storageKeys.settings);
  if (!raw) {
    return defaultSettings;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return defaultSettings;
    }
    return { ...defaultSettings, ...parsed };
  } catch {
    return defaultSettings;
  }
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...readSettings(),
  update: (patch) => {
    const next = { ...get(), ...patch };
    const stored: Settings = {
      sound: next.sound,
      music: next.music,
      haptics: next.haptics,
      language: next.language,
      reduceMotion: next.reduceMotion,
      name: typeof next.name === 'string' ? next.name : '',
    };
    writeValue(storageKeys.settings, JSON.stringify(stored));
    applyLanguage(stored.language);
    syncMusic(stored);
    set(stored);
  },
}));

applyLanguage(useSettings.getState().language);
