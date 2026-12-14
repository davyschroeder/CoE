import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { random, seeded, setRandomSource } from '../src/core/rng';
import { DIRECTIONAL_SHEETS, MINIATURE_APPEARANCES, resolveMiniatureAppearance } from '../src/ui/render/miniatureAppearance';
import type { DirectionalMiniatureOptions } from '../src/ui/render/directionalMiniatures';

function recordingContext() {
  const calls: { name: string; args: unknown[]; alpha: number }[] = [];
  const initial = { globalAlpha: .37, lineWidth: 4, fillStyle: '#132435', strokeStyle: '#abcdef', lineCap: 'butt', lineJoin: 'miter' };
  const state: Record<string, unknown> = { ...initial }, stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[String(key)];
      return (...args: unknown[]) => {
        calls.push({ name: String(key), args, alpha: Number(target.globalAlpha) });
        for (const arg of args) if (typeof arg === 'number') expect(Number.isFinite(arg)).toBe(true);
        if (key === 'save') stack.push({ ...target });
        if (key === 'restore') {
          const previous = stack.pop(); expect(previous).toBeDefined();
          for (const property of Object.keys(target)) delete target[property];
          Object.assign(target, previous);
        }
      };
    },
    set(target, key, value) { target[String(key)] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, verify: () => { expect(state).toEqual(initial); expect(stack).toEqual([]); } };
}

function images(ready: boolean) {
  const sources: string[] = [];
  class TestImage {
    complete = ready; naturalWidth = ready ? 1774 : 0; naturalHeight = ready ? 887 : 0;
    onload?: () => void; onerror?: () => void;
    set src(value: string) { sources.push(value); if (ready) this.onload?.(); }
  }
  vi.stubGlobal('Image', TestImage);
  return sources;
}

beforeEach(() => { vi.resetModules(); vi.stubGlobal('document', undefined); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); setRandomSource(null); });

