import { afterEach, describe, expect, it, vi } from 'vitest';

class TestImage {
  src = '';
  decoding = '';
  complete = false;
  naturalWidth = 0;
  naturalHeight = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
}

type Matrix = [number, number, number, number, number, number];
interface Sample { image: TestImage; rect: number[]; matrix: Matrix; alpha: number; }
const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const project = (m: Matrix, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const sourceAt = (s: Sample, u: number, v: number) => {
  const [sx, sy, sw, sh, dx, dy, dw, dh] = s.rect;
  return { x: sx + (u - dx) * sw / dw, y: sy + (v - dy) * sh / dh };
};
const samePoint = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 9); expect(a.y).toBeCloseTo(b.y, 9);
};

/** Canvas state and image geometry, without depending on rasterizer brush calls. */
function context(initial: Matrix = [1, 0, 0, 1, 0, 0]) {
  let matrix: Matrix = [...initial];
  const draws: Sample[] = [], stack: { matrix: Matrix; alpha: number; composite: string }[] = [];
  const value = {
    globalAlpha: .37,
    globalCompositeOperation: 'multiply',
    save: () => { stack.push({ matrix: [...matrix], alpha: value.globalAlpha, composite: value.globalCompositeOperation }); },
    restore: () => {
      const saved = stack.pop();
      if (saved) { matrix = saved.matrix; value.globalAlpha = saved.alpha; value.globalCompositeOperation = saved.composite; }
    },
    transform: (...m: Matrix) => { matrix = multiply(matrix, m); },
    drawImage: (image: TestImage, ...rect: number[]) => { draws.push({ image, rect, matrix: [...matrix], alpha: value.globalAlpha }); },
  };
  return {
    ctx: value as unknown as CanvasRenderingContext2D, draws,
    state: () => ({ matrix, alpha: value.globalAlpha, composite: value.globalCompositeOperation, saved: stack.length }),
  };
}

async function renderer() {
  vi.resetModules();
  const images: TestImage[] = [];
  vi.stubGlobal('Image', class extends TestImage { constructor() { super(); images.push(this); } });
  const api = await import('../src/ui/render/materials');
  const legacy = () => images.find(image => image.src.endsWith('art/materials.webp'))!;
  const floor = () => images.find(image => image.src.endsWith('art/terrain-materials-v2.webp'))!;
  const load = (image: TestImage, width = 1254, height = 1254) => {
    image.complete = true; image.naturalWidth = width; image.naturalHeight = height; image.onload?.();
  };
  return { api, images, legacy, floor, load };
}

