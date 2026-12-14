import { afterEach, describe, expect, it, vi } from 'vitest';
import { random, seeded, setRandomSource } from '../src/core/rng';
import {
  hasPaintedAnimation, PAINTED_ANIMATION_BODIES, PAINTED_ANIMATION_LAYOUT, PAINTED_ANIMATION_POSES,
  samplePaintedAnimation, type PaintedAnimationInput, type PaintedAnimationSample,
} from '../src/ui/render/paintedAnimation';

const weights = (sample: PaintedAnimationSample | null) => {
  expect(sample).not.toBeNull();
  const out = [sample!.neutral, 0, 0, 0, 0, 0, 0];
  for (const frame of sample!.frames) out[frame.row + 1] = frame.weight;
  expect(out.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  for (const weight of out) { expect(Number.isFinite(weight)).toBe(true); expect(weight).toBeGreaterThanOrEqual(0); expect(weight).toBeLessThanOrEqual(1); }
  expect(out.every(weight => weight === 0 || weight === 1)).toBe(true);
  expect(out.filter(weight => weight === 1)).toHaveLength(1);
  return out;
};
const action = (kind: 'attack' | 'cast', progress: number) => samplePaintedAnimation({ action: { kind, progress } });

afterEach(() => { setRandomSource(null); vi.restoreAllMocks(); });

describe('independently painted miniature frame selection', () => {
  it('covers exactly eight cosmetic player bodies and ten distinct companions in the agreed 8×6 contract', () => {
    expect(PAINTED_ANIMATION_BODIES).toEqual([
      'knight', 'arcanist', 'wayfarer', 'veilborn', 'stoneguard', 'ashkin', 'warden', 'lightbearer',
      'brakka', 'vaelis', 'orren', 'tessa', 'kael', 'seris', 'nima', 'ilyra', 'varek', 'korr',
    ]);
    expect(new Set(PAINTED_ANIMATION_BODIES).size).toBe(18);
    expect(PAINTED_ANIMATION_LAYOUT).toEqual({ columns: 8, rows: 6, anchorX: .5, anchorY: .88 });
    expect(PAINTED_ANIMATION_POSES).toEqual(['walkA', 'walkB', 'attackWindup', 'attackImpact', 'castGather', 'castRelease']);
    for (const id of PAINTED_ANIMATION_BODIES) expect(hasPaintedAnimation(id)).toBe(true);
    for (const id of ['Knight', 'player', 'comp:kael', 'npc-cole', '__proto__', '../knight']) expect(hasPaintedAnimation(id)).toBe(false);
  });

  it('alternates true contacts over the existing travelled distance and returns through a passing pose without a hard loop jump', () => {
    const gait = (distance: number) => samplePaintedAnimation({ gait: { distance, moving: true } });
    expect(weights(gait(0))).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(weights(gait(.5))).toEqual([0, 1, 0, 0, 0, 0, 0]);
    expect(weights(gait(1))).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(weights(gait(1.5))).toEqual([0, 0, 1, 0, 0, 0, 0]);
    expect(weights(gait(2))).toEqual(weights(gait(0)));
    for (const distance of [.01, .1, .2, .5, .9, .99, 1, 1.1, 1.9, 2]) {
      const current = weights(gait(distance)), repeated = weights(gait(distance + 6));
      for (let i = 0; i < current.length; i++) expect(repeated[i]).toBeCloseTo(current[i], 12);
    }
    for (const boundary of [0, 1, 2, 3]) for (const nearby of [boundary - 1e-7, boundary, boundary + 1e-7]) {
      expect(weights(gait(nearby))[0]).toBeCloseTo(1, 10);
    }
    expect(samplePaintedAnimation({ gait: { distance: .5, moving: false } })).toBeNull();
  });

  it('puts attack preparation before the existing .42 impact mark and recovers exactly once', () => {
    expect(weights(action('attack', 0))).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(weights(action('attack', .12))).toEqual([0, 0, 0, 1, 0, 0, 0]);
    expect(weights(action('attack', .24))).toEqual([0, 0, 0, 1, 0, 0, 0]);
    expect(weights(action('attack', .329999))).toEqual([0, 0, 0, 1, 0, 0, 0]);
    expect(weights(action('attack', .33))).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(weights(action('attack', .42))).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(weights(action('attack', .76))).toEqual([0, 0, 0, 0, 1, 0, 0]);
    const recovery = [.76, .8, .9, .99, 1, 1.2].map(p => weights(action('attack', p)));
    for (let i = 1; i < recovery.length; i++) expect(recovery[i][0]).toBeGreaterThanOrEqual(recovery[i - 1][0]);
    expect(recovery.at(-1)).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it('gathers and releases a separate casting drawing at the existing .70 spell mark, then holds no residual frame', () => {
    expect(weights(action('cast', .12))).toEqual([0, 0, 0, 0, 0, 1, 0]);
    expect(weights(action('cast', .50))).toEqual([0, 0, 0, 0, 0, 1, 0]);
    expect(weights(action('cast', .599999))).toEqual([0, 0, 0, 0, 0, 1, 0]);
    expect(weights(action('cast', .60))).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(weights(action('cast', .70))).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(weights(action('cast', .82))).toEqual([0, 0, 0, 0, 0, 0, 1]);
    for (const progress of [1, 1.00001, 2, 100]) expect(weights(action('cast', progress))).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(weights(action('cast', .9))).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(weights(action('cast', .91))).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it('never lets gait replace an active action and leaves hit, dodge and fall to their original pose layer', () => {
    for (const kind of ['attack', 'cast'] as const) {
      const input = { gait: { distance: .5, moving: true }, action: { kind, progress: .5 } };
      expect(samplePaintedAnimation(input)).toEqual(action(kind, .5));
    }
    for (const kind of ['hit', 'dodge', 'fall'] as const) {
      expect(samplePaintedAnimation({ gait: { distance: .5, moving: true }, action: { kind, progress: .5 } })).toBeNull();
    }
  });

  it('keeps Instant completely static and routes all partial motion strengths to the existing calm rig', () => {
    for (const motion of [false, 0, -.5, .25, .5, .999]) {
      expect(samplePaintedAnimation({ motion, gait: { distance: .5, moving: true } })).toBeNull();
      expect(samplePaintedAnimation({ motion, action: { kind: 'attack', progress: .42 } })).toBeNull();
      expect(samplePaintedAnimation({ motion, action: { kind: 'cast', progress: .7 } })).toBeNull();
    }
    for (const motion of [undefined, true, 1, 2]) {
      expect(weights(samplePaintedAnimation({ motion, gait: { distance: .5, moving: true } }))[1]).toBe(1);
    }
  });

  it('normalizes malformed progress and switches crisply through preparation, impact and one neutral recovery without ghost blends', () => {
    for (const distance of [NaN, Infinity, -Infinity]) expect(samplePaintedAnimation({ gait: { distance, moving: true } })).toBeNull();
    for (const kind of ['attack', 'cast'] as const) {
      for (const progress of [-1, NaN, Infinity, -Infinity]) expect(weights(action(kind, progress))).toEqual([1, 0, 0, 0, 0, 0, 0]);
      const poses: number[] = [];
      for (let progress = 0; progress <= 100; progress++) {
        const index = weights(action(kind, progress / 100)).indexOf(1);
        if (poses.at(-1) !== index) poses.push(index);
      }
      expect(poses).toEqual(kind === 'attack' ? [0, 3, 4, 0] : [0, 5, 6, 0]);
    }
  });

  it('samples frozen actions repeatedly without altering inputs, consulting clocks, or consuming game randomness', () => {
    const input: PaintedAnimationInput = Object.freeze({ motion: 1,
      gait: Object.freeze({ distance: .55, moving: true }), action: Object.freeze({ kind: 'attack', progress: .33 }),
    });
    const before = JSON.stringify(input), expected = seeded(1539);
    setRandomSource(seeded(1539)); expect(random()).toBe(expected());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('Rendering must not consume randomness'); });
    vi.spyOn(performance, 'now').mockImplementation(() => { throw Error('Pose selection must use the existing action clock'); });
    const first = samplePaintedAnimation(input);
    for (let i = 0; i < 20; i++) expect(samplePaintedAnimation(input)).toEqual(first);
    expect(JSON.stringify(input)).toBe(before); expect(random()).toBe(expected());
  });
});
