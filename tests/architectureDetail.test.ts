import { describe, expect, it, vi } from 'vitest';
import { selectBuildingStyle, type BuildingStyleInput } from '../src/ui/render/architectureDetail';

const footprint = { x: 5, y: 10, w: 10, h: 6, id: 'inn_door' } as const;

describe('building appearance selection', () => {
  it('keeps the existing named buildings distinct and stable', () => {
    const inn = selectBuildingStyle(footprint);
    const hall = selectBuildingStyle({ x: 15, y: 4, w: 7, h: 6, id: 'town_hall' });
    const mill = selectBuildingStyle({ x: 38, y: 4, w: 6, h: 5, id: 'mill_door' });
    const cottage = selectBuildingStyle({ x: 4, y: 24, w: 6, h: 5, id: 'wenna_door' });
    expect([inn.roof, hall.roof, mill.roof]).toEqual(['gable', 'hipped', 'gambrel']);
    expect(new Set([inn.roofColor, hall.roofColor, mill.roofColor, cottage.roofColor]).size).toBe(4);
    expect(inn.dormers).toBe(2);
    expect(hall.stone).toBe(true);
    expect(cottage.ivy).toBe(true);
    expect(inn.plaque).toBe(true);
  });

  it('depends on identity and footprint, never call order or entrance order', () => {
    const input = Object.freeze({ ...footprint, doors: Object.freeze([Object.freeze({ x: 10, y: 15 }), Object.freeze({ x: 14, y: 12 })]) });
    const before = JSON.stringify(input), first = selectBuildingStyle(input);
    selectBuildingStyle({ x: -47, y: 39, w: 7, h: 5, id: 'another-house' }, 'forest');
    expect(selectBuildingStyle({ ...input, doors: [...input.doors].reverse() })).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
    expect(selectBuildingStyle({ ...input, id: 'another-house' }).variant).not.toBe(first.variant);
  });

  it('keeps small roofs free of dormers and complex slope changes', () => {
    for (const [w, h] of [[2, 2], [4, 6], [8, 3], [3, 5]]) {
      const style = selectBuildingStyle({ ...footprint, w, h });
      expect(style.roof).toBe('gable');
      expect(style.dormers).toBe(0);
    }
    expect(selectBuildingStyle({ ...footprint, w: 6, h: 5 }).dormers).toBe(1);
  });

  it('uses masonry for civic and stone tilesets without creating signage on unknown buildings', () => {
    const unknown = { x: 8, y: 3, w: 7, h: 5, id: 'unmarked-building' };
    for (const tileset of ['cathedral', 'ruins'] as const) {
      const style = selectBuildingStyle(unknown, tileset);
      expect(style.stone).toBe(true);
      expect(style.crossBraces).toBe(false);
      expect(style.plaque).toBe(false);
    }
    expect(selectBuildingStyle(unknown, 'town').plaque).toBe(false);
  });

  it('provides varied bounded choices across positive and negative world coordinates', () => {
    const roofs = new Set<string>(), colors = new Set<string>();
    for (let i = -48; i < 48; i++) {
      const input: BuildingStyleInput = { x: i * 7, y: -i * 3, w: 6 + Math.abs(i % 5), h: 5, id: `home-${i}` };
      const style = selectBuildingStyle(input);
      expect(selectBuildingStyle(input)).toEqual(style);
      expect(Number.isInteger(style.variant)).toBe(true);
      expect(style.variant).toBeGreaterThanOrEqual(0);
      expect(style.variant).toBeLessThan(4294967296);
      expect([0, 1, 2]).toContain(style.dormers);
      expect(['brick', 'stone', 'double']).toContain(style.chimney);
      for (const color of [style.roofColor, style.roofLight, style.roofEdge, style.plaster, style.sidePlaster, style.timber, style.timberLight, style.shutter]) expect(color).toMatch(/^#[0-9a-f]{6}$/);
      roofs.add(style.roof); colors.add(style.roofColor);
    }
    expect(roofs.size).toBe(3);
    expect(colors.size).toBe(6);
  });

  it('does not sample a random source or clock', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('random source sampled'); });
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('clock sampled'); });
    try { expect(selectBuildingStyle(footprint)).toEqual(selectBuildingStyle(footprint)); }
    finally { random.mockRestore(); clock.mockRestore(); }
  });
});
