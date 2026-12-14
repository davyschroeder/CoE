import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAINTED_ANIMATION_BODIES } from '../src/ui/render/paintedAnimation';

interface Call { name: string; args: unknown[]; alpha: number; mode: string; }
function recordingContext(alpha = .37) {
  const calls: Call[] = [];
  const initial = { globalAlpha: alpha, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, fillStyle: '#132435' };
  const state: Record<string, unknown> = { ...initial }, stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[String(key)];
      return (...args: unknown[]) => {
        calls.push({ name: String(key), args, alpha: Number(target.globalAlpha), mode: String(target.globalCompositeOperation) });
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
  return { ctx, calls, state, verify: () => { expect(state).toEqual(initial); expect(stack).toEqual([]); } };
}

function testImages(ready = true, width = 256, height = 192) {
  const images: TestImage[] = [], sources: string[] = [];
  class TestImage {
    complete = ready; naturalWidth = ready ? width : 0; naturalHeight = ready ? height : 0;
    onload: (() => void) | null = null; onerror: (() => void) | null = null;
    decoding = ''; dataset: Record<string, string> = {}; value = '';
    constructor() { images.push(this); }
    set src(value: string) { this.value = value; sources.push(value); if (ready) this.onload?.(); }
    get src() { return this.value; }
    load() { this.complete = true; this.naturalWidth = width; this.naturalHeight = height; this.onload?.(); }
  }
  vi.stubGlobal('Image', TestImage);
  return { images, sources };
}

function atlasPixels(width = 256, height = 192, missing = -1): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const cellW = width / 8, cellH = height / 6;
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
    if (row * 8 + col === missing) continue;
    const top = row < 2 ? .18 : row === 2 ? .06 : .28;
    for (let y = Math.ceil((row + top) * cellH); y < (row + .89) * cellH; y++) {
      for (let x = Math.ceil((col + .30) * cellW); x < (col + .70) * cellW; x++) {
        const index = (y * width + x) * 4;
        pixels[index] = 110; pixels[index + 1] = 90; pixels[index + 2] = 70; pixels[index + 3] = 255;
      }
    }
  }
  return pixels;
}

function testCanvasDocument(missing = -1) {
  const surfaces: { canvas: { width: number; height: number; dataset: Record<string, string> }; record: ReturnType<typeof recordingContext> }[] = [];
  vi.stubGlobal('document', { createElement: (tag: string) => {
    expect(tag).toBe('canvas');
    const record = recordingContext(1);
    const canvas = { width: 0, height: 0, dataset: {} as Record<string, string>, getContext: () => record.ctx };
    record.state.getImageData = () => ({ data: atlasPixels(canvas.width, canvas.height, missing) });
    surfaces.push({ canvas, record });
    return canvas;
  } });
  return surfaces;
}

