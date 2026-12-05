import type { Lighting, Tileset } from '../../data/maps/types';
import { drawMaterialPlane, MATERIALS } from './materials';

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

export interface BuildingStyleInput {
  readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly id?: string;
  readonly doors?: readonly { readonly x: number; readonly y: number }[];
}
export type RoofProfile = 'gable' | 'hipped' | 'gambrel';
export interface BuildingStyle {
  readonly variant: number;
  readonly roof: RoofProfile;
  readonly roofColor: string; readonly roofLight: string; readonly roofEdge: string;
  readonly plaster: string; readonly sidePlaster: string;
  readonly timber: string; readonly timberLight: string; readonly shutter: string;
  readonly stone: boolean; readonly crossBraces: boolean;
  readonly dormers: 0 | 1 | 2;
  readonly chimney: 'brick' | 'stone' | 'double';
  readonly ivy: boolean; readonly flowers: boolean; readonly plaque: boolean;
}

const PALETTES = [
  { roofColor: '#9b5342', roofLight: '#d09c70', roofEdge: '#513c32', plaster: '#d4c2a0', sidePlaster: '#a29a7e', timber: '#514134', timberLight: '#9c8161', shutter: '#526e69' },
  { roofColor: '#496779', roofLight: '#94a9ad', roofEdge: '#2c414b', plaster: '#c4c6b3', sidePlaster: '#8e9c92', timber: '#3e4e49', timberLight: '#9b9d80', shutter: '#496771' },
  { roofColor: '#8c7953', roofLight: '#c1ad79', roofEdge: '#554b38', plaster: '#cdbb92', sidePlaster: '#9c9275', timber: '#594938', timberLight: '#a28c64', shutter: '#6f6652' },
  { roofColor: '#587561', roofLight: '#a8b384', roofEdge: '#344e43', plaster: '#c7c6a2', sidePlaster: '#91a088', timber: '#455144', timberLight: '#93946d', shutter: '#6a7c58' },
  { roofColor: '#786374', roofLight: '#bea19c', roofEdge: '#4d404c', plaster: '#cfc0b1', sidePlaster: '#9f9690', timber: '#514650', timberLight: '#a58a7b', shutter: '#6a637e' },
  { roofColor: '#4c5357', roofLight: '#9a9890', roofEdge: '#303b3c', plaster: '#b7ac97', sidePlaster: '#86877b', timber: '#453e34', timberLight: '#8b8064', shutter: '#666c5d' },
] as const;

// These are existing authored buildings. Cosmetic identity never creates an entrance or an interaction.
const NAMED: Readonly<Record<string, { palette: number; roof: RoofProfile; dormers: 0 | 1 | 2; ivy?: boolean; flowers?: boolean; plaque?: boolean; chimney?: BuildingStyle['chimney'] }>> = {
  inn_door: { palette: 0, roof: 'gable', dormers: 2, flowers: true, plaque: true, chimney: 'double' },
  town_hall: { palette: 1, roof: 'hipped', dormers: 1, chimney: 'stone' },
  mill_door: { palette: 2, roof: 'gambrel', dormers: 0, chimney: 'stone' },
  watch_house: { palette: 1, roof: 'gable', dormers: 1, chimney: 'stone' },
  smithy_door: { palette: 5, roof: 'gable', dormers: 0, plaque: true, chimney: 'double' },
  quill_door: { palette: 4, roof: 'hipped', dormers: 1, flowers: true, plaque: true },
  pell_house: { palette: 0, roof: 'gable', dormers: 0, flowers: true },
  wenna_door: { palette: 3, roof: 'gable', dormers: 1, ivy: true, flowers: true },
};

function identity(input: BuildingStyleInput, tileset: Tileset): number {
  const key = `${tileset}:${input.id ?? ''}:${input.x}:${input.y}:${input.w}:${input.h}`;
  let value = 2166136261;
  for (let i = 0; i < key.length; i++) value = Math.imul(value ^ key.charCodeAt(i), 16777619);
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  return (value ^ (value >>> 15)) >>> 0;
}

