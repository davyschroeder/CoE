import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { random, seeded, setRandomSource } from '../src/core/rng';
import { drawIsoEnvironment, drawIsoAtmosphere, type IsoEnvironmentTile, type IsoEnvironmentOptions } from '../src/ui/render/environment';
import { sceneLight, sceneryTime } from '../src/ui/render/sceneAtmosphere';
import type { IsoView } from '../src/ui/render/isometric';
import type { Tileset } from '../src/data/maps/types';

class RecordedPath {
  static created = 0;
  commands: unknown[][] = [];
  constructor() { RecordedPath.created++; }
  moveTo(...p: number[]) { this.commands.push(['moveTo', ...p]); }
  lineTo(...p: number[]) { this.commands.push(['lineTo', ...p]); }
  closePath() { this.commands.push(['closePath']); }
}

interface PaintedCall { name: string; clips: unknown[][][]; }
function maskContains(commands: unknown[][], worldX: number, worldY: number): boolean {
  const px = (worldX - worldY) / 2, py = (worldX + worldY) / 4;
  let polygon: number[][] = [], contained = false;
  for (const command of commands) {
    if (command[0] === 'moveTo') polygon = [[Number(command[1]), Number(command[2])]];
    else if (command[0] === 'lineTo') polygon.push([Number(command[1]), Number(command[2])]);
    else if (command[0] === 'closePath') {
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [ax, ay] = polygon[i], [bx, by] = polygon[j];
        if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) inside = !inside;
      }
      contained ||= inside;
    }
  }
  return contained;
}
function recorder() {
  const scene: unknown[][] = [], paints: PaintedCall[] = [], clips: RecordedPath[] = [];
  const state: Record<string, unknown> = { globalAlpha: .61, globalCompositeOperation: 'multiply', lineWidth: 3,
    fillStyle: '#775533', strokeStyle: '#334455', lineCap: 'butt' };
  const initial = { ...state };
  const stack: { state: Record<string, unknown>; clips: RecordedPath[] }[] = [];
  let gradientId = 0;
  const gradients = new WeakMap<object, number>();
  const context = new Proxy(state, {
    get(target, property) {
      if (typeof property !== 'string') return undefined;
      if (property in target) return target[property];
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (...args: unknown[]) => {
        const id = gradientId++; scene.push([property, id, ...args]);
        const gradient = { addColorStop: (...stop: unknown[]) => { scene.push(['colorStop', id, ...stop]); } };
        gradients.set(gradient, id); return gradient;
      };
      return (...args: unknown[]) => {
        if (property === 'save') stack.push({ state: { ...target }, clips: [...clips] });
        if (property === 'restore') {
          const saved = stack.pop();
          if (!saved) throw new Error('Unbalanced restore');
          for (const key of Object.keys(target)) delete target[key];
          Object.assign(target, saved.state); clips.splice(0, clips.length, ...saved.clips);
        }
        if (property === 'clip') clips.push(args[0] as RecordedPath);
        scene.push([property, ...args.map(arg => arg instanceof RecordedPath ? arg.commands : arg)]);
        if (['fill', 'stroke', 'fillRect', 'drawImage'].includes(property)) {
          paints.push({ name: property, clips: clips.map(p => p.commands) });
        }
      };
    },
    set(target, property, value: unknown) {
      const gradient = typeof value === 'object' && value !== null ? gradients.get(value) : undefined;
      scene.push(['style', property, gradient === undefined ? value : { gradient }]);
      target[String(property)] = value; return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { context, scene, paints, state, initial, stack };
}

const view: IsoView = { tileWidth: 76, originX: 400, originY: 210 };
const river: readonly IsoEnvironmentTile[] = Object.freeze([
  { x: 0, y: 0, ch: 'w' }, { x: 1, y: 0, ch: '~' }, { x: 2, y: 0, ch: 'w' },
  { x: 0, y: 1, ch: ',' }, { x: 1, y: 1, ch: 'T' }, { x: 2, y: 1, ch: 'l' },
  { x: 0, y: 2, ch: '~' }, { x: 1, y: 2, ch: 'w' }, { x: 2, y: 2, ch: '.' },
].map(tile => Object.freeze(tile)));

function paint(tiles: readonly IsoEnvironmentTile[] = river, time = 1700, options: IsoEnvironmentOptions = {}, set: Tileset = 'town', camera = view) {
  const r = recorder();
  drawIsoEnvironment(r.context, tiles, camera, set, time, options);
  drawIsoAtmosphere(r.context, tiles, camera, set, time, options);
  expect(r.state).toEqual(r.initial); expect(r.stack).toEqual([]);
  return r;
}

beforeEach(() => { vi.stubGlobal('Path2D', RecordedPath); vi.stubGlobal('Image', undefined); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); setRandomSource(null); });

describe('scenery masks and motion', () => {
  it('draws nothing for a footprint containing only fog, void or invalid coordinates', () => {
    const r = paint([{ x: 1, y: 2, ch: 'T', dim: true }, { x: 2, y: 3, ch: 'v' }, { x: NaN, y: 0, ch: 'w' }]);
    expect(r.paints).toEqual([]); expect(r.scene).toEqual([]);
  });

  it('clips all paint to visible floor and applies an additional water-only mask to surface effects', () => {
    const r = paint();
    expect(r.paints.length).toBeGreaterThan(0);
    expect(r.paints.every(call => call.clips.length > 0)).toBe(true);
    const surface = r.paints.filter(call => call.clips.length === 2);
    expect(surface.length).toBeGreaterThan(0);
    const floor = surface[0].clips[0], water = surface[0].clips[1];
    // A solid rectangle needs one clip polygon; the water's separated rows need two.
    expect(floor.filter(c => c[0] === 'moveTo')).toHaveLength(1);
    expect(water.filter(c => c[0] === 'moveTo')).toHaveLength(2);
    for (let y = -1; y <= 3; y++) for (let x = -1; x <= 3; x++) {
      const tile = river.find(t => t.x === x && t.y === y);
      expect(maskContains(floor, x, y)).toBe(!!tile);
      expect(maskContains(water, x, y)).toBe(tile?.ch === 'w' || tile?.ch === '~');
    }
    expect(r.paints.every(call => call.clips[0] === floor)).toBe(true);
  });

  it('cannot invent shore edges, canopy or motes from unknown neighboring terrain', () => {
    const known: IsoEnvironmentTile[] = [{ x: 0, y: 0, ch: 'w' }, { x: 1, y: 0, ch: '~' }];
    const omitted = paint(known, 3000, { lighting: 'night' }).scene;
    for (const ch of [',', 'T', 'W', '#', 'l', 'v']) {
      const masked = [...known, { x: 0, y: 1, ch, dim: true }];
      expect(paint(masked, 3000, { lighting: 'night' }).scene).toEqual(omitted);
    }
  });

  it('keeps unrevealed holes open when compacting neighboring floor rectangles', () => {
    const tiles = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), ch: ',', dim: i === 4 }));
    const r = paint(tiles), mask = r.paints[0].clips[0];
    for (const tile of tiles) {
      expect(maskContains(mask, tile.x, tile.y)).toBe(!tile.dim);
      expect(maskContains(mask, tile.x + .3, tile.y - .3)).toBe(!tile.dim);
    }
    expect(mask.filter(command => command[0] === 'moveTo').length).toBeLessThan(8);
  });

  it('reuses equivalent clipping geometry between fresh frame arrays, but updates it when fog is lifted', () => {
    const tiles = [{ x: 20, y: 20, ch: '.' }, { x: 21, y: 20, ch: 'w', dim: true }];
    paint(tiles); const created = RecordedPath.created;
    paint(tiles.map(t => ({ ...t })), 6000, { lighting: 'dusk' });
    expect(RecordedPath.created).toBe(created);
    paint([{ ...tiles[0] }, { ...tiles[1], dim: false }]);
    expect(RecordedPath.created).toBeGreaterThan(created);
  });

  it('freezes all water, canopy and mote samples while preserving the scenery itself', () => {
    const still = paint(river, 50, { motion: false, lighting: 'dusk' }).scene;
    expect(paint(river, 9500, { motion: false, lighting: 'dusk' }).scene).toEqual(still);
    expect(paint(river, 50, { motion: true, lighting: 'dusk' }).scene)
      .not.toEqual(paint(river, 9500, { motion: true, lighting: 'dusk' }).scene);
    expect(still.some(command => command[0] === 'stroke')).toBe(true);
  });

  it('normalizes invalid timestamps and rejects invalid cameras without leaking canvas state', () => {
    const zero = paint(river, 0).scene;
    for (const time of [NaN, Infinity, -Infinity, -10]) expect(paint(river, time).scene).toEqual(zero);
    for (const camera of [{ ...view, tileWidth: 0 }, { ...view, tileWidth: NaN }, { ...view, originY: Infinity }]) {
      expect(paint(river, 100, {}, 'town', camera).scene).toEqual([]);
    }
    expect(sceneryTime(NaN)).toBe(0); expect(sceneryTime(4000, false)).toBe(0);
  });
});