beforeEach(() => { vi.resetModules(); vi.stubGlobal('document', undefined); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('painted animation atlas rendering and fallback', () => {
  it('samples all six painted rows in all eight compass directions without a per-pose scale or foot-anchor change', async () => {
    testImages();
    const { drawPaintedAnimation } = await import('../src/ui/render/paintedAnimationAtlas');
    const cases = [
      { gait: { distance: .5, moving: true } }, { gait: { distance: 1.5, moving: true } },
      { action: { kind: 'attack' as const, progress: .2 } }, { action: { kind: 'attack' as const, progress: .5 } },
      { action: { kind: 'cast' as const, progress: .3 } }, { action: { kind: 'cast' as const, progress: .75 } },
    ];
    let destination: unknown[] | undefined;
    for (let row = 0; row < cases.length; row++) for (let direction = 0; direction < 8; direction++) {
      const recorded = recordingContext();
      expect(drawPaintedAnimation(recorded.ctx, 94.7, 'knight', direction, cases[row], () => { throw Error('A full contact should not use idle art'); })).toBe(true);
      const draws = recorded.calls.filter(call => call.name === 'drawImage'); expect(draws).toHaveLength(1);
      expect(draws[0].args.slice(1, 5)).toEqual([direction * 32 + .5, row * 32 + .5, 31, 31]);
      destination ??= draws[0].args.slice(5); expect(draws[0].args.slice(5)).toEqual(destination);
      const image = draws[0].args[0] as HTMLImageElement;
      expect(image.dataset.coaPaintedBody).toBe('knight'); expect(image.dataset.coaPaintedFrames).toBe(String(row));
      expect(image.dataset.coaPaintedDirection).toBe(String(direction)); expect(image.dataset.coaPaintedWeights).toBe('1.00000');
      recorded.verify();
    }
  });

  it('uses the walking reference height for the whole sheet, not raised weapons or a crouched attack', async () => {
    const { measurePaintedAtlas } = await import('../src/ui/render/paintedAnimationAtlas');
    const pixels = atlasPixels(), before = pixels.slice();
    const metrics = measurePaintedAtlas(256, 192, pixels)!;
    expect(metrics.frames).toHaveLength(48); expect(metrics.frames.every(frame => frame.valid)).toBe(true);
    expect(metrics.bodyFraction).toBeCloseTo(23 / 31); expect(metrics.anchorY).toBeCloseTo(28.5 / 31);
    expect(metrics.anchorX).toBeCloseTo(16 / 31); expect(pixels).toEqual(before);
    const fractional = measurePaintedAtlas(1254, 940)!.frames[47];
    expect(fractional.x).toBeCloseTo(1097.75, 10); expect(fractional.y).toBeCloseTo(783.8333333333334, 10);
    for (const [width, height] of [[0, 0], [127, 96], [256, 95], [Infinity, 192], [256.5, 192]]) expect(measurePaintedAtlas(width, height)).toBeNull();
    expect(measurePaintedAtlas(256, 192, new Uint8ClampedArray(3))).toBeNull();
    expect(measurePaintedAtlas(256, 192, new Uint8ClampedArray(256 * 192 * 4))).toBeNull();
  });

  it('draws one crisp complete silhouette at transition phases, preserving caller alpha and honest drawImage evidence', async () => {
    testImages(); const surfaces = testCanvasDocument();
    const { drawPaintedAnimation } = await import('../src/ui/render/paintedAnimationAtlas');
    const recorded = recordingContext(), neutralSource = {} as CanvasImageSource;
    for (const input of [{ gait: { distance: .1, moving: true } }, { action: { kind: 'attack' as const, progress: .33 } },
      { action: { kind: 'cast' as const, progress: .60 } }]) {
      recorded.calls.length = 0;
      expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, input, () => { throw Error('A contact has exactly one painted source'); })).toBe(true);
      const output = recorded.calls.filter(call => call.name === 'drawImage'); expect(output).toHaveLength(1);
      expect(output[0].alpha).toBe(.37); expect(output[0].mode).toBe('source-over');
      expect((output[0].args[0] as HTMLImageElement).dataset).toMatchObject({ coaPaintedBody: 'knight', coaPaintedLayout: '8x6',
        coaPaintedWeights: '1.00000', coaPaintedNeutral: '0.00000', coaPaintedDirection: '0' });
    }
    // Only the one temporary pixel-analysis canvas exists. No animated blend surface is allocated.
    expect(surfaces).toHaveLength(1); recorded.calls.length = 0;
    expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, { gait: { distance: 1, moving: true } }, (ctx, height) => {
      expect(height).toBe(80); ctx.drawImage(neutralSource, -50, -80, 100, 80);
    })).toBe(true);
    const neutralDraw = recorded.calls.filter(call => call.name === 'drawImage'); expect(neutralDraw).toHaveLength(1);
    expect(neutralDraw[0].args[0]).toBe(neutralSource); expect(neutralDraw[0].alpha).toBe(.37);
    recorded.verify();
  });

  it('falls back for loading, failed, empty-cell and unsupported art without blank, partly transparent draws or repeated error requests', async () => {
    const { images, sources } = testImages(false);
    const { drawPaintedAnimation, paintedAnimationStatus } = await import('../src/ui/render/paintedAnimationAtlas');
    const recorded = recordingContext(), input = { gait: { distance: .5, moving: true } };
    for (let i = 0; i < 10; i++) expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, input, () => {})).toBe(false);
    expect(paintedAnimationStatus('knight')).toBe('loading'); expect(sources).toHaveLength(1); expect(recorded.calls).toEqual([]);
    images[0].onerror!(); expect(paintedAnimationStatus('knight')).toBe('failed');
    for (let i = 0; i < 10; i++) expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, input, () => {})).toBe(false);
    expect(sources).toHaveLength(1); expect(recorded.calls).toEqual([]);
    for (const id of ['npc-cole', '__proto__', '../knight']) {
      expect(drawPaintedAnimation(recorded.ctx, 80, id, 0, input, () => {})).toBe(false);
      expect(paintedAnimationStatus(id)).toBe('unsupported');
    }
    expect(sources).toHaveLength(1); recorded.verify();

    vi.resetModules(); testImages(); testCanvasDocument(3 * 8 + 2);
    const atlas = await import('../src/ui/render/paintedAnimationAtlas');
    expect(atlas.drawPaintedAnimation(recorded.ctx, 80, 'knight', 2, { action: { kind: 'attack', progress: .5 } }, () => {})).toBe(false);
    expect(recorded.calls).toEqual([]); expect(atlas.paintedAnimationStatus('knight')).toBe('ready');
    expect(atlas.drawPaintedAnimation(recorded.ctx, 80, 'knight', 1, input, () => {})).toBe(true);
  });

  it('keeps eight recently active bodies resident instead of oscillating when a ninth body asks for art', async () => {
    let now = 0; vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { sources } = testImages();
    const { drawPaintedAnimation, paintedAnimationStatus, MAX_PAINTED_ANIMATION_ATLASES } = await import('../src/ui/render/paintedAnimationAtlas');
    expect(MAX_PAINTED_ANIMATION_ATLASES).toBe(8);
    const recorded = recordingContext(), input = { gait: { distance: .5, moving: true } };
    const draw = (body: string) => drawPaintedAnimation(recorded.ctx, 80, body, 0, input, () => {});
    for (let repeat = 0; repeat < 3; repeat++) for (const [i, body] of PAINTED_ANIMATION_BODIES.entries()) expect(draw(body)).toBe(i < 8);
    expect(sources).toHaveLength(8);
    expect(PAINTED_ANIMATION_BODIES.filter(body => paintedAnimationStatus(body) === 'ready')).toHaveLength(8);
    now = 2000; expect(draw('brakka')).toBe(true); expect(sources).toHaveLength(9);
    expect(paintedAnimationStatus('knight')).toBe('idle'); expect(paintedAnimationStatus('brakka')).toBe('ready');
    expect(PAINTED_ANIMATION_BODIES.filter(body => paintedAnimationStatus(body) === 'ready')).toHaveLength(8);
    expect(sources.every(src => /art\/animation\/[a-z]+\.webp$/.test(src))).toBe(true);
    expect(new Set(sources).size).toBe(9); recorded.verify();
  });

  it('preloads only a rendered Full body while idle, without drawing a pose; Instant/Subtle/invalid calls allocate nothing and pending loads stay bounded', async () => {
    let now = 0; vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { images, sources } = testImages(false);
    const { drawPaintedAnimation, paintedAnimationStatus } = await import('../src/ui/render/paintedAnimationAtlas');
    const recorded = recordingContext(), gait = { distance: .5, moving: true };
    for (const motion of [false, 0, .5]) expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, { motion, gait }, () => {})).toBe(false);
    for (const height of [0, -1, NaN, Infinity]) expect(drawPaintedAnimation(recorded.ctx, height, 'knight', 0, { gait }, () => {})).toBe(false);
    for (const direction of [-1, 8, .5, Infinity, NaN]) expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', direction, { gait }, () => {})).toBe(false);
    expect(sources).toEqual([]); expect(recorded.calls).toEqual([]);
    expect(drawPaintedAnimation(recorded.ctx, 80, 'knight', 0, {}, () => { throw Error('Idle never draws an action'); })).toBe(false);
    expect(sources).toHaveLength(1); expect(paintedAnimationStatus('knight')).toBe('loading'); expect(recorded.calls).toEqual([]);
    for (const body of PAINTED_ANIMATION_BODIES) drawPaintedAnimation(recorded.ctx, 80, body, 0, { gait }, () => {});
    expect(sources).toHaveLength(8); now = 50000;
    expect(drawPaintedAnimation(recorded.ctx, 80, 'brakka', 0, { gait }, () => {})).toBe(false); expect(sources).toHaveLength(8);
    expect(paintedAnimationStatus('brakka')).toBe('idle'); images[0].onerror!();
    expect(drawPaintedAnimation(recorded.ctx, 80, 'brakka', 0, { gait }, () => {})).toBe(false); expect(sources).toHaveLength(9);
    images.at(-1)!.load(); expect(paintedAnimationStatus('brakka')).toBe('ready');
    expect(drawPaintedAnimation(recorded.ctx, 80, 'brakka', 0, { gait }, () => {})).toBe(true);
  });
});