async function loadedRenderer() {
  const r = await renderer();
  r.api.materialAtlasStatus(); r.load(r.legacy());
  r.api.drawMaterialTile(context().ctx, 0, 0, 0);
  // Fractional, non-square cells exercise both source axes independently.
  r.load(r.floor(), 1254, 1002);
  const sample = (index: number, x: number, y: number, span = 2) => {
    const c = context([96, 0, 0, 96, 300 + (x - y) * 48, 200 + (x + y) * 24]);
    expect(r.api.drawMaterialTile(c.ctx, index, x, y, span)).toBe(true);
    return c.draws[0];
  };
  return { ...r, sample };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('continuous floor material sampling', () => {
  it('shares texture coordinates and projected edges between adjacent world tiles', async () => {
    const { sample } = await loadedRenderer();
    for (const span of [2, 3, 4, 8]) for (const base of [0, -span]) {
      const tile = sample(5, base, base, span), east = sample(5, base + 1, base, span), south = sample(5, base, base + 1, span);
      for (const along of [0, .5, 1]) {
        samePoint(sourceAt(tile, 1, along), sourceAt(east, 0, along));
        samePoint(sourceAt(tile, along, 1), sourceAt(south, along, 0));
        samePoint(project(tile.matrix, 1, along), project(east.matrix, 0, along));
        samePoint(project(tile.matrix, along, 1), project(south.matrix, along, 0));
      }
    }
  });

  it('keeps source bleed inside its own atlas cell for every supported patch span', async () => {
    const { sample, floor } = await loadedRenderer();
    const width = floor().naturalWidth / 4, height = floor().naturalHeight / 4;
    for (let span = 1; span <= 8; span++) for (const index of [0, 5, 15]) for (const [x, y] of [[-3, -1], [0, 0], [1, 2], [7, 8]]) {
      const s = sample(index, x, y, span), [sx, sy, sw, sh, dx, dy, dw, dh] = s.rect;
      const left = index % 4 * width + 1, top = Math.floor(index / 4) * height + 1;
      expect(sx).toBeGreaterThanOrEqual(left - 1e-9); expect(sy).toBeGreaterThanOrEqual(top - 1e-9);
      expect(sx + sw).toBeLessThanOrEqual(left + width - 2 + 1e-9);
      expect(sy + sh).toBeLessThanOrEqual(top + height - 2 + 1e-9);
      expect(sw).toBeGreaterThan(0); expect(sh).toBeGreaterThan(0);
      expect(dx).toBeLessThanOrEqual(1e-9); expect(dy).toBeLessThanOrEqual(1e-9);
      expect(dx + dw).toBeGreaterThanOrEqual(1 - 1e-9); expect(dy + dh).toBeGreaterThanOrEqual(1 - 1e-9);
      const u = ((x % span) + span) % span, v = ((y % span) + span) % span;
      samePoint(sourceAt(s, 0, 0), { x: left + u * (width - 2) / span, y: top + v * (height - 2) / span });
      samePoint(sourceAt(s, 1, 1), { x: left + (u + 1) * (width - 2) / span, y: top + (v + 1) * (height - 2) / span });
    }
  });

  it('wraps negative coordinates without mirroring or shifting the source pattern', async () => {
    const { sample } = await loadedRenderer();
    for (const span of [1, 2, 3, 4, 8]) {
      const negative = sample(11, -1, -span - 1, span), positive = sample(11, span - 1, span - 1, span);
      expect(negative.image).toBe(positive.image);
      expect(negative.rect).toEqual(positive.rect);
      expect(sample(11, -span, -span, span).rect).toEqual(sample(11, 0, 0, span).rect);
    }
  });

  it('projects the full diamond while preserving the caller camera, alpha and composite mode', async () => {
    const { api } = await loadedRenderer();
    const camera: Matrix = [2, .2, -.1, 1.4, 37, -18], c = context(camera), before = c.state();
    expect(api.drawMaterialTile(c.ctx, 2, 1, 1, 4)).toBe(true);
    for (const [u, v, x, y] of [[0, 0, 0, -.25], [1, 0, .5, 0], [0, 1, -.5, 0], [1, 1, 0, .25]]) {
      samePoint(project(c.draws[0].matrix, u, v), project(camera, x, y));
    }
    expect(c.draws[0].alpha).toBe(.37);
    expect(c.state()).toEqual(before);
    vi.spyOn(c.ctx, 'drawImage').mockImplementationOnce(() => { throw new Error('canvas unavailable'); });
    expect(() => api.drawMaterialTile(c.ctx, 2, 1, 1, 4)).toThrow('canvas unavailable');
    expect(c.state()).toEqual(before);
  });

  it('rejects invalid tile coordinates, indices and spans without changing the canvas', async () => {
    const { api } = await loadedRenderer();
    const c = context(), before = c.state();
    for (const [index, x, y, span] of [[-1, 0, 0, 2], [16, 0, 0, 2], [0, .5, 0, 2], [0, 0, Infinity, 2], [0, NaN, 0, 2], [0, 0, 0, 0], [0, 0, 0, 9], [0, 0, 0, 2.5]]) {
      expect(api.drawMaterialTile(c.ctx, index, x, y, span)).toBe(false);
    }
    expect(c.draws).toEqual([]); expect(c.state()).toEqual(before);
  });
});

describe('floor atlas loading and cache refresh', () => {
  it('loads lazily, falls back during loading, then invalidates cached floors when the new atlas arrives', async () => {
    const { api, images, legacy, floor, load } = await renderer(), c = context();
    expect(images).toEqual([]);
    const initial = api.materialAtlasStatus();
    expect(images).toHaveLength(1); expect(floor()).toBeUndefined();
    expect(api.drawMaterialTile(c.ctx, 0, 0, 0)).toBe(false); expect(c.draws).toEqual([]);
    expect(images).toHaveLength(2);
    load(legacy()); const fallback = api.materialAtlasStatus();
    expect(fallback.version).toBeGreaterThan(initial.version);
    expect(api.drawMaterialTile(c.ctx, 0, 0, 0)).toBe(true); expect(c.draws.at(-1)?.image).toBe(legacy());
    load(floor()); const painted = api.materialAtlasStatus();
    expect(painted.version).toBeGreaterThan(fallback.version);
    expect(api.drawMaterialTile(c.ctx, 0, 0, 0)).toBe(true); expect(c.draws.at(-1)?.image).toBe(floor());
    expect(api.drawMaterialPatch(c.ctx, 14, 0, 0, 1, 1)).toBe(true); expect(c.draws.at(-1)?.image).toBe(legacy());
    floor().onload?.(); legacy().onload?.();
    expect(api.materialAtlasStatus()).toEqual(painted); expect(images).toHaveLength(2);
  });

  it('keeps the original floor after a failed new atlas without repeated requests or invalidations', async () => {
    const { api, images, legacy, floor, load } = await renderer(), c = context();
    api.materialAtlasStatus(); load(legacy()); api.drawMaterialTile(c.ctx, 0, 0, 0);
    const before = api.materialAtlasStatus(); floor().onerror?.(); const failed = api.materialAtlasStatus();
    expect(failed.version).toBeGreaterThan(before.version);
    for (let i = 0; i < 4; i++) {
      expect(api.drawMaterialTile(c.ctx, 0, i, -i)).toBe(true); expect(c.draws.at(-1)?.image).toBe(legacy());
      floor().onerror?.(); expect(api.materialAtlasStatus()).toEqual(failed);
    }
    expect(images).toHaveLength(2);
  });

  it('can paint the new floor even when the original wall and roof atlas fails', async () => {
    const { api, images, legacy, floor, load } = await renderer(), c = context();
    expect(api.drawMaterialTile(c.ctx, 3, 0, 0)).toBe(false);
    legacy().onerror?.(); const fallback = api.materialAtlasStatus();
    load(floor()); expect(api.materialAtlasStatus().version).toBeGreaterThan(fallback.version);
    expect(api.drawMaterialTile(c.ctx, 3, 0, 0)).toBe(true); expect(c.draws.at(-1)?.image).toBe(floor());
    expect(api.drawMaterialPatch(c.ctx, 14, 0, 0, 1, 1)).toBe(false);
    expect(images).toHaveLength(2);
  });
});