describe('coherent scene light and building shadows', () => {
  it('uses stable distinct sunset, moonlight and forest palettes without allocating per frame', () => {
    expect(sceneLight('town', 'dusk')).toBe(sceneLight('town', 'dusk'));
    expect(Object.isFrozen(sceneLight('forest', 'night'))).toBe(true);
    expect(sceneLight('town', 'dusk').shadowLength).toBeGreaterThan(sceneLight('town', 'day').shadowLength);
    expect(sceneLight('town', 'dusk').water).not.toBe(sceneLight('town', 'night').water);
    expect(paint(river, 0, { motion: false, lighting: 'dusk' }).scene)
      .not.toEqual(paint(river, 0, { motion: false, lighting: 'night' }).scene);
    expect(sceneLight('forest', 'dusk').warm).not.toBe(sceneLight('town', 'dusk').warm);
  });

  it('does not disclose a wholly hidden building through its shadow', () => {
    const tiles = [{ x: 3, y: 0, ch: '.' }, { x: 0, y: 0, ch: 'W', dim: true }];
    const building = Object.freeze({ x: 0, y: 0, w: 2, h: 2, height: 3 });
    expect(paint(tiles, 0, { lighting: 'dusk', buildings: [building] }).scene)
      .toEqual(paint(tiles, 0, { lighting: 'dusk' }).scene);
    expect(building).toEqual({ x: 0, y: 0, w: 2, h: 2, height: 3 });
  });

  it('uses a visible building footprint and its height without changing the revealed-floor mask', () => {
    const tiles = [{ x: 0, y: 0, ch: 'W' }, { x: 2, y: 0, ch: '.' }, { x: 2, y: 1, ch: '.' }];
    const low = paint(tiles, 0, { lighting: 'dusk', buildings: [{ x: 0, y: 0, w: 2, h: 2, height: 1 }] });
    const tall = paint(tiles, 0, { lighting: 'dusk', buildings: [{ x: 0, y: 0, w: 2, h: 2, height: 3 }] });
    expect(tall.scene).not.toEqual(low.scene);
    expect(tall.paints[0].clips).toEqual(low.paints[0].clips);
    expect(tall.paints.every(p => p.clips[0] === tall.paints[0].clips[0])).toBe(true);
    expect(maskContains(tall.paints[0].clips[0], 1, 0)).toBe(false);
    expect(maskContains(tall.paints[0].clips[0], 2, 1)).toBe(true);
  });

  it('emits finite geometry and restores alpha/compositing for every current tileset and lighting', () => {
    const tiles = [...river, { x: 0, y: -1, ch: '#' }, { x: 1, y: -1, ch: 'D' }, { x: 3, y: 0, ch: 'P' }];
    const finite = (value: unknown): boolean => typeof value === 'number' ? Number.isFinite(value)
      : Array.isArray(value) ? value.every(finite) : typeof value === 'string' ? !/NaN|Infinity/.test(value) : true;
    for (const set of ['town', 'forest', 'ruins', 'cathedral', 'undercroft', 'vault', 'dome', 'interior'] as const) {
      for (const lighting of ['day', 'dusk', 'night', 'fog', 'dark'] as const) {
        const r = paint(tiles, 1000, { lighting, buildings: [{ x: NaN, y: 0, w: 2, h: 2 }] }, set);
        expect(finite(r.scene), `${set}/${lighting}`).toBe(true);
      }
    }
  });

  it('keeps frozen snapshots and gameplay RNG unchanged, independent of other scenes', () => {
    const buildings = Object.freeze([Object.freeze({ x: 1, y: 1, w: 2, h: 2, height: 2 })]);
    const options = Object.freeze({ lighting: 'dusk' as const, buildings });
    const before = JSON.stringify({ river, options }), reference = seeded(137);
    setRandomSource(seeded(137)); expect(random()).toBe(reference());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Scenery must not consume RNG'); });
    const first = paint(river, 4400, options).scene;
    paint([{ x: 30, y: 30, ch: 'T' }, { x: 31, y: 30, ch: 'w' }], 9000, { lighting: 'night' }, 'forest');
    expect(paint(river, 4400, options).scene).toEqual(first);
    expect(JSON.stringify({ river, options })).toBe(before);
    expect(random()).toBe(reference());
  });
});