/** Stable architecture choices depend only on the authored identity and occupied footprint. */
export function selectBuildingStyle(input: BuildingStyleInput, tileset: Tileset = 'town'): BuildingStyle {
  const variant = identity(input, tileset), named = input.id ? NAMED[input.id] : undefined;
  const stone = tileset === 'cathedral' || tileset === 'ruins' || !!input.id?.includes('hall');
  const roomy = input.w >= 5 && input.h >= 4;
  const palette = PALETTES[named?.palette ?? (stone ? 1 : variant % PALETTES.length)];
  const roof: RoofProfile = !roomy ? 'gable' : named?.roof ?? (variant % 5 === 0 ? 'hipped' : variant % 7 === 0 ? 'gambrel' : 'gable');
  const dormers = !roomy ? 0 : Math.min(input.w >= 8 ? 2 : 1, named?.dormers ?? (variant % 3 === 0 ? 1 : 0)) as 0 | 1 | 2;
  return Object.freeze({
    ...palette, variant, roof, stone, dormers,
    crossBraces: !stone && (named?.palette === 0 || variant % 2 === 0),
    chimney: named?.chimney ?? (stone ? 'stone' : 'brick'),
    ivy: named?.ivy ?? (!stone && variant % 5 === 1),
    flowers: named?.flowers ?? (!stone && variant % 4 === 1),
    plaque: named?.plaque ?? false,
  });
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
  lighting: Lighting, variant: number, style?: BuildingStyle,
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
    face(ctx, quad(left, right, -.16, .17), style?.shutter ?? (side === 'south' ? '#50665b' : '#3a534d'), '#2a4039', .012);
    for (let z = -.1; z < .16; z += .075) edge(ctx, [p(left + .02, centerZ + z), p(right - .02, centerZ + z)], '#78907a', .009);
  }
  const a = p(-.34, centerZ - .195), b = p(.34, centerZ - .195), out: Point = side === 'south' ? [-.055, .028] : [.055, .028];
  face(ctx, [a, b, [b[0] + out[0], b[1] + out[1]], [a[0] + out[0], a[1] + out[1]]], '#c3b48e', '#565c48', .01);
  edge(ctx, [[a[0] + out[0], a[1] + out[1] + .025], [b[0] + out[0], b[1] + out[1] + .025]], 'rgba(18,34,32,.5)', .022);
  if (style?.flowers && variant % 3 !== 1) {
    face(ctx, quad(-.36, .36, -.31, -.205), style.timber, '#384638', .012);
    edge(ctx, [p(-.36, centerZ - .215), p(.36, centerZ - .215)], style.timberLight, .023);
    for (let i = 0; i < 7; i++) {
      const t = -.29 + i * .095, z = centerZ - .18 + Math.sin(i * 2.4 + variant) * .035;
      const leaf = p(t, z);
      ctx.fillStyle = i % 2 ? '#657849' : '#394f3c'; ctx.beginPath(); ctx.ellipse(...leaf, .055, .029, -.45, 0, Math.PI * 2); ctx.fill();
      if (i % 2 === 0) {
        const flower = p(t + .015, z + .025);
        ctx.fillStyle = variant % 2 ? '#d5b474' : '#cda59b'; ctx.beginPath(); ctx.arc(...flower, .022, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Frames are structural, with full stone elevations instead of timber stripes on civic walls. */
export function drawFacadeFrame(ctx: CanvasRenderingContext2D, rect: BuildingStyleInput, height: number, style: BuildingStyle): void {
  ctx.save();
  for (const side of ['south', 'east'] as const) {
    const length = side === 'south' ? rect.w : rect.h;
    const p = (t: number, z: number) => side === 'south' ? uv(t - .5, rect.h - .5, z) : uv(rect.w - .5, t - .5, z);
    const hasDoor = (bay: number) => rect.doors?.some(d => side === 'south'
      ? d.y === rect.y + rect.h - 1 && d.x === rect.x + bay
      : d.x === rect.x + rect.w - 1 && d.y === rect.y + bay);
    if (style.stone) {
      for (let t = 0; t <= length; t += 2) {
        const left = Math.max(0, t - .06), right = Math.min(length, t + .06);
        face(ctx, [p(left, .25), p(right, .25), p(right, height - .04), p(left, height - .04)], side === 'south' ? '#abb39d' : '#7b8d82');
        edge(ctx, [p(left, .27), p(left, height - .06)], 'rgba(229,224,193,.27)', .015);
      }
      for (const z of [.29, height - .07]) edge(ctx, [p(0, z), p(length, z)], '#a6af99', .045);
      continue;
    }
    for (let t = 0; t <= length; t++) {
      edge(ctx, [p(t, .21), p(t, height)], style.timber, .06);
      edge(ctx, [p(Math.min(length, t + .024), .24), p(Math.min(length, t + .024), height - .035)], style.timberLight, .012);
    }
    for (const z of [.23, height * .47, height - .055]) {
      edge(ctx, [p(0, z), p(length, z)], style.timber, .061);
      edge(ctx, [p(0, z + .022), p(length, z + .022)], style.timberLight, .012);
    }
    for (let bay = 0; bay < length; bay++) if (!hasDoor(bay)) {
      const low = .27, high = height * .45, left = bay + .07, right = bay + .93;
      edge(ctx, [p(left, low), p(right, high)], style.timber, .036);
      if (style.crossBraces) edge(ctx, [p(right, low), p(left, high)], style.timber, .032);
      if (bay % 2) {
        edge(ctx, [p(left, height - .09), p(bay + .38, height * .53)], style.timber, .037);
        edge(ctx, [p(right, height - .09), p(bay + .62, height * .53)], style.timber, .037);
      }
    }
  }
  ctx.restore();
}

/** Sparse growth and existing-door plaques stay clipped to the occupied wall planes. */
export function drawFacadeDressing(ctx: CanvasRenderingContext2D, rect: BuildingStyleInput, height: number, style: BuildingStyle): void {
  if (!style.ivy && !style.plaque) return;
  for (const side of ['south', 'east'] as const) {
    const length = side === 'south' ? rect.w : rect.h;
    const p = (t: number, z: number) => side === 'south' ? uv(t - .5, rect.h - .5, z) : uv(rect.w - .5, t - .5, z);
    const doors = (rect.doors ?? []).filter(d => side === 'south' ? d.y === rect.y + rect.h - 1 : d.x === rect.x + rect.w - 1)
      .map(d => (side === 'south' ? d.x - rect.x : d.y - rect.y) + .5);
    ctx.save();
    const corners = [p(0, .13), p(length, .13), p(length, height), p(0, height)];
    ctx.beginPath(); corners.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
    if (style.ivy && (side === 'east' || style.variant % 3 === 0)) {
      const candidates = [.22, length - .22], stem = candidates.find(t => doors.every(d => Math.abs(d - t) > .85));
      if (stem !== undefined) {
        const points: Point[] = [];
        for (let i = 0; i <= 10; i++) points.push(p(stem + Math.sin(i * 1.65 + style.variant) * .085, .2 + (height - .32) * i / 10));
        edge(ctx, points, '#40583d', .028);
        for (let i = 1; i < 18; i++) {
          const z = .2 + (height - .33) * i / 18, spread = .07 + (i % 4) * .025;
          for (const sign of [-1, 1]) {
            const leaf = p(stem + Math.sin(i + style.variant) * .055 + sign * spread, z + (sign > 0 ? .025 : 0));
            ctx.fillStyle = ['#486344', '#637848', '#84915b'][i % 3];
            ctx.beginPath(); ctx.ellipse(...leaf, .055, .029, sign * .55, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
    if (style.plaque && height > 1.1) for (const center of doors) {
      const z = height - .13, left = center - .34, right = center + .34;
      face(ctx, [p(left, z - .085), p(right, z - .085), p(right, z + .085), p(left, z + .085)], style.timber, '#c2a371', .013);
      // Ornamental inlay, not a label, quest marker or a new advertised shop.
      const a = p(center - .23, z), b = p(center + .23, z);
      edge(ctx, [a, b], '#aa925e', .012);
      const middle = p(center, z); face(ctx, [[middle[0], middle[1] - .045], [middle[0] + .045, middle[1]], [middle[0], middle[1] + .045], [middle[0] - .045, middle[1]]], '#c9b57d');
    }
    ctx.restore();
  }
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

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A clipped material plane preserves real roof slopes, including triangular hip ends. */
function roofPanel(
  ctx: CanvasRenderingContext2D, points: Point[], origin: Point, along: Point, across: Point,
  span: number, style: BuildingStyle, shade: string,
): void {
  face(ctx, points, style.roofColor, style.roofEdge, .023);
  ctx.save();
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
  const vx = across[0] - origin[0], vy = across[1] - origin[1], count = Math.max(1, Math.ceil(span / 2));
  ctx.save(); ctx.globalAlpha *= .46;
  for (let i = 0; i < count; i++) {
    const a = mix(origin, along, i / count), b = mix(origin, along, (i + 1) / count);
    drawMaterialPlane(ctx, MATERIALS.roofShingles, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, { x: a[0] + vx, y: a[1] + vy });
  }
  ctx.restore();
  face(ctx, points, shade);
  const rows = Math.max(3, Math.min(16, Math.ceil(Math.hypot(vx, vy) * 5)));
  for (let row = 1; row < rows; row++) {
    const a: Point = [origin[0] + vx * row / rows, origin[1] + vy * row / rows];
    const b: Point = [along[0] + vx * row / rows, along[1] + vy * row / rows];
    edge(ctx, [a, b], 'rgba(20,29,30,.27)', .019);
    edge(ctx, [[a[0], a[1] - .012], [b[0], b[1] - .012]], 'rgba(235,220,180,.15)', .009);
    const breaks = Math.ceil(span * 2.4);
    for (let joint = 0; joint < breaks; joint++) {
      const t = (joint + (row % 2) * .5) / breaks, p = mix(a, b, t);
      edge(ctx, [p, [p[0] - vx / rows, p[1] - vy / rows]], 'rgba(20,29,30,.20)', .010);
    }
  }
  ctx.restore();
}

/** Static roof geometry stays inside the occupied rectangle and the previous peak-height envelope. */
export function drawBuildingRoof(
  ctx: CanvasRenderingContext2D, width: number, depth: number, height: number, rise: number, style: BuildingStyle,
): Point {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const p = (u: number, v: number, z: number) => uv(u - .5, v - .5, z);
  const inset = style.roof === 'hipped' ? Math.min(width * .24, depth * .27) : 0;
  const peak = height + rise, a = p(0, 0, height), b = p(width, 0, height), c = p(width, depth, height), d = p(0, depth, height);
  const ridge0 = p(inset, depth / 2, peak), ridge1 = p(width - inset, depth / 2, peak);
  const surface = (u: number, v: number): number => {
    const t = Math.abs(v / depth - .5);
    const profile = style.roof === 'gambrel' ? (t <= .28 ? 1 - t / .28 * .32 : (.5 - t) / .22 * .68) : 1 - t * 2;
    const hip = inset ? Math.min(1, u / inset, (width - u) / inset) : 1;
    return height + rise * Math.max(0, Math.min(profile, hip));
  };
  if (style.roof === 'gambrel') {
    const z = height + rise * .68, back0 = p(0, depth * .22, z), back1 = p(width, depth * .22, z);
    const front0 = p(0, depth * .78, z), front1 = p(width, depth * .78, z);
    face(ctx, [a, d, front0, ridge0, back0], style.plaster, style.timber, .025);
    face(ctx, [b, c, front1, ridge1, back1], style.sidePlaster, style.timber, .025);
    roofPanel(ctx, [a, b, back1, back0], back0, back1, a, width, style, 'rgba(10,25,32,.24)');
    roofPanel(ctx, [back0, back1, ridge1, ridge0], ridge0, ridge1, back0, width, style, 'rgba(13,28,33,.12)');
    roofPanel(ctx, [ridge0, ridge1, front1, front0], ridge0, ridge1, front0, width, style, 'rgba(235,219,173,.09)');
    roofPanel(ctx, [front0, front1, c, d], front0, front1, d, width, style, 'rgba(22,39,34,.10)');
    edge(ctx, [b, back1, ridge1, front1, c], style.roofEdge, .060);
    edge(ctx, [front0, front1], style.roofLight, .025);
    for (const t of [.22, .5, .78]) edge(ctx, [p(width, depth * t, height + .03), p(width, depth * t, surface(width, depth * t) - .035)], style.timber, .048);
    edge(ctx, [p(width, depth * .23, height + .08), ridge1, p(width, depth * .77, height + .08)], style.timber, .036);
  } else {
    if (style.roof === 'gable') {
      face(ctx, [a, d, ridge0], style.plaster, style.timber, .025);
      face(ctx, [b, c, ridge1], style.sidePlaster, style.timber, .025);
    } else {
      roofPanel(ctx, [a, ridge0, d], a, d, ridge0, depth, style, 'rgba(22,37,35,.12)');
    }
    roofPanel(ctx, [a, b, ridge1, ridge0], p(0, depth / 2, peak), p(width, depth / 2, peak), a, width, style, 'rgba(10,25,32,.24)');
    roofPanel(ctx, [ridge0, ridge1, c, d], p(0, depth / 2, peak), p(width, depth / 2, peak), d, width, style, 'rgba(235,219,173,.08)');
    if (style.roof === 'hipped') {
      roofPanel(ctx, [b, c, ridge1], b, c, ridge1, depth, style, 'rgba(9,24,31,.18)');
      edge(ctx, [b, ridge1, c], style.roofLight, .032);
      edge(ctx, [a, ridge0, d], style.roofLight, .026);
    } else drawRoofJoinery(ctx, width, depth, height, rise);
  }
  // A consistent bevel anchors all three profiles to the same wall and eave coordinates.
  for (const [edgeA, edgeB] of [[d, c], [b, c]] as [Point, Point][]) {
    edge(ctx, [edgeA, edgeB], style.roofEdge, .074);
    edge(ctx, [[edgeA[0], edgeA[1] - .027], [edgeB[0], edgeB[1] - .027]], style.roofLight, .020);
  }
  edge(ctx, [ridge0, ridge1], style.roofEdge, .079);
  edge(ctx, [[ridge0[0], ridge0[1] - .028], [ridge1[0], ridge1[1] - .028]], style.roofLight, .029);

  // The chimney emerges from the actual slope, not a flat floating pedestal.
  const chimneyU = width * .73, chimneyV = depth * .37;
  const chimneyW = style.chimney === 'double' ? .56 : .36, chimneyD = .36;
  const u0 = chimneyU - chimneyW / 2, u1 = chimneyU + chimneyW / 2, v0 = chimneyV - chimneyD / 2, v1 = chimneyV + chimneyD / 2;
  const top = peak + .16;
  const ca = p(u0, v0, top), cb = p(u1, v0, top), cc = p(u1, v1, top), cd = p(u0, v1, top);
  const brick = style.chimney !== 'stone';
  face(ctx, [p(u1, v0, surface(u1, v0) - .02), p(u1, v1, surface(u1, v1) - .02), cc, cb], brick ? '#725947' : '#697b6c', '#39453d', .012);
  face(ctx, [p(u1, v1, surface(u1, v1) - .02), p(u0, v1, surface(u0, v1) - .02), cd, cc], brick ? '#a47a5f' : '#a2a589', '#39453d', .012);
  for (let z = surface(chimneyU, v1) + .09; z < top; z += .13) {
    edge(ctx, [p(u0, v1, z), p(u1, v1, z), p(u1, v0, z)], brick ? '#5d4c3f' : '#596b5f', .012);
    edge(ctx, [p(chimneyU, v1, z), p(chimneyU, v1, Math.min(top, z + .11))], 'rgba(239,215,170,.25)', .010);
  }
  face(ctx, [ca, cb, cc, cd], '#c4b998', '#49584a', .018);
  edge(ctx, [p(u0, v1, top - .04), p(u1, v1, top - .04), p(u1, v0, top - .04)], '#b6a27d', .046);
  const pots = style.chimney === 'double' ? [-.14, .14] : [0];
  for (const shift of pots) {
    const bottom = p(chimneyU + shift, chimneyV, top + .01), cap = p(chimneyU + shift, chimneyV, peak + .29);
    face(ctx, [[bottom[0] - .058, bottom[1]], [bottom[0] + .058, bottom[1]], [cap[0] + .067, cap[1]], [cap[0] - .067, cap[1]]], brick ? '#9a6f51' : '#a3a58a', '#4a5040', .010);
    ctx.beginPath(); ctx.ellipse(...cap, .069, .026, 0, 0, Math.PI * 2); ctx.fillStyle = '#293936'; ctx.fill();
    edge(ctx, [[cap[0] - .068, cap[1] - .006], [cap[0] + .065, cap[1] - .006]], '#ccb98b', .013);
  }

  // Front-facing dormers occupy roof space only. Their highest point never exceeds the main ridge.
  for (let i = 0; i < style.dormers; i++) {
    const center = width * (style.dormers === 2 ? [.3, .67][i] : .43), half = .46;
    const front = depth * .79, back = front - .62;
    const sill = surface(center, front) + .035, eave = Math.min(peak - .19, surface(center, back) + .10), tip = Math.min(peak - .015, eave + .20);
    if (eave - sill < .18) continue;
    const dl = p(center - half, front, sill), dr = p(center + half, front, sill);
    const tl = p(center - half, front, eave), tr = p(center + half, front, eave), ridge = p(center, front, tip);
    const bl = p(center - half, back, eave), br = p(center + half, back, eave), ridgeBack = p(center, back, tip);
    face(ctx, [dr, p(center + half, back, surface(center + half, back)), br, tr], style.sidePlaster, style.timber, .014);
    face(ctx, [dl, dr, tr, ridge, tl], style.plaster, style.timber, .019);
    face(ctx, [tl, bl, ridgeBack, ridge], style.roofColor, style.roofEdge, .027);
    face(ctx, [ridge, ridgeBack, br, tr], style.roofColor, style.roofEdge, .027);
    face(ctx, [ridge, ridgeBack, br, tr], 'rgba(11,27,32,.21)');
    edge(ctx, [tl, ridge, tr], style.roofLight, .029);
    edge(ctx, [ridge, ridgeBack], style.roofLight, .021);
    const centerZ = sill + (eave - sill) * .52, halfGlass = .18, halfHigh = Math.min(.13, (eave - sill) * .32);
    face(ctx, [p(center - halfGlass, front, centerZ - halfHigh), p(center + halfGlass, front, centerZ - halfHigh), p(center + halfGlass, front, centerZ + halfHigh), p(center - halfGlass, front, centerZ + halfHigh)], '#42666e', style.timber, .027);
    edge(ctx, [p(center, front, centerZ - halfHigh), p(center, front, centerZ + halfHigh)], '#bfad80', .016);
    edge(ctx, [p(center - halfGlass, front, centerZ), p(center + halfGlass, front, centerZ)], '#bfad80', .014);
    edge(ctx, [dl, dr], style.timberLight, .030);
  }
  const flue = p(chimneyU, chimneyV, peak + .30);
  ctx.restore();
  return flue;
}
