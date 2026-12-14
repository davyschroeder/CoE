import type { MiniatureAction } from './miniatureAnimation';

/** Exact cosmetic identities; names, classes, actor IDs and game state never select an atlas. */
export const PAINTED_ANIMATION_BODIES = Object.freeze([
  'knight', 'arcanist', 'wayfarer', 'veilborn', 'stoneguard', 'ashkin', 'warden', 'lightbearer',
  'brakka', 'vaelis', 'orren', 'tessa', 'kael', 'seris', 'nima', 'ilyra', 'varek', 'korr',
] as const);
export type PaintedAnimationBody = (typeof PAINTED_ANIMATION_BODIES)[number];

/** Every body has eight compass columns and these six independently painted rows. */
export const PAINTED_ANIMATION_POSES = Object.freeze([
  'walkA', 'walkB', 'attackWindup', 'attackImpact', 'castGather', 'castRelease',
] as const);
export type PaintedAnimationRow = 0 | 1 | 2 | 3 | 4 | 5;
export const PAINTED_ANIMATION_LAYOUT = Object.freeze({ columns: 8, rows: 6, anchorX: .5, anchorY: .88 });

export interface PaintedAnimationInput {
  readonly motion?: boolean | number;
  readonly gait?: { readonly distance: number; readonly moving: boolean };
  readonly action?: { readonly kind: MiniatureAction; readonly progress: number };
}
export interface PaintedFrameWeight { readonly row: PaintedAnimationRow; readonly weight: 1; }
export interface PaintedAnimationSample {
  readonly kind: 'walk' | 'attack' | 'cast';
  /** Existing, identically anchored idle view forms the short passing / recovery pose. */
  readonly neutral: 0 | 1;
  readonly frames: readonly [] | readonly [PaintedFrameWeight];
}

const bodies: ReadonlySet<string> = new Set(PAINTED_ANIMATION_BODIES);
const clamp01 = (value: number): number => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

export function hasPaintedAnimation(body: string): body is PaintedAnimationBody { return bodies.has(body); }

/** Subtle/device-reduced keeps the existing half-size connected rig; Instant draws no action frames. */
export function fullPaintedMotion(motion?: boolean | number): boolean {
  return motion !== false && (typeof motion !== 'number' || !Number.isFinite(motion) || motion >= 1);
}

function actionSample(kind: 'attack' | 'cast', p: number): PaintedAnimationSample {
  const first: PaintedAnimationRow = kind === 'attack' ? 2 : 4;
  const second: PaintedAnimationRow = kind === 'attack' ? 3 : 5;
  // Hold a single crisp drawing. Existing bob/lean/lunge gives continuous
  // placement; blending unrelated silhouettes produced double heads and arms.
  // Impact drawings are already held at the unchanged .42/.70 queue marks.
  const release = kind === 'attack' ? .33 : .60;
  const settle = kind === 'attack' ? .88 : .91;
  if (p < .06 || p >= settle) return { kind, neutral: 1, frames: [] };
  return { kind, neutral: 0, frames: [{ row: p < release ? first : second, weight: 1 }] };
}

/**
 * Read-only sampling of the screen's existing distance/action progress. No wall
 * clock, random source, actor cache or logical position participates in a pose.
 * At both ends an action has exactly the same neutral silhouette as idle.
 */
export function samplePaintedAnimation(input: PaintedAnimationInput = {}): PaintedAnimationSample | null {
  if (!fullPaintedMotion(input.motion)) return null;
  if (input.action) {
    const { kind, progress } = input.action;
    if (kind !== 'attack' && kind !== 'cast') return null;
    return actionSample(kind, clamp01(progress));
  }
  if (!input.gait?.moving || !Number.isFinite(input.gait.distance)) return null;
  const distance = Math.max(0, input.gait.distance) % 2;
  const row: PaintedAnimationRow = distance < 1 ? 0 : 1;
  // Canonical precision prevents floating-point accumulation making the same
  // contact boundary choose differently after another whole two-tile cycle.
  const phase = Math.round(distance % 1 * 1e9) / 1e9;
  // Contacts alternate over two travelled tiles. The original idle drawing is
  // the brief passing pose. Never blend complete bodies into ghost silhouettes.
  return phase < .10 || phase >= .90 ? { kind: 'walk', neutral: 1, frames: [] }
    : { kind: 'walk', neutral: 0, frames: [{ row, weight: 1 }] };
}
