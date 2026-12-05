import type { Lighting } from '../../data/maps/types';

type Point = [number, number];
type Side = 'south' | 'east';
const uv = (u: number, v: number, z = 0): Point => [(u - v) / 2, (u + v) / 4 - z];
function face(ctx: CanvasRenderingContext2D, points: Point[], fill: string | CanvasGradient, stroke?: string, width = .008): void {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function edge(ctx: CanvasRenderingContext2D, points: Point[], color: string, width: number): void {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

/** Local tile-width coordinates: decoration shares the building's existing transform and fade. */
export function drawFacadeDetail(ctx: CanvasRenderingContext2D, width: number, depth: number, height: number, stone: boolean): void {
  ctx.save();
  for (const side of ['south', 'east'] as const) {
    const length = side === 'south' ? width : depth;
    const p = (t: number, z: number) => side === 'south' ? uv(t - .5, depth - .5, z) : uv(width - .5, t - .5, z);
    // Dressed footing, thin mortar joints and a damp band anchor the house to the ground.
    face(ctx, [p(0, .13), p(length, .13), p(length, .24), p(0, .24)], side === 'south' ? '#7a8070' : '#55685e');
    for (let t = .42; t < length; t += .58) edge(ctx, [p(t, .14), p(t, .235)], 'rgba(24,38,34,.5)', .011);
    edge(ctx, [p(0, .245), p(length, .245)], 'rgba(227,217,180,.35)', .014);
    face(ctx, [p(0, .13), p(length, .13), p(length, .17), p(0, .17)], 'rgba(25,49,35,.25)');
    // The recess below the eaves reads as depth rather than a black outline.
    const top = ctx.createLinearGradient(...p(0, height), ...p(0, height - .2));
    top.addColorStop(0, 'rgba(10,25,28,.46)'); top.addColorStop(1, 'rgba(10,25,28,0)');
    face(ctx, [p(0, height), p(length, height), p(length, height - .2), p(0, height - .2)], top);
    if (stone) for (let z = .31, row = 0; z < height - .08; z += .18, row++) {
      edge(ctx, [p(0, z), p(length, z)], 'rgba(25,39,35,.20)', .007);
      for (let t = .4 + (row % 2) * .34; t < length; t += .78)
        edge(ctx, [p(t, z), p(t, Math.min(height - .07, z + .18))], 'rgba(24,38,34,.18)', .007);
    }
    // Alternating corner stones catch the light; no detail projects into a walkable tile.
    for (let z = .27, row = 0; z < height - .07; z += .18, row++) for (const end of [0, length]) {
      const span = row % 2 ? .21 : .32, lo = end === 0 ? 0 : length - span, hi = end === 0 ? span : length;
      const topZ = Math.min(height - .06, z + .15);
      face(ctx, [p(lo, z), p(hi, z), p(hi, topZ), p(lo, topZ)],
        side === 'south' ? 'rgba(185,180,148,.63)' : 'rgba(129,147,127,.56)', 'rgba(31,47,40,.28)', .009);
      edge(ctx, [p(lo, topZ), p(hi, topZ)], 'rgba(231,218,180,.25)', .009);
    }
  }
  ctx.restore();
}

/** Recessed glazing, projected sill and timber shutters on the actual facade plane. */
export function drawFacadeWindow(
  ctx: CanvasRenderingContext2D, u: number, v: number, side: Side, centerZ: number,
  lighting: Lighting, variant: number,
): void {
  ctx.save();
  const p = (t: number, z: number): Point => side === 'south' ? uv(u + t, v, z) : uv(u, v + t, z);
  const quad = (left: number, right: number, low: number, high: number): Point[] =>
    [p(left, centerZ + low), p(right, centerZ + low), p(right, centerZ + high), p(left, centerZ + high)];
  const dark = lighting === 'night' || lighting === 'dark', warm = dark || lighting === 'dusk';
  const lit = variant % 4 !== 0;
  const center = p(0, centerZ);
  if (warm && lit) {
    const glow = ctx.createRadialGradient(...center, .025, ...center, .42);
    glow.addColorStop(0, dark ? 'rgba(255,182,89,.20)' : 'rgba(255,196,116,.11)'); glow.addColorStop(1, 'rgba(255,182,89,0)');
    ctx.fillStyle = glow; ctx.fillRect(center[0] - .42, center[1] - .42, .84, .84);
  }
  face(ctx, quad(-.31, .31, -.205, .205), '#a79773', '#363f34', .015);
  face(ctx, quad(-.255, .255, -.165, .165), '#263b3d');
  const glass = ctx.createLinearGradient(...p(-.22, centerZ + .145), ...p(.22, centerZ - .145));
  glass.addColorStop(0, warm && lit ? '#f5c780' : '#9eb6b0');
  glass.addColorStop(.55, warm && lit ? '#b77b45' : '#4d7278');
  glass.addColorStop(1, warm && lit ? '#7d593a' : '#314c55');
  face(ctx, quad(-.22, .22, -.135, .145), glass);
  face(ctx, [p(-.22, centerZ + .145), p(-.05, centerZ + .145), p(.17, centerZ - .135), p(.08, centerZ - .135)],
    warm && lit ? 'rgba(255,232,174,.22)' : 'rgba(219,239,222,.26)');
  edge(ctx, [p(0, centerZ - .14), p(0, centerZ + .15)], '#4a4b38', .021);
  edge(ctx, [p(-.23, centerZ + .005), p(.23, centerZ + .005)], '#4a4b38', .018);
  edge(ctx, [p(-.28, centerZ + .19), p(.28, centerZ + .19)], '#dfcda0', .014);
  for (const sign of [-1, 1]) {
    const left = sign < 0 ? -.48 : .325, right = sign < 0 ? -.325 : .48;
    face(ctx, quad(left, right, -.16, .17), side === 'south' ? '#50665b' : '#3a534d', '#2a4039', .012);
    for (let z = -.1; z < .16; z += .075) edge(ctx, [p(left + .02, centerZ + z), p(right - .02, centerZ + z)], '#78907a', .009);
  }
  const a = p(-.34, centerZ - .195), b = p(.34, centerZ - .195), out: Point = side === 'south' ? [-.055, .028] : [.055, .028];
  face(ctx, [a, b, [b[0] + out[0], b[1] + out[1]], [a[0] + out[0], a[1] + out[1]]], '#c3b48e', '#565c48', .01);
  edge(ctx, [[a[0] + out[0], a[1] + out[1] + .025], [b[0] + out[0], b[1] + out[1] + .025]], 'rgba(18,34,32,.5)', .022);
  ctx.restore();
}

/** Bevelled eaves and gable joinery follow the existing roof, without changing its footprint. */
export function drawRoofJoinery(ctx: CanvasRenderingContext2D, width: number, depth: number, height: number, rise: number): void {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const x = -.5, y = -.5, ridge = uv(x + width, y + depth / 2, height + rise);
  const east = uv(x + width, y, height), front = uv(x + width, y + depth, height), west = uv(x, y + depth, height);
  // The triangular end face remains in the wall plane, beneath both sloping roof faces.
  edge(ctx, [east, ridge, front], '#343e36', .065);
  edge(ctx, [[east[0], east[1] - .025], [ridge[0], ridge[1] - .025], [front[0], front[1] - .025]], '#aa9e79', .018);
  edge(ctx, [uv(x + width, y + depth / 2, height), ridge], '#3f4638', .048);
  for (const t of [.22, .78]) {
    const base = uv(x + width, y + depth * t, height + .05);
    const top = uv(x + width, y + depth * t, height + rise * (1 - Math.abs(t * 2 - 1)) - .06);
    edge(ctx, [base, top], '#4a4c3b', .035);
  }
  edge(ctx, [west, front], '#253e3c', .078);
  edge(ctx, [[west[0], west[1] - .035], [front[0], front[1] - .035]], '#b6ad87', .025);
  // The fascia underside is broken by small rafter ends rather than a solid flat stripe.
  for (let u = .2; u < width; u += .55) {
    const a = uv(x + u, y + depth, height - .025), b = uv(x + u, y + depth + .10, height - .08);
    edge(ctx, [a, b], '#404b3e', .042);
    edge(ctx, [[a[0] - .008, a[1] - .016], [b[0] - .008, b[1] - .016]], '#a39c79', .012);
  }
  ctx.restore();
}
