import { afterEach, describe, expect, it, vi } from 'vitest';
import { random, seeded, setRandomSource } from '../src/core/rng';
import { idlePose, type MiniatureIdleOptions } from '../src/ui/render/miniatureIdle';
import { combinePoses, walkPose, type MiniaturePose } from '../src/ui/render/miniatureAnimation';
import { drawIsoToken, type IsoTokenOptions } from '../src/ui/render/isometric';
import { drawDirectionalMiniature } from '../src/ui/render/directionalMiniatures';
import type { Character } from '../src/engine/types';

// Keep the real token pose/composition path; capture its matrix immediately
// before the painted-body renderer, independent of artwork loading or lighting.
vi.mock('../src/ui/render/directionalMiniatures', () => ({ drawDirectionalMiniature: vi.fn() }));

function transform(pose: MiniaturePose, x: number, y: number): { x: number; y: number } {
  const angle = pose.rotation ?? 0, xx = x * (pose.scaleX ?? 1), yy = y * (pose.scaleY ?? 1);
  return {
    x: xx * Math.cos(angle) - yy * Math.sin(angle) + (pose.offsetX ?? 0),
    y: xx * Math.sin(angle) + yy * Math.cos(angle) + (pose.offsetY ?? 0) - (pose.lift ?? 0),
  };
}

