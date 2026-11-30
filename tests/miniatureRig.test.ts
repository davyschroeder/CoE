import { describe, expect, it } from 'vitest';
import { articulateMiniaturePoint, fitMiniatureMesh, hoverMiniatureTransform, type MiniatureRig, type RigPoint } from '../src/ui/render/miniatureRig';
import type { MiniatureMotion } from '../src/ui/render/miniatureAppearance';

const kinds: MiniatureMotion[] = ['biped', 'robe', 'quadruped', 'crawler'];
const rig = (kind: MiniatureMotion, direction: number, values: Partial<MiniatureRig> = {}): MiniatureRig => ({
  kind, dx: Math.cos(direction), dy: Math.sin(direction), step: 0, strike: 0, cast: 0, ...values,
});
const distance = (a: RigPoint, b: RigPoint): number => Math.hypot(a.x - b.x, a.y - b.y);
const area = (a: RigPoint, b: RigPoint, c: RigPoint): number => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
const source = [-1.12, -.74, -.36, -.16, .035].map(y => [-.57, -.26, -.08, .08, .26, .57].map(x => ({ x, y })));

describe('visible miniature articulation', () => {
  it('leaves idle artwork and its foot origin exactly where they were', () => {
    for (const kind of kinds) for (const row of source) for (const point of row) {
      expect(articulateMiniaturePoint(point, rig(kind, Math.PI / 2))).toEqual(point);
    }
    for (const kind of ['biped', 'robe'] as const) for (const step of [-1, -.5, .5, 1]) {
      expect(articulateMiniaturePoint({ x: 0, y: 0 }, rig(kind, 0, { step }))).toEqual({ x: 0, y: 0 });
    }
  });

  it('alternates feet visibly in all eight headings, including robes and front/rear views', () => {
    for (const kind of kinds) for (let heading = 0; heading < 8; heading++) {
      const direction = heading * Math.PI / 4;
      for (const x of [-.08, .08]) {
        const foot = { x, y: 0 };
        const leftStep = articulateMiniaturePoint(foot, rig(kind, direction, { step: -1 }));
        const rightStep = articulateMiniaturePoint(foot, rig(kind, direction, { step: 1 }));
        // A subpixel change passed the old tests but looked static on the board.
        expect(distance(leftStep, rightStep) * 70, `${kind}, heading ${heading}, foot ${x}`).toBeGreaterThan(3);
      }
    }
  });

  it('keeps the shoulder connection quieter than the alternating hands and feet', () => {
    for (const kind of ['biped', 'robe'] as const) {
      const motion = rig(kind, 0, { step: 1 });
      const shoulder = { x: -.08, y: -.74 }, foot = { x: .08, y: 0 };
      expect(distance(shoulder, articulateMiniaturePoint(shoulder, motion)))
        .toBeLessThan(distance(foot, articulateMiniaturePoint(foot, motion)));
    }
  });

  it('moves carried weapons during front and rear attacks without needing screen-horizontal lunge', () => {
    for (const kind of ['biped', 'robe'] as const) for (const direction of [Math.PI / 2, -Math.PI / 2]) {
      const x = direction > 0 ? -.26 : .26, hand = { x, y: -.42 };
      const windup = articulateMiniaturePoint(hand, rig(kind, direction, { strike: -.35 }));
      const impact = articulateMiniaturePoint(hand, rig(kind, direction, { strike: 1 }));
      expect(distance(windup, impact) * 70).toBeGreaterThan(8);
      const cast = articulateMiniaturePoint(hand, rig(kind, direction, { cast: 1 }));
      expect((hand.y - cast.y) * 70).toBeGreaterThan(7);
    }
  });

  it('does not stretch boots or the central hem when a shoulder raises a weapon', () => {
    for (const kind of ['biped', 'robe'] as const) for (let heading = 0; heading < 8; heading++) {
      for (const values of [{ strike: -.35 }, { strike: 1 }, { cast: 1 }]) for (const x of [-.24, -.16, -.08, .08, .16, .24]) {
        const foot = { x, y: 0 };
        expect(articulateMiniaturePoint(foot, rig(kind, heading * Math.PI / 4, values))).toEqual(foot);
      }
    }
  });

  it('gives hovering bodies visible single-layer travel and casting while anchoring their origin', () => {
    const idle = hoverMiniatureTransform(rig('hover', 0));
    expect(idle).toEqual([1, 0, 0, 1, 0, 0]);
    for (const values of [{ step: 1 }, { strike: 1 }, { cast: 1 }]) {
      const matrix = hoverMiniatureTransform(rig('hover', 0, values));
      expect(matrix).not.toEqual(idle); expect(matrix.slice(4)).toEqual([0, 0]);
      const top = { x: -matrix[2], y: -matrix[3] };
      expect(distance(top, { x: 0, y: -1 }) * 70).toBeGreaterThan(3);
    }
  });

  it('prevents folded triangles through full walking, attack and casting phases in every heading', () => {
    for (const kind of kinds) for (let heading = 0; heading < 8; heading++) {
      for (const values of [{ step: -1 }, { step: 1 }, { strike: -.35 }, { strike: .5 }, { strike: 1 }, { cast: .5 }, { cast: 1 }]) {
        const motion = rig(kind, heading * Math.PI / 4, values);
        const posed = source.map(row => row.map(point => articulateMiniaturePoint(point, motion)));
        const fitted = fitMiniatureMesh(source, posed);
        for (let row = 0; row < source.length - 1; row++) for (let col = 0; col < source[row].length - 1; col++) {
          const a = source[row][col], b = source[row][col + 1], c = source[row + 1][col], d = source[row + 1][col + 1];
          const aa = fitted[row][col], bb = fitted[row][col + 1], cc = fitted[row + 1][col], dd = fitted[row + 1][col + 1];
          expect(area(aa, bb, cc)).toBeGreaterThanOrEqual(area(a, b, c) * .249);
          expect(area(bb, dd, cc)).toBeGreaterThanOrEqual(area(b, d, c) * .249);
        }
      }
    }
  });

  it('does not mutate a supplied pose or mesh when limiting an extreme shoulder deformation', () => {
    const motion = Object.freeze(rig('robe', -Math.PI / 4, { strike: 1, cast: .8, step: -1 }));
    const original = Object.freeze(source.map(row => Object.freeze(row.map(p => Object.freeze({ ...p })))));
    const posed = original.map(row => row.map(point => articulateMiniaturePoint(point, motion)));
    const before = JSON.stringify({ original, posed, motion });
    fitMiniatureMesh(original, posed);
    expect(JSON.stringify({ original, posed, motion })).toBe(before);
  });
});
