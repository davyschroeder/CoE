export type TerrainEdgeName = 'north' | 'east' | 'south' | 'west';
export interface TerrainEdgeSample { readonly along: number; readonly offset: number; }

const PERIOD = 8;
const wrap = (n: number, period: number): number => ((Math.floor(n) % period) + period) % period;
function hash(x: number, y: number, salt: number): number {
  let n = Math.imul(x + salt * 31, 374761393) ^ Math.imul(y + salt * 67, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Continuous noise along an edge, including the next tile and the cache-period seam. */
function noise(along: number, normal: number, horizontal: boolean, frequency: number, salt: number): number {
  const scaled = along * frequency, cell = Math.floor(scaled), fraction = scaled - cell;
  const t = fraction * fraction * (3 - 2 * fraction);
  const sample = (i: number) => horizontal ? hash(wrap(i, PERIOD * frequency), normal, salt)
    : hash(normal, wrap(i, PERIOD * frequency), salt);
  return sample(cell) * (1 - t) + sample(cell + 1) * t;
}

/**
 * One signed boundary for both sides of a physical edge. Positive offsets extend
 * the organic material into its neighbor; the two tiles use opposite signs when
 * converting that boundary to their own inward coordinates. The tangent never
 * reverses, so edge ends also match along a run of path tiles.
 *
 * It shares the existing 8×8 ground-cache period and is evaluated only while a
 * tile's cached painting is made. It does not own another cache or a frame clock.
 */
export function terrainEdgeProfile(x: number, y: number, side: TerrainEdgeName): readonly TerrainEdgeSample[] {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
  const px = wrap(x, PERIOD), py = wrap(y, PERIOD);
  const horizontal = side === 'north' || side === 'south';
  const normal = wrap(horizontal ? py * 2 + (side === 'north' ? -1 : 1)
    : px * 2 + (side === 'west' ? -1 : 1), PERIOD * 2);
  const center = horizontal ? px : py;
  return Array.from({ length: 17 }, (_, i) => {
    const along = i / 16 - .5, world = center + along;
    return { along, offset: .018
      + (noise(world, normal, horizontal, 2, 181) * 2 - 1) * .11
      + (noise(world, normal, horizontal, 7, 193) * 2 - 1) * .05 };
  });
}
