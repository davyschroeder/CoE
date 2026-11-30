import { afterEach, describe, expect, it, vi } from 'vitest';
import { random, seeded, setRandomSource } from '../src/core/rng';
import type { Tileset } from '../src/data/maps/types';
import { drawTerrainDetail, terrainDetailKey, type TerrainNeighbors } from '../src/ui/render/terrainDetail';
import terrainSource from '../src/ui/render/terrainDetail?raw';

/**
 * Record a vector scene so relational checks can compare its result without a
 * browser. No assertion depends on a particular brush stroke or command count;
 * actual texture quality and raster seams are checked in browser screenshots.
 */
function paint(ch: string, x: number, y: number, set: Tileset, neighbors: TerrainNeighbors = {}): unknown[][] {
  const scene: unknown[][] = [];
  const gradients = new WeakMap<object, number>();
  let gradientId = 0;
  const state: Record<string, unknown> = { globalAlpha: 0.67 };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, property) {
      if (typeof property !== 'string') return undefined;
      if (property in target) return target[property];
      if (property === 'createRadialGradient' || property === 'createLinearGradient') return (...args: unknown[]) => {
        const id = gradientId++;
        scene.push([property, id, ...args]);
        const gradient = { addColorStop: (offset: number, color: string) => { scene.push(['colorStop', id, offset, color]); } };
        gradients.set(gradient, id);
        return gradient;
      };
      return (...args: unknown[]) => {
        scene.push([property, ...args]);
        if (property === 'save') stack.push({ ...target });
        if (property === 'restore') {
          const saved = stack.pop();
          if (saved) {
            for (const key of Object.keys(target)) delete target[key];
            Object.assign(target, saved);
          }
        }
      };
    },
    set(target, property, value: unknown) {
      const gradient = typeof value === 'object' && value !== null ? gradients.get(value) : undefined;
      scene.push(['style', property, gradient === undefined ? value : { gradient }]);
      target[String(property)] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  drawTerrainDetail(ctx, ch, x, y, set, neighbors);
  expect(ctx.globalAlpha).toBe(0.67);
  expect(stack).toEqual([]);
  return scene;
}

afterEach(() => { setRandomSource(null); vi.restoreAllMocks(); });

