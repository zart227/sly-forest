import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { animationConfig } from '@/animations/animationConfig';
import { sounds, type SoundName } from '@/assets';
import type { Settings } from '@/store/types';

const players = new Map<SoundName, AudioPlayer>();
let audioModeReady = false;
let musicEnabled = false;

/** На вебе `preload` из expo-audio ничего не возвращает, на телефоне — промис. */
function settle(work: () => Promise<void> | void): void {
  try {
    void Promise.resolve(work()).catch(() => undefined);
  } catch {
    // Звук необязателен: игра должна открываться и без него.
  }
}

function ensureAudioMode(): void {
  if (audioModeReady) {
    return;
  }
  audioModeReady = true;
  settle(() =>
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
    }),
  );
  for (const name of Object.keys(sounds) as SoundName[]) {
    if (name !== 'music') {
      settle(() => preload(sounds[name]));
    }
  }
}

function playerFor(name: SoundName): AudioPlayer | null {
  const existing = players.get(name);
  if (existing) {
    return existing;
  }
  try {
    const created = createAudioPlayer(sounds[name]);
    created.loop = name === 'music';
    created.volume =
      name === 'music' ? animationConfig.audio.musicVolume : animationConfig.audio.effectsVolume;
    players.set(name, created);
    return created;
  } catch {
    return null;
  }
}

export function playSound(name: SoundName, settings: Settings): void {
  if (name === 'music') {
    syncMusic(settings);
    return;
  }
  if (!settings.sound) {
    return;
  }
  ensureAudioMode();
  const clip = playerFor(name);
  if (!clip) {
    return;
  }
  clip
    .seekTo(0)
    .then(() => clip.play())
    .catch(() => undefined);
}

export function syncMusic(settings: Settings): void {
  musicEnabled = settings.music;
  if (!settings.music) {
    players.get('music')?.pause();
    return;
  }
  ensureAudioMode();
  const clip = playerFor('music');
  if (clip && !clip.playing) {
    clip.play();
  }
}

/** Пауза музыки, когда приложение уходит в фон. */
export function suspendAudio(): void {
  players.get('music')?.pause();
}

/** Возврат музыки, если она включена в настройках. */
export function resumeAudio(): void {
  if (!musicEnabled) {
    return;
  }
  const clip = playerFor('music');
  if (clip && !clip.playing) {
    clip.play();
  }
}

export function initFeedback(settings: Settings): void {
  ensureAudioMode();
  syncMusic(settings);
}

export function haptic(kind: 'light' | 'medium' | 'heavy', settings: Settings): void {
  if (!settings.haptics) {
    return;
  }
  const style =
    kind === 'heavy'
      ? Haptics.ImpactFeedbackStyle.Heavy
      : kind === 'medium'
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}
