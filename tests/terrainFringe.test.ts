import { beforeEach, describe, expect, it, vi } from 'vitest';
import { terrainEdgeProfile, type TerrainEdgeName } from '../src/ui/render/terrainFringe';
import { drawTerrainDetail, terrainDetailKey, type TerrainNeighbors } from '../src/ui/render/terrainDetail';
import { drawMaterialTile, MATERIALS } from '../src/ui/render/materials';

vi.mock('../src/ui/render/materials', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ui/render/materials')>();
  return { ...actual, drawMaterialTile: vi.fn(() => false) };
});

beforeEach(() => vi.clearAllMocks());

function paintFringe(ch: string, neighbors: TerrainNeighbors, set: 'town' | 'forest' | 'ruins' = 'ruins'): void {
  const state: Record<string, unknown> = { globalAlpha: .62, globalCompositeOperation: 'source-over' };
  const initial = { ...state }, stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, property) {
      if (typeof property !== 'string') return undefined;
      if (property in target) return target[property];
      if (property === 'save') return () => stack.push({ ...target });
      if (property === 'restore') return () => {
        const saved = stack.pop();
        if (!saved) throw new Error('Unbalanced restore');
        for (const key of Object.keys(target)) delete target[key];
        Object.assign(target, saved);
      };
      if (property === 'createRadialGradient' || property === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      return () => undefined;
    },
    set(target, property, value: unknown) { target[String(property)] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  drawTerrainDetail(ctx, ch, 26, 18, set, neighbors);
  expect(state).toEqual(initial); expect(stack).toEqual([]);
}

const sides: readonly TerrainEdgeName[] = ['north', 'east', 'south', 'west'];

describe('shared painted terrain boundaries', () => {
  it('gives both sides of each physical border the same contour through negative coordinates and cache seams', () => {
    for (let y = -1; y <= 8; y++) for (let x = -1; x <= 8; x++) {
      expect(terrainEdgeProfile(x, y, 'north')).toEqual(terrainEdgeProfile(x, y - 1, 'south'));
      expect(terrainEdgeProfile(x, y, 'east')).toEqual(terrainEdgeProfile(x + 1, y, 'west'));
    }
  });

  it('joins successive sections of a path without a step at the tile corner', () => {
    for (const side of sides) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const horizontal = side === 'north' || side === 'south';
      const current = terrainEdgeProfile(x, y, side);
      const next = terrainEdgeProfile(x + (horizontal ? 1 : 0), y + (horizontal ? 0 : 1), side);
      expect(current[current.length - 1].offset).toBeCloseTo(next[0].offset, 12);
    }
  });

  it('keeps the existing cache period while making visibly irregular fringes that leave tile centers clear', () => {
    let smallest = Infinity, largest = -Infinity, variation = 0;
    for (const side of sides) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const profile = terrainEdgeProfile(x, y, side);
      expect(profile).toEqual(terrainEdgeProfile(x + 8, y - 16, side));
      const values = profile.map(p => p.offset);
      smallest = Math.min(smallest, ...values); largest = Math.max(largest, ...values);
      variation += Math.max(...values) - Math.min(...values);
      expect(values.every(n => Number.isFinite(n) && Math.abs(n) < .18)).toBe(true);
      expect(profile[0].along).toBe(-.5); expect(profile[profile.length - 1].along).toBe(.5);
    }
    // Both erosion and protrusion are needed to break a straight square carpet edge.
    expect(smallest).toBeLessThan(-.06); expect(largest).toBeGreaterThan(.08);
    expect(variation / (sides.length * 64)).toBeGreaterThan(.06);
    expect(terrainEdgeProfile(NaN, 0, 'north')).toEqual([]);
    expect(terrainEdgeProfile(0, Infinity, 'east')).toEqual([]);
  });

  it.each(['t', ':', 'w'])('samples the actual cobbled road rather than the ruins floor beside %s', ch => {
    // The stump at(26,18) in Valdros has explicit '=' roads to its west/south.
    const road = { west: '=' }, floor = { west: '.' };
    paintFringe(ch, road);
    expect(vi.mocked(drawMaterialTile).mock.calls.map(call => call[1])).toEqual([MATERIALS.cobblestone]);
    vi.clearAllMocks(); paintFringe(ch, floor);
    expect(vi.mocked(drawMaterialTile).mock.calls.map(call => call[1])).toEqual([MATERIALS.ruinsStone]);
    expect(terrainDetailKey(ch, 26, 18, 'ruins', road)).not.toBe(terrainDetailKey(ch, 26, 18, 'ruins', floor));
    // Where both glyphs really use cobblestone, their cached texture stays shared.
    expect(terrainDetailKey(ch, 26, 18, 'town', road)).toBe(terrainDetailKey(ch, 26, 18, 'town', floor));
  });

  it('does not sample an unrevealed neighbor or multiply equivalent interior-paving cache entries', () => {
    paintFringe('t', { north: undefined, east: undefined, south: undefined, west: undefined });
    expect(drawMaterialTile).not.toHaveBeenCalled();
    paintFringe('.', { north: '=', east: '.', south: 'l', west: '.' });
    expect(drawMaterialTile).not.toHaveBeenCalled();
    expect(terrainDetailKey('.', 26, 18, 'ruins', { north: '=' }))
      .toBe(terrainDetailKey('.', 26, 18, 'ruins', { north: '.' }));
  });
});
