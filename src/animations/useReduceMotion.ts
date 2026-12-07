import { useReducedMotion } from 'react-native-reanimated';

import { animationConfig } from '@/animations/animationConfig';
import { useSettings } from '@/store/settingsStore';

export function useMotionScale(): number {
  const system = useReducedMotion();
  const preference = useSettings((state) => state.reduceMotion);
  return system || preference ? animationConfig.reduceMotionScale : 1;
}

export function useEffectsMuted(): boolean {
  const system = useReducedMotion();
  const preference = useSettings((state) => state.reduceMotion);
  return system || preference;
}