describe('world-space terrain detail', () => {
  it('keeps interior water and each shoreline orientation in distinct cache entries', () => {
    const interior: TerrainNeighbors = { north: '~', east: '~', south: '~', west: '~' };
    const keys = [terrainDetailKey('~', 3, 6, 'town', interior)];
    for (const side of ['north', 'east', 'south', 'west'] as const) {
      const shore = { ...interior, [side]: ',' };
      keys.push(terrainDetailKey('~', 3, 6, 'town', shore));
      expect(paint('~', 3, 6, 'town', shore)).not.toEqual(paint('~', 3, 6, 'town', interior));
    }
    expect(new Set(keys).size).toBe(keys.length);
    // A visible shore replaces a different cache entry when fog is lifted.
    expect(terrainDetailKey('~', 3, 6, 'town', { north: ',' }))
      .not.toBe(terrainDetailKey('~', 3, 6, 'town'));
  });

  it('treats unrevealed neighbors neutrally instead of inventing land along the fog boundary', () => {
    const water: TerrainNeighbors = { north: '~', east: '~', south: '~', west: '~' };
    const omitted = paint('~', 5, 2, 'town');
    expect(paint('~', 5, 2, 'town', { north: undefined, east: undefined, south: undefined, west: undefined })).toEqual(omitted);
    expect(paint('~', 5, 2, 'town', water)).toEqual(omitted);
    expect(paint('~', 5, 2, 'town', { north: ',' }))
      .toEqual(paint('~', 5, 2, 'town', { ...water, north: ',' }));
    expect(paint('~', 5, 2, 'town', { north: ',' })).not.toEqual(omitted);
  });

  it('uses the same cached painting for equivalent negative and positive world phases', () => {
    const neighbors: TerrainNeighbors = { north: '=', east: '~', south: ':', west: 'T' };
    for (const [x, y, equivalentX, equivalentY] of [
      [-1, -9, 7, 7], [-8, -16, 0, 0], [-17, 15, 7, 7], [-0.25, 7.75, 7, 7],
    ]) {
      expect(terrainDetailKey(',', x, y, 'forest', neighbors))
        .toBe(terrainDetailKey(',', equivalentX, equivalentY, 'forest', neighbors));
      expect(paint(',', x, y, 'forest', neighbors))
        .toEqual(paint(',', equivalentX, equivalentY, 'forest', neighbors));
    }
  });

  it('distinguishes shallow-to-deep transitions from flat water in its cache', () => {
    const shallow = { north: 'w', east: 'w', south: 'w', west: 'w' };
    const deepEdge = { ...shallow, east: '~' };
    expect(terrainDetailKey('w', 1, 4, 'ruins', deepEdge)).not.toBe(terrainDetailKey('w', 1, 4, 'ruins', shallow));
    expect(paint('w', 1, 4, 'ruins', deepEdge)).not.toEqual(paint('w', 1, 4, 'ruins', shallow));
  });

  it('shares cache entries for equivalent neighbor families without changing their painting', () => {
    const cases: { ch: string; set: Tileset; first: TerrainNeighbors; second: TerrainNeighbors }[] = [
      { ch: ',', set: 'forest', first: { north: '.', east: '%' }, second: { north: '%', east: '.' } },
      { ch: ':', set: 'forest', first: { north: '.', east: '%' }, second: { north: '%', east: '.' } },
      { ch: ',', set: 'town', first: { north: '=' }, second: { north: 'l' } },
      // A tree does not change leaf scatter on a non-forest dirt path.
      { ch: ':', set: 'town', first: { north: 'T' }, second: { north: ',' } },
    ];
    for (const { ch, set, first, second } of cases) {
      expect(terrainDetailKey(ch, 2, 5, set, first)).toBe(terrainDetailKey(ch, 2, 5, set, second));
      expect(paint(ch, 2, 5, set, first)).toEqual(paint(ch, 2, 5, set, second));
    }
  });

  it('retains the leaf-scatter tree distinction while sharing equivalent tree positions', () => {
    const clear: TerrainNeighbors = { north: '.', east: '.', south: '.', west: '.' };
    const north = { ...clear, north: 'T' }, east = { ...clear, east: 't' };
    for (const ch of [',', ':']) {
      expect(terrainDetailKey(ch, 2, 5, 'forest', north)).not.toBe(terrainDetailKey(ch, 2, 5, 'forest', clear));
      expect(paint(ch, 2, 5, 'forest', north)).not.toEqual(paint(ch, 2, 5, 'forest', clear));
      expect(terrainDetailKey(ch, 2, 5, 'forest', north)).toBe(terrainDetailKey(ch, 2, 5, 'forest', east));
      expect(paint(ch, 2, 5, 'forest', north)).toEqual(paint(ch, 2, 5, 'forest', east));
    }
    // A lantern tree shares the paving family with a road but still sheds leaves.
    expect(terrainDetailKey(',', 2, 5, 'town', { north: 'L' })).not.toBe(terrainDetailKey(',', 2, 5, 'town', { north: '=' }));
    expect(paint(',', 2, 5, 'town', { north: 'L' })).not.toEqual(paint(',', 2, 5, 'town', { north: '=' }));
  });

  it('ignores unused neighbor data for wall and void floor caches', () => {
    const neighbors: TerrainNeighbors = { north: '~', east: 'T', south: ':', west: 'a' };
    for (const ch of ['#', 'W', 'v']) {
      expect(terrainDetailKey(ch, 2, 5, 'ruins', neighbors)).toBe(terrainDetailKey(ch, 2, 5, 'ruins'));
      expect(paint(ch, 2, 5, 'ruins', neighbors)).toEqual(paint(ch, 2, 5, 'ruins'));
    }
  });

  it('is independent of draw order, leaves neighbors untouched, and preserves the gameplay RNG stream', () => {
    const neighbors = Object.freeze({ north: '~', east: 'T', south: '#', west: ':' });
    const expected = seeded(24061);
    setRandomSource(seeded(24061));
    expect(random()).toBe(expected());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Terrain painting must not draw randomness'); });
    const first = paint(',', -3, 12, 'forest', neighbors);
    for (const ch of [',', ':', '=', '_', 'r', 'w', '~', 'a', 'v', '#', 'F', 'T', 'P']) {
      paint(ch, 11, -5, 'town', neighbors);
      terrainDetailKey(ch, 11, -5, 'town', neighbors);
    }
    expect(paint(',', -3, 12, 'forest', neighbors)).toEqual(first);
    expect(neighbors).toEqual({ north: '~', east: 'T', south: '#', west: ':' });
    expect(random()).toBe(expected());
  });

  it('has no dependency on gameplay randomness or dice', () => {
    const imports = [...terrainSource.matchAll(/(?:\bfrom\s*|\b(?:import|require)\s*(?:\(\s*)?)['"]([^'"]+)['"]/g)].map(match => match[1]);
    for (const source of imports) expect(source).not.toMatch(/(?:^|\/)core\/(?:rng|dice)(?:\.[cm]?[jt]s)?$/);
  });
});