afterEach(() => { setRandomSource(null); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('stationary miniature life', () => {
  it('is deterministic per actor and independent of sampling order or earlier frames', () => {
    const first = idlePose(1275, 'companion:brakka');
    for (let i = 0; i < 50; i++) idlePose(i * 271, `npc:${i}`);
    expect(idlePose(1275, 'companion:brakka')).toEqual(first);
    expect(idlePose(1275, 'companion:brakka')).not.toBe(first);
    expect(idlePose(2275, 'companion:brakka')).not.toEqual(first);
  });

  it('gives nearby actors different breathing and weight-shift phases', () => {
    const ids = ['player', 'companion:brakka', 'companion:vaelis', 'companion:tessa', 'guard:1', 'guard:2'];
    const poses = ids.map(id => idlePose(1800, id));
    expect(new Set(poses.map(pose => pose.scaleY!.toFixed(8))).size).toBe(ids.length);
    expect(new Set(poses.map(pose => pose.rotation!.toFixed(8))).size).toBe(ids.length);
  });

  it('keeps phase sampling finite and tightly bounded, even with very large or negative clocks', () => {
    for (const id of ['player', 'npc:pell', 'companion:ilyra', '']) {
      for (const time of [-1e20, -9001, -1, 0, 100, 1600, 4300, 19000, 1e12, 1e100, Number.MAX_VALUE]) {
        const pose = idlePose(time, id);
        expect(pose.scaleX).toBeGreaterThanOrEqual(.9955); expect(pose.scaleX).toBeLessThanOrEqual(1.0045);
        expect(pose.scaleY).toBeGreaterThanOrEqual(.9875); expect(pose.scaleY).toBeLessThanOrEqual(1.0125);
        expect(Math.abs(pose.rotation!)).toBeLessThanOrEqual(.006);
        for (const value of Object.values(pose)) expect(Number.isFinite(value)).toBe(true);
        expect(pose.offsetX).toBeUndefined(); expect(pose.offsetY).toBeUndefined();
        expect(pose.lift).toBeUndefined(); expect(pose.alpha).toBeUndefined(); expect(pose.glow).toBeUndefined();
      }
    }
  });

  it('keeps the foot origin fixed and both ground contacts below a tenth of a pixel of movement', () => {
    for (let time = 0; time <= 10000; time += 137) {
      const pose = idlePose(time, 'companion:orren');
      expect(transform(pose, 0, 0)).toEqual({ x: 0, y: 0 });
      // Check at the largest ordinary board scale, 80px per tile.
      for (const x of [-.12, .12]) {
        const foot = transform(pose, x, 0);
        expect(Math.hypot(foot.x - x, foot.y) * 80).toBeLessThan(.1);
      }
    }
  });

  it('changes the standing silhouette visibly at ordinary board size without body bobbing', () => {
    for (const height of [60, 70, 80]) {
      const samples = Array.from({ length: 101 }, (_, i) => transform(idlePose(i * 100, 'player'), 0, -height));
      const breathing = Math.max(...samples.map(p => p.y)) - Math.min(...samples.map(p => p.y));
      const sway = Math.max(...samples.map(p => p.x)) - Math.min(...samples.map(p => p.x));
      expect(breathing).toBeGreaterThan(height * .024);
      expect(breathing).toBeLessThanOrEqual(height * .0251);
      expect(sway).toBeLessThan(1);
    }
  });

  it('is absent while walking, acting, down, disabled, subtle/reduced, or instant', () => {
    const suppressed: MiniatureIdleOptions[] = [
      { moving: true }, { acting: true }, { down: true }, { enabled: false },
      { reducedMotion: true }, { instant: true }, { motion: false },
      { motion: 0 }, { motion: .5 }, { motion: .9 }, { motion: -1 }, { motion: NaN }, { motion: Infinity },
    ];
    for (const options of suppressed) for (const time of [0, 1250, 5900]) expect(idlePose(time, 'player', options)).toEqual({});
    expect(idlePose(1250, 'player', { motion: true })).not.toEqual({});
    expect(idlePose(1250, 'player', { motion: 1 })).not.toEqual({});
  });

  it('leaves the existing half-strength reduced-motion walk intact when composing an idle layer', () => {
    const full = walkPose(.5, { x: 1, y: 0 }, { moving: true });
    const calm = walkPose(.5, { x: 1, y: 0 }, { moving: true, reducedMotion: true });
    const idle = idlePose(950, 'player', { moving: true, reducedMotion: true, motion: .5 });
    expect(idle).toEqual({}); expect(calm.lift).toBeGreaterThan(0); expect(calm.lift).toBeCloseTo(full.lift! * .5);
    expect(combinePoses(calm, idle)).toEqual(combinePoses(calm));
  });

  it('uses only supplied time and identity, without mutating inputs or consuming randomness', () => {
    const actor = Object.freeze({ id: 'player:save-1', hp: 18, x: 5, y: 9 });
    const options = Object.freeze({ motion: 1, moving: false, acting: false, down: false });
    const before = JSON.stringify({ actor, options }), expected = seeded(52681);
    setRandomSource(seeded(52681)); expect(random()).toBe(expected());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('Idle presentation must not use randomness'); });
    vi.spyOn(Date, 'now').mockImplementation(() => { throw Error('The caller supplies the render clock'); });
    for (let i = 0; i < 100; i++) idlePose(i * 16.67, actor.id, options);
    expect(JSON.stringify({ actor, options })).toBe(before); expect(random()).toBe(expected());
    for (const time of [undefined, NaN, Infinity, -Infinity]) expect(idlePose(time, actor.id)).toEqual({});
  });
});

