import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const WIDTH = 400, HEIGHT = 300, CELL = 50;

/** Every pixel carries its original pose/view ID, so a wrong crop cannot pass by mere shape count. */
function shiftedAtlas() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const mark = (x: number, y: number, id: number) => {
    const index = (y * WIDTH + x) * 4;
    pixels[index] = id; pixels[index + 1] = 90; pixels[index + 2] = 70; pixels[index + 3] = 255;
  };
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
    const shift = row === 0 ? 12 : row === 1 ? 9 : 0;
    for (let y = row * CELL + 15 + shift; y <= row * CELL + 44 + shift; y++) {
      for (let x = col * CELL + 15; x <= col * CELL + 35; x++) mark(x, y, row * 8 + col + 1);
    }
  }
  // Two continuous weapons extend into the next nominal cell's empty margin.
  // Neither touches the adjacent figure, and both must remain with their owner.
  for (let x = 125; x <= 156; x++) mark(x, 178, 3 * 8 + 2 + 1);
  for (let x = 294; x <= 325; x++) mark(x, 228, 4 * 8 + 6 + 1);
  return { pixels, mark };
}

beforeEach(() => vi.resetModules());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('load-time painted sprite gutter calibration', () => {
  it('finds exactly 48 safe original source rectangles for shifted rows and extended weapons, without losing or borrowing a body pixel', async () => {
    const { measurePaintedAtlas } = await import('../src/ui/render/paintedAnimationAtlas');
    const { pixels } = shiftedAtlas(), original = pixels.slice();
    const metrics = measurePaintedAtlas(WIDTH, HEIGHT, pixels)!;
    expect(metrics).not.toBeNull(); expect(metrics.frames).toHaveLength(48);
    expect(metrics.frames.every(frame => frame.valid)).toBe(true);
    expect(new Set(metrics.frames.map(frame => `${frame.x},${frame.y},${frame.w},${frame.h}`)).size).toBe(48);
    expect(metrics.frames[0].y + metrics.frames[0].h).toBeGreaterThan(CELL);
    expect(metrics.frames[8].y).toBeGreaterThan(CELL);
    expect(metrics.frames[3 * 8 + 2].w).toBeGreaterThan(CELL);
    expect(metrics.frames[4 * 8 + 6].x).toBeLessThan(6 * CELL);
    const coverage = new Uint8Array(WIDTH * HEIGHT);
    let wrongOwner = 0, missing = 0, duplicated = 0;
    for (const [id, frame] of metrics.frames.entries()) {
      for (let y = Math.ceil(frame.y); y < frame.y + frame.h; y++) for (let x = Math.ceil(frame.x); x < frame.x + frame.w; x++) {
        const index = y * WIDTH + x;
        if (pixels[index * 4 + 3] <= 48) continue;
        coverage[index]++; if (pixels[index * 4] !== id + 1) wrongOwner++;
      }
    }
    for (let index = 0; index < WIDTH * HEIGHT; index++) {
      if (pixels[index * 4 + 3] <= 48) continue;
      if (!coverage[index]) missing++; if (coverage[index] > 1) duplicated++;
    }
    expect({ wrongOwner, missing, duplicated }).toEqual({ wrongOwner: 0, missing: 0, duplicated: 0 });
    expect(pixels.every((value, i) => value === original[i])).toBe(true);
    expect(metrics.bodyPixels).toBe(30);
    expect(metrics.rowBaselines).toEqual([57, 104, 145, 195, 245, 295]);
  });

  it('draws all 48 variable crops at one unchanged pixel scale and foot origin, instead of fitting each rectangle to the body', async () => {
    const { pixels } = shiftedAtlas();
    class TestImage {
      naturalWidth = WIDTH; naturalHeight = HEIGHT; complete = true;
      dataset: Record<string, string> = {}; onload?: () => void;
      set src(_value: string) { this.onload?.(); }
    }
    vi.stubGlobal('Image', TestImage);
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({
      drawImage: () => {}, getImageData: () => ({ data: pixels }),
    }) }) });
    const { drawPaintedAnimation } = await import('../src/ui/render/paintedAnimationAtlas');
    const draws: unknown[][] = [];
    const ctx = { drawImage: (...args: unknown[]) => draws.push(args), globalAlpha: .62 } as unknown as CanvasRenderingContext2D;
    const poses = [
      { gait: { distance: .5, moving: true } }, { gait: { distance: 1.5, moving: true } },
      { action: { kind: 'attack' as const, progress: .2 } }, { action: { kind: 'attack' as const, progress: .5 } },
      { action: { kind: 'cast' as const, progress: .3 } }, { action: { kind: 'cast' as const, progress: .75 } },
    ];
    const feet = [57, 104, 145, 195, 245, 295];
    const actualWidths = new Set<number>(), actualHeights = new Set<number>();
    for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
      expect(drawPaintedAnimation(ctx, 90, 'knight', col, poses[row], () => { throw Error('A contact must use its real painted source'); })).toBe(true);
      const [, sx, sy, sw, sh, dx, dy, dw, dh] = draws.at(-1)! as [unknown, number, number, number, number, number, number, number, number];
      expect(dw / sw).toBeCloseTo(3, 10); expect(dh / sh).toBeCloseTo(3, 10);
      expect(dx + (col * CELL + 25.5 - sx) * dw / sw).toBeCloseTo(0, 10);
      expect(dy + (feet[row] - sy) * dh / sh).toBeCloseTo(0, 10);
      actualWidths.add(sw); actualHeights.add(sh);
    }
    expect(draws).toHaveLength(48); expect(actualWidths.size).toBeGreaterThan(1); expect(actualHeights.size).toBeGreaterThan(1);
    expect(ctx.globalAlpha).toBe(.62);
  });

  it('rejects touching silhouettes, boundaries beyond the search range and clipped outer edges instead of inventing a crop', async () => {
    const { measurePaintedAtlas } = await import('../src/ui/render/paintedAnimationAtlas');
    const touching = shiftedAtlas();
    for (let x = 25; x <= 75; x++) touching.mark(x, 178, 25);
    expect(measurePaintedAtlas(WIDTH, HEIGHT, touching.pixels)).toBeNull();
    const distant = shiftedAtlas();
    for (let y = 40; y <= 62; y++) distant.mark(25, y, 1);
    expect(measurePaintedAtlas(WIDTH, HEIGHT, distant.pixels)).toBeNull();
    const clipped = shiftedAtlas(); clipped.mark(0, 30, 1);
    expect(measurePaintedAtlas(WIDTH, HEIGHT, clipped.pixels)).toBeNull();
  });
});
