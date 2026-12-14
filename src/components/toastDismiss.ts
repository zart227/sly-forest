export const ERROR_TOAST_MS = 4000;
export const ERROR_TOAST_DISMISS_PX = 48;
const DISMISS_SPEED = 800;

export function shouldDismissToast(dx: number, dy: number, vx: number, vy: number): boolean {
  'worklet';
  const distance = dx * dx + dy * dy;
  const speed = vx * vx + vy * vy;
  return distance > ERROR_TOAST_DISMISS_PX * ERROR_TOAST_DISMISS_PX || speed > DISMISS_SPEED * DISMISS_SPEED;
}
