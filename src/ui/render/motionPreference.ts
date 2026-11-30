/**
 * How much the figures move. Settings → Display → "Character animation":
 *  - Follow device (default): full movement, or calm movement when the device asks for reduced motion;
 *  - Full: always full movement (for phones where "reduce motion" / "remove animations" is on without the
 *    player wanting it — battery saver turns it on on many phones);
 *  - Subtle: always calm movement.
 * Calm movement keeps the figures stepping and acting at a smaller size; it never freezes them, so the
 * board still shows who walks and who attacks.
 */
import { settings } from '../../core/settings';

/** Size of calm movement relative to full movement. */
export const SUBTLE_MOTION_SCALE = 0.5;

export function deviceReducesMotion(): boolean {
  try { return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/** True when the figures should move calmly. */
export function reducedMotion(): boolean {
  const choice = settings().animation;
  if (choice === 'full') return false;
  if (choice === 'subtle') return true;
  return deviceReducesMotion();
}

/** Scale for walking and action articulation: 1 for full movement, SUBTLE_MOTION_SCALE for calm movement. */
export function motionScale(): number {
  return reducedMotion() ? SUBTLE_MOTION_SCALE : 1;
}