type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };
const identity: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function renderToken(options: IsoTokenOptions): { matrix: Matrix; alpha: number; motion: boolean | number | undefined } {
  let matrix = { ...identity };
  const stack: { matrix: Matrix; alpha: number }[] = [];
  const multiply = (a: number, b: number, c: number, d: number, e: number, f: number) => {
    const m = matrix;
    matrix = {
      a: m.a * a + m.c * b, b: m.b * a + m.d * b,
      c: m.a * c + m.c * d, d: m.b * c + m.d * d,
      e: m.a * e + m.c * f + m.e, f: m.b * e + m.d * f + m.f,
    };
  };
  const canvas = {
    globalAlpha: .73,
    save() { stack.push({ matrix: { ...matrix }, alpha: this.globalAlpha }); },
    restore() { const state = stack.pop()!; matrix = state.matrix; this.globalAlpha = state.alpha; },
    translate(x: number, y: number) { multiply(1, 0, 0, 1, x, y); },
    rotate(angle: number) { const cosine = Math.cos(angle), sine = Math.sin(angle); multiply(cosine, sine, -sine, cosine, 0, 0); },
    scale(x: number, y: number) { multiply(x, 0, 0, y, 0, 0); },
    getTransform() { return { ...matrix }; },
    createRadialGradient() { return { addColorStop() {} }; },
    fillRect() {},
  };
  let captured: ReturnType<typeof renderToken> | undefined;
  vi.mocked(drawDirectionalMiniature).mockImplementationOnce((_ctx, _width, _appearance, bodyOptions) => {
    captured = { matrix: { ...matrix }, alpha: canvas.globalAlpha, motion: bodyOptions?.motion };
  });
  drawIsoToken(canvas as unknown as CanvasRenderingContext2D, 200, 180, 72, '#aa9988', '', options);
  expect(captured).toBeDefined(); expect(matrix).toEqual(identity); expect(stack).toEqual([]); expect(canvas.globalAlpha).toBe(.73);
  return captured!;
}

describe('idle integration at the actual board token', () => {
  it('passes changing, identity-specific idle transforms to the painted body at one fixed foot origin', () => {
    const first = renderToken({ npcId: 'pell', time: 0, motion: 1 });
    const later = renderToken({ npcId: 'pell', time: 2200, motion: 1 });
    const otherActor = renderToken({ npcId: 'mira', time: 2200, motion: 1 });
    expect(first.matrix).not.toEqual(later.matrix); expect(later.matrix).not.toEqual(otherActor.matrix);
    for (const sample of [first, later, otherActor]) {
      expect(sample.matrix.e).toBe(200); expect(sample.matrix.f).toBe(180); expect(sample.motion).toBe(1);
    }
  });

  it('does not insert idle into moving, acting, downed, subtle, disabled or Instant token presentations', () => {
    const fallen = { id: 'fallen', kind: 'player', hp: 0, ancestry: 'human', classId: 'fighter',
      portrait: { hue: 20, sigil: '', initials: '', style: 0 } } as Character;
    const suppressed: IsoTokenOptions[] = [
      { gait: { distance: .5, moving: true } }, { action: { kind: 'attack', progress: .4 } },
      { down: true }, { motion: .5 }, { motion: false }, { idle: false }, { character: fallen, down: false },
    ];
    for (const options of suppressed) {
      const first = renderToken({ npcId: 'pell', motion: 1, ...options, time: 0 });
      const later = renderToken({ npcId: 'pell', motion: 1, ...options, time: 2400 });
      expect(first.matrix).toEqual(later.matrix);
      expect(first.matrix).toEqual({ ...identity, e: 200, f: 180 });
    }
    expect(renderToken({ npcId: 'pell', motion: .5, time: 2400 }).motion).toBe(.5);
  });

  it('preserves the caller action/gait pose instead of replacing it with idle or a static body', () => {
    const pose = Object.freeze({ offsetX: .04, lift: .03, rotation: .08, scaleY: .96, alpha: .8 });
    const moving = { npcId: 'pell', motion: .5, gait: { distance: .5, moving: true }, pose };
    const first = renderToken({ ...moving, time: 0 });
    expect(renderToken({ ...moving, time: 1900 })).toEqual(first);
    expect(first.matrix.e).toBeCloseTo(200 + .04 * 72);
    expect(first.matrix.f).toBeCloseTo(180 - .03 * 72);
    expect(first.matrix.b).toBeCloseTo(Math.sin(.08));
    expect(first.matrix.d).toBeCloseTo(Math.cos(.08) * .96);
    expect(first.alpha).toBeCloseTo(.73 * .8); expect(first.motion).toBe(.5);
  });
});
