import { createAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { sounds, type SoundName } from '@/assets';
import type { Settings } from '@/store/types';

type Clip = {
  play: () => void;
  pause: () => void;
  seekTo?: (seconds: number) => Promise<void> | void;
  loop?: boolean;
  remove?: () => void;
};

const clips = new Map<SoundName, Clip>();
let music: Clip | null = null;

function createClip(name: SoundName): Clip | null {
  try {
    return createAudioPlayer(sounds[name]) as Clip;
  } catch {
    return null;
  }
}

export function playSound(name: SoundName, settings: Settings): void {
  const allowed = name === 'music' ? settings.music : settings.sound;
  if (!allowed) {
    return;
  }
  const existing = clips.get(name) ?? createClip(name);
  if (!existing) {
    return;
  }
  clips.set(name, existing);
  void existing.seekTo?.(0);
  existing.play();
}

export function syncMusic(settings: Settings): void {
  if (!settings.music) {
    music?.pause();
    return;
  }
  music = music ?? createClip('music');
  if (!music) {
    return;
  }
  music.loop = true;
  music.play();
}

export function haptic(kind: 'light' | 'heavy', settings: Settings): void {
  if (!settings.haptics) {
    return;
  }
  const style = kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}