describe('eight-view miniature rendering', () => {
  it('maps screen headings to the eight authored compass columns, including wrapped radians', async () => {
    const { directionIndex } = await import('../src/ui/render/directionalMiniatures');
    for (let direction = 0; direction < 8; direction++) {
      const angle = Math.PI / 2 + direction * Math.PI / 4;
      for (const turns of [-3, -1, 0, 1, 4]) {
        expect(directionIndex(angle + turns * Math.PI * 2)).toBe(direction);
        expect(directionIndex(angle + turns * Math.PI * 2 + .38)).toBe(direction);
        expect(directionIndex(angle + turns * Math.PI * 2 - .38)).toBe(direction);
      }
    }
    for (const unknown of [undefined, NaN, Infinity, -Infinity]) expect(directionIndex(unknown)).toBe(0);
  });

  it('samples all fifty-two bodies from thirteen exact static sheets and bounds visible Full-motion preloads to eight more images', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const sources = images(true);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    for (const appearance of Object.values(MINIATURE_APPEARANCES)) for (let direction = 0; direction < 8; direction++) {
      const recorded = recordingContext();
      drawDirectionalMiniature(recorded.ctx, 87.3, appearance, { facing: Math.PI / 2 + direction * Math.PI / 4 });
      const draws = recorded.calls.filter(call => call.name === 'drawImage');
      expect(draws).toHaveLength(1);
      const [, sx, sy, sw, sh] = draws[0].args as [unknown, number, number, number, number];
      expect(sx).toBeGreaterThan(direction * 1774 / 8);
      expect(sx + sw).toBeLessThan((direction + 1) * 1774 / 8);
      expect(sy).toBeGreaterThan(appearance.row * 887 / 4);
      expect(sy + sh).toBeLessThan((appearance.row + 1) * 887 / 4);
      recorded.verify();
    }
    expect(Object.keys(MINIATURE_APPEARANCES)).toHaveLength(52);
    const staticSources = sources.filter(source => source.includes('art/directional/'));
    const animationSources = sources.filter(source => source.includes('art/animation/'));
    expect(staticSources).toHaveLength(13); expect(new Set(staticSources).size).toBe(13);
    expect(staticSources.map(source => source.split('/').at(-1))).toEqual(DIRECTIONAL_SHEETS.map(name => `${name}.webp`));
    for (const source of staticSources) expect(source).toMatch(/art\/directional\/[a-z]+-[abc]\.webp$/);
    expect(animationSources).toHaveLength(8); expect(new Set(animationSources).size).toBe(8);
    expect(sources).toHaveLength(21);
  });

  it('renders a facing-aware body while artwork is loading instead of an old based sprite', async () => {
    const sources = images(false);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    const scenes = [];
    for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const recorded = recordingContext();
      drawDirectionalMiniature(recorded.ctx, 80, MINIATURE_APPEARANCES.knight, { facing });
      expect(recorded.calls.some(call => call.name === 'drawImage')).toBe(false);
      scenes.push(JSON.stringify(recorded.calls)); recorded.verify();
    }
    expect(new Set(scenes).size).toBe(4);
    expect(sources).toHaveLength(2); expect(sources[0]).toContain('art/directional/heroes-a.webp');
    expect(sources[1]).toContain('art/animation/knight.webp');
  });

  it('suppresses local gait, strikes and spell effects completely when motion is disabled', async () => {
    images(true);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    for (const id of ['knight', 'arcanist', 'wolf', 'crawler', 'wraith'] as const) {
      const still = recordingContext(), disabled = recordingContext();
      drawDirectionalMiniature(still.ctx, 96, MINIATURE_APPEARANCES[id], { facing: 0 });
      for (const kind of ['attack', 'cast'] as const) {
        disabled.calls.length = 0;
        drawDirectionalMiniature(disabled.ctx, 96, MINIATURE_APPEARANCES[id], {
          facing: 0, motion: false, gait: { distance: .5, moving: true }, action: { kind, progress: .42 },
        });
        expect(disabled.calls).toEqual(still.calls); disabled.verify();
      }
      still.verify();
    }
  });

  it('keeps translucent hovering bodies in one source layer during travel and casting', async () => {
    images(true);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    const echo = resolveMiniatureAppearance(undefined, '', 'cq_ilyra_coll');
    for (const appearance of [MINIATURE_APPEARANCES.wraith, MINIATURE_APPEARANCES.bellwarden, echo]) {
      const recorded = recordingContext();
      drawDirectionalMiniature(recorded.ctx, 100, appearance, {
        gait: { distance: .5, moving: true }, action: { kind: 'cast', progress: .5 },
      });
      const draws = recorded.calls.filter(call => call.name === 'drawImage');
      expect(draws).toHaveLength(1);
      expect(draws[0].alpha).toBeCloseTo(.37 * (appearance.alpha ?? 1));
      recorded.verify();
    }
  });

  it('restores caller state and produces finite connected-mesh transforms for every heading and body type', async () => {
    images(true);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    for (const id of ['knight', 'arcanist', 'wolf', 'crawler', 'wraith'] as const) for (let direction = 0; direction < 8; direction++) {
      for (const kind of ['attack', 'cast'] as const) {
        const recorded = recordingContext();
        drawDirectionalMiniature(recorded.ctx, 73.7, MINIATURE_APPEARANCES[id], {
          facing: Math.PI / 2 + direction * Math.PI / 4,
          gait: { distance: direction % 2 ? .5 : 1.5, moving: true }, action: { kind, progress: .42 },
        });
        expect(recorded.calls.some(call => call.name === 'drawImage')).toBe(true);
        recorded.verify();
      }
    }
  });

  it('ignores unusable dimensions and keeps frozen presentation inputs and gameplay randomness unchanged', async () => {
    images(true);
    const { drawDirectionalMiniature } = await import('../src/ui/render/directionalMiniatures');
    const recorded = recordingContext();
    for (const width of [0, -1, NaN, Infinity]) drawDirectionalMiniature(recorded.ctx, width, MINIATURE_APPEARANCES.knight);
    expect(recorded.calls).toEqual([]);
    const options: DirectionalMiniatureOptions = Object.freeze({
      facing: 0, gait: Object.freeze({ distance: .5, moving: true }), action: Object.freeze({ kind: 'attack', progress: .4 }),
    });
    const before = JSON.stringify(options), expected = seeded(42817);
    setRandomSource(seeded(42817)); expect(random()).toBe(expected());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('Rendering must not consume randomness'); });
    drawDirectionalMiniature(recorded.ctx, 92, MINIATURE_APPEARANCES.knight, options);
    expect(JSON.stringify(options)).toBe(before); expect(random()).toBe(expected()); recorded.verify();
  });
});
