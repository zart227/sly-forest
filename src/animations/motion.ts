import { animationConfig } from '@/animations/animationConfig';

/** Длительность с учётом множителя «уменьшить анимации». Никогда не ноль. */
export function scaleDuration(ms: number, scale: number): number {
  return Math.max(1, Math.round(ms * scale));
}

/**
 * Сторона квадратной ячейки спрайта, при которой картинка ложится на карту.
 * В ячейке листа карта занимает 265×398, поэтому сторона = высота карты × 512 / 398.
 */
export function overlaySize(cardHeight: number): number {
  const { cell, cardHeight: reference } = animationConfig.sprites;
  return Math.max(1, Math.round((cardHeight * cell) / reference));
}
