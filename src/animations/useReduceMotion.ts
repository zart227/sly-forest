import { useReducedMotion } from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { useSettings } from '@/store/settingsStore';

/** Системная настройка «уменьшить движение» или такая же настройка приложения. */
export function useReduceMotionEnabled(): boolean {
  const system = useReducedMotion();
  const preference = useSettings((state) => state.reduceMotion);
  return system || preference;
}

/** Множитель длительности анимаций: 0.3 при уменьшенном движении, иначе 1. */
export function useMotionScale(): number {
  return useReduceMotionEnabled() ? animationConfig.reduceMotionScale : 1;
}

/** Разрешены ли тряска, конфетти и полёты. */
export function useFxEnabled(): boolean {
  return !useReduceMotionEnabled();
}
