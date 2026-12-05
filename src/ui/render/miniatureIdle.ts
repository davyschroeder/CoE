import type { MiniaturePose } from './miniatureAnimation';

export interface MiniatureIdleOptions {
  moving?: boolean;
  acting?: boolean;
  down?: boolean;
  reducedMotion?: boolean;
  instant?: boolean;
  /** Existing character articulation scale: optional idle is only shown at full strength. */
  motion?: boolean | number;
  enabled?: boolean;
}

/** Stable identity, never camera position, draw order or the game's random stream. */
function identityHash(actorId: string): number {
  let value = 2166136261;
  for (let i = 0; i < actorId.length; i++) value = Math.imul(value ^ actorId.charCodeAt(i), 16777619);
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

function wave(timeMs: number, periodMs: number, offset: number): number {
  // Reduce the clock before taking a sine, including after a long suspended tab.
  const phase = ((timeMs % periodMs) / periodMs + offset) % 1;
  return Math.sin((phase < 0 ? phase + 1 : phase) * Math.PI * 2);
}

/**
 * Quiet life for a standing miniature, using the caller's millisecond render
 * clock. Scaling and a small weight shift pivot at the feet; no lift or position
 * offset is introduced. This optional layer never substitutes for walking or an
 * action, including the half-strength movement requested by Subtle/device mode.
 */
export function idlePose(timeMs: number | undefined, actorId: string, options: MiniatureIdleOptions = {}): MiniaturePose {
  if (timeMs === undefined || !Number.isFinite(timeMs) || options.enabled === false
    || options.moving || options.acting || options.down || options.reducedMotion || options.instant
    || options.motion === false
    || (typeof options.motion === 'number' && (!Number.isFinite(options.motion) || options.motion < 1))) return {};

  const seed = identityHash(actorId);
  const breathPeriod = 3400 + (seed & 1023) / 1023 * 1200;
  const shiftPeriod = 6400 + ((seed >>> 21) & 2047) / 2047 * 2200;
  const breath = wave(timeMs, breathPeriod, ((seed >>> 10) & 2047) / 2048);
  const shift = wave(timeMs, shiftPeriod, ((seed ^ (seed >>> 7)) >>> 0) / 4294967296);
  return {
    // At 60–80px body height this gives 1.5–2px of breathing over a full cycle.
    scaleX: 1 + breath * .0045,
    scaleY: 1 + breath * .0125,
    rotation: shift * .006,
  };
}
