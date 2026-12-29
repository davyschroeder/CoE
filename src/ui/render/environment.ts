import type { Lighting, Tileset } from '../../data/maps/types';
import type { IsoView } from './isometric';
import { sceneLight, sceneryTime, scenerySeed as seed, type SceneLight } from './sceneAtmosphere';
import { artImage } from './artLoader';

/** Already-revealed, culled tiles supplied by either board. No game state is read. */
export interface IsoEnvironmentTile { readonly x: number; readonly y: number; readonly ch: string; readonly dim?: boolean; }
export interface EnvironmentBuilding {
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  readonly id?: string; readonly height?: number;
}
export interface IsoEnvironmentOptions { motion?: boolean; lighting?: Lighting; buildings?: readonly EnvironmentBuilding[]; }
interface Frame { x: number; y: number; w: number; h: number; }
interface Shore { x: number; y: number; dx: number; dy: number; }
interface Field {
  mask: Path2D; waterMask: Path2D; visible: readonly IsoEnvironmentTile[];
  water: readonly IsoEnvironmentTile[]; trees: readonly IsoEnvironmentTile[]; shores: readonly Shore[];
  patches: readonly { x: number; y: number }[]; byPosition: ReadonlyMap<string, IsoEnvironmentTile>;
}

const TAU = Math.PI * 2;
const fields = new WeakMap<readonly IsoEnvironmentTile[], Field>();
let previousTiles: readonly IsoEnvironmentTile[] | null = null;
let previousField: Field | null = null;
let artwork: HTMLImageElement | null = null;
let frames: Frame[] | null = null;
let failed = false;

function ground(x: number, y: number): [number, number] { return [(x - y) / 2, (x + y) / 4]; }
function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, angle = 0): void {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, TAU); ctx.fillStyle = color; ctx.fill();
}
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, squash = .55): void {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, squash);
  const g = ctx.createRadialGradient(0, 0, radius * .03, 0, 0, radius);
  g.addColorStop(0, color); g.addColorStop(.35, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(-radius, -radius, radius * 2, radius * 2); ctx.restore();
}

function atlas(): HTMLImageElement | null {
  if (failed || typeof Image === 'undefined') return null;
  if (!artwork) {
    artwork = artImage('environment.webp');
    artwork.onerror = () => { failed = true; };
    if (artwork.complete && !artwork.naturalWidth) failed = true;
  }
  if (!artwork.complete || artwork.naturalWidth < 8 || artwork.naturalHeight < 8) return null;
  if (!frames) {
    frames = [];
    let pixels: Uint8ClampedArray | undefined;
    try {
      const c = document.createElement('canvas'); c.width = artwork.naturalWidth; c.height = artwork.naturalHeight;
      const cx = c.getContext('2d', { willReadFrequently: true });
      if (cx) { cx.drawImage(artwork, 0, 0); pixels = cx.getImageData(0, 0, c.width, c.height).data; }
    } catch { /* Full cells are a safe fallback if an embedded view forbids readback. */ }
    for (let i = 0; i < 16; i++) {
      const x0 = Math.round(i % 4 * artwork.naturalWidth / 4), y0 = Math.round(Math.floor(i / 4) * artwork.naturalHeight / 4);
      const x1 = Math.round((i % 4 + 1) * artwork.naturalWidth / 4), y1 = Math.round((Math.floor(i / 4) + 1) * artwork.naturalHeight / 4);
      let left = x1, top = y1, right = x0, bottom = y0;
      if (pixels) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (pixels[(y * artwork.naturalWidth + x) * 4 + 3] > 24) {
          left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
        }
      }
      frames.push(pixels && right > left && bottom > top
        ? { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
        : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return artwork;
}

function sprite(ctx: CanvasRenderingContext2D, index: number, x: number, y: number, height: number, flip = false): boolean {
  const im = atlas(), f = frames?.[index];
  if (!im || !f) return false;
  const width = height * f.w / f.h;
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(im, f.x, f.y, f.w, f.h, -width / 2, -height, width, height);
  ctx.restore(); return true;
}

/** Low painted replacements retain the readability of existing difficult terrain. */
export function drawEnvironmentProp(
  ctx: CanvasRenderingContext2D, ch: string, x: number, y: number, width: number, set: Tileset, variant: number,
): boolean {
  if (![x, y, width, variant].every(Number.isFinite) || width <= 0) return false;
  let index: number, height: number;
  if (ch === 't') {
    index = set === 'forest' ? (variant % 3 ? 1 : 9) : variant % 3 ? 8 : 0;
    height = index === 9 ? .34 : .44;
  } else if (ch === '%') {
    index = set === 'vault' || set === 'dome' ? 12 : set === 'undercroft' ? 13
      : set === 'ruins' || set === 'cathedral' ? (variant % 3 === 0 ? 10 : variant % 3 === 1 ? 15 : 7)
      : set === 'forest' ? 2 : 7;
    height = index === 10 ? .44 : index === 12 ? .48 : index === 15 ? .40 : .37;
  } else return false;
  if (!atlas()) return false;
  oval(ctx, x + width * .04, y + width * .055, width * .29, width * .095, 'rgba(7,19,22,.23)');
  return sprite(ctx, index, x, y + width * .085, width * height, variant % 2 === 0);
}

function fieldFor(tiles: readonly IsoEnvironmentTile[]): Field {
  const cached = fields.get(tiles); if (cached) return cached;
  // Stationary cameras normally submit equivalent fresh arrays. Retain just one
  // previous footprint to avoid allocating a native clipping path every frame.
  if (previousField && previousTiles?.length === tiles.length && tiles.every((t, i) => {
    const old = previousTiles![i];
    return t.x === old.x && t.y === old.y && t.ch === old.ch && !!t.dim === !!old.dim;
  })) {
    previousTiles = tiles; fields.set(tiles, previousField); return previousField;
  }
  const visible = tiles.filter(t => !t.dim && t.ch !== 'v' && Number.isFinite(t.x) && Number.isFinite(t.y));
  const water = visible.filter(t => t.ch === 'w' || t.ch === '~');
  const mask = floorMask(visible), waterMask = floorMask(water);
  const byPosition = new Map(visible.map(tile => [`${tile.x},${tile.y}`, tile]));
  const shores: Shore[] = [];
  for (const tile of water) for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const neighbor = byPosition.get(`${tile.x + dx},${tile.y + dy}`);
    if (neighbor && neighbor.ch !== 'w' && neighbor.ch !== '~') shores.push({ x: tile.x, y: tile.y, dx, dy });
  }
  const blocks = new Map<string, { x: number; y: number }>();
  for (const tile of visible) {
    const x = Math.floor(tile.x / 4), y = Math.floor(tile.y / 4), key = `${x},${y}`;
    if (!blocks.has(key)) blocks.set(key, { x: x * 4 + 1.5 + seed(x, y, 35), y: y * 4 + 1 + seed(x, y, 36) });
  }
  const field = { visible, mask, waterMask, water, shores, patches: [...blocks.values()],
    trees: visible.filter(t => t.ch === 'T' || t.ch === 'L'), byPosition }; fields.set(tiles, field);
  previousTiles = tiles; previousField = field; return field;
}

/** Merge only adjacent known cells. A compact clip has the same floor coverage
 * and holes, without asking the canvas to rasterize hundreds of diamond seams. */
function floorMask(tiles: readonly IsoEnvironmentTile[]): Path2D {
  const path = new Path2D(), rows = new Map<number, Set<number>>();
  for (const tile of tiles) {
    let row = rows.get(tile.y);
    if (!row) { row = new Set(); rows.set(tile.y, row); }
    row.add(tile.x);
  }
  type Rect = { x: number; y: number; endX: number; endY: number };
  let active = new Map<string, Rect>();
  const paint = (r: Rect) => {
    const corners = [ground(r.x - .502, r.y - .502), ground(r.endX + .502, r.y - .502),
      ground(r.endX + .502, r.endY + .502), ground(r.x - .502, r.endY + .502)];
    path.moveTo(...corners[0]); for (let i = 1; i < corners.length; i++) path.lineTo(...corners[i]); path.closePath();
  };
  for (const [y, values] of [...rows].sort((a, b) => a[0] - b[0])) {
    const columns = [...values].sort((a, b) => a - b), next = new Map<string, Rect>();
    for (let i = 0; i < columns.length; i++) {
      const x = columns[i]; let endX = x;
      while (i + 1 < columns.length && columns[i + 1] === endX + 1) endX = columns[++i];
      const key = `${x},${endX}`, prior = active.get(key);
      if (prior && prior.endY === y - 1) { prior.endY = y; next.set(key, prior); active.delete(key); }
      else next.set(key, { x, y, endX, endY: y });
    }
    for (const rect of active.values()) paint(rect);
    active = next;
  }
  for (const rect of active.values()) paint(rect);
  return path;
}

const rgba = (color: string, alpha: number): string => `rgba(${color},${Math.max(0, Math.min(1, alpha))})`;
function validView(view: IsoView): boolean {
  return Number.isFinite(view.tileWidth) && view.tileWidth > 0 && Number.isFinite(view.originX) && Number.isFinite(view.originY);
}
function polygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], color: string): void {
  if (points.length < 3) return;
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

/** Small coherent pools, rather than a screen-sized colored or fog overlay. */
function ambientGround(ctx: CanvasRenderingContext2D, field: Field, set: Tileset, light: SceneLight): void {
  const outside = set === 'town' || set === 'forest' || set === 'ruins';
  const warm = light.lighting === 'day' || light.lighting === 'dusk';
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const patch of field.patches) {
    const n = seed(patch.x, patch.y, 47);
    if (n > (set === 'forest' ? .69 : .48)) continue;
    const [x, y] = ground(patch.x, patch.y);
    const intensity = light.strength * (outside ? .84 : .37);
    glow(ctx, x - .45, y - .12, 2.45 + n, rgba(warm && outside ? light.warm : light.cool, intensity), .48);
    if (outside) glow(ctx, x + 1.15, y + .42, 1.9, rgba(light.cool, intensity * .32), .38);
  }
  ctx.restore();
}

function canopyShadows(ctx: CanvasRenderingContext2D, field: Field, light: SceneLight, time: number): void {
  for (const tree of field.trees) {
    const [x, y] = ground(tree.x, tree.y), n = seed(tree.x, tree.y, 28);
    oval(ctx, x + .055, y + .035, .26, .084, rgba(light.shadow, .23));
    // Distant overlapping crowns need fewer gradients, not extra haze. The
    // seeded subset stays fixed as the camera moves; every trunk keeps contact.
    if (tree.ch !== 'L' && seed(tree.x, tree.y, 81) > .67) continue;
    const height = tree.ch === 'L' ? 1.68 : 1.22 + n * .24;
    const rustle = Math.sin(time / 5700 + n * TAU) * .016;
    const dx = light.shadowX * height * light.shadowLength, dy = light.shadowY * height * light.shadowLength;
    // The soft crown and its narrower trunk share the architecture's light direction.
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * .8, y + dy * .8);
    ctx.strokeStyle = rgba(light.shadow, .12); ctx.lineWidth = .075; ctx.lineCap = 'round'; ctx.stroke();
    glow(ctx, x + dx * .73 + rustle, y + dy * .73, .98 + n * .24, rgba(light.shadow, light.canopy * 1.15), .38);
    // Gaps in the canopy catch a few soft leaf-shaped pools; each stays world-anchored.
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const sun = light.lighting === 'day' || light.lighting === 'dusk';
    for (let i = 0; i < 3; i++) {
      if (seed(tree.x, tree.y, 71 + i) > .62) continue;
      const a = seed(tree.x, tree.y, 41 + i) * TAU, r = .28 + seed(tree.x, tree.y, 53 + i) * .44;
      const px = x + dx * .7 + Math.cos(a) * r + rustle, py = y + dy * .7 + Math.sin(a) * r * .38;
      glow(ctx, px, py, .12 + seed(tree.x, tree.y, 63 + i) * .13,
        rgba(sun ? light.warm : light.cool, light.strength * (sun ? .82 : .48)), .46);
    }
    ctx.restore();
  }
}

function hull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a: [number, number], b: [number, number], c: [number, number]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const side = (order: [number, number][]) => {
    const out: [number, number][] = [];
    for (const point of order) { while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], point) <= 0) out.pop(); out.push(point); }
    out.pop(); return out;
  };
  return [...side(sorted), ...side([...sorted].reverse())];
}

function buildingShadows(ctx: CanvasRenderingContext2D, field: Field, buildings: readonly EnvironmentBuilding[], light: SceneLight): void {
  for (const b of buildings) {
    if (![b.x, b.y, b.w, b.h].every(Number.isFinite) || b.w <= 0 || b.h <= 0) continue;
    // A wholly hidden building cannot announce its shape by casting into known ground.
    if (!field.visible.some(t => (t.ch === 'W' || t.ch === 'D') && t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h)) continue;
    const height = Number.isFinite(b.height) && b.height! > 0 ? Math.min(5, b.height!) : .95 + Math.min(5, b.w, b.h) * .18;
    const dx = light.shadowX * height * light.shadowLength, dy = light.shadowY * height * light.shadowLength;
    const corners = [ground(b.x - .5, b.y - .5), ground(b.x + b.w - .5, b.y - .5),
      ground(b.x + b.w - .5, b.y + b.h - .5), ground(b.x - .5, b.y + b.h - .5)];
    const outline = hull([...corners, ...corners.map(([x, y]) => [x + dx, y + dy] as [number, number])]);
    const cx = outline.reduce((n, p) => n + p[0], 0) / outline.length, cy = outline.reduce((n, p) => n + p[1], 0) / outline.length;
    // Feathered silhouettes avoid a hard black polygon at the end of a long dusk shadow.
    for (const [expand, alpha] of [[1.065, .035], [1.028, .05], [1, light.lighting === 'dusk' ? .145 : .105]]) {
      polygon(ctx, outline.map(([x, y]) => [cx + (x - cx) * expand, cy + (y - cy) * expand]), rgba(light.shadow, alpha));
    }
  }
}

/** Cathedral glass and doorway light remain floor paint, beneath every figure and target. */
function architecturalLight(ctx: CanvasRenderingContext2D, field: Field, set: Tileset, light: SceneLight): void {
  const sacred = set === 'cathedral' || set === 'dome' || set === 'vault';
  if (!sacred && set !== 'interior') return;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const tile of field.visible) {
    const n = seed(tile.x, tile.y, 82);
    if (!(tile.ch === 'D' || sacred && tile.ch === '#' && n < .24)) continue;
    const open = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([dx, dy]) => {
      const t = field.byPosition.get(`${tile.x + dx},${tile.y + dy}`);
      return t && '.,:=_+sw%h'.includes(t.ch);
    });
    if (!open) continue;
    const [x, y] = ground(tile.x, tile.y), [vx, vy] = ground(open[0], open[1]);
    const length = sacred ? 4.7 + n * 2 : 2.8, endX = x + vx * length, endY = y + vy * length;
    const color = sacred ? light.cool : light.warm;
    const gradient = ctx.createLinearGradient(x, y, endX, endY);
    gradient.addColorStop(0, rgba(color, sacred ? .15 : .18)); gradient.addColorStop(.55, rgba(color, .095)); gradient.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.moveTo(x - vy * .32, y + vx * .32); ctx.lineTo(x + vy * .32, y - vx * .32);
    ctx.lineTo(endX + vy * 1.65, endY - vx * 1.65); ctx.lineTo(endX - vy * 1.65, endY + vx * 1.65); ctx.closePath(); ctx.fill();
    if (sacred) {
      glow(ctx, x + vx * 2.7 - vy * .30, y + vy * 2.7 + vx * .30, .65, 'rgba(175,133,132,.07)', .40);
      glow(ctx, x + vx * 3.25 + vy * .28, y + vy * 3.25 - vx * .28, .74, rgba(light.cool, .09), .38);
      ctx.save(); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(light.shadow, .14); ctx.lineWidth = .026;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(endX, endY); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function waterSurface(ctx: CanvasRenderingContext2D, field: Field, light: SceneLight, time: number): void {
  if (!field.water.length) return;
  ctx.save(); ctx.clip(field.waterMask);
  ctx.globalCompositeOperation = 'screen'; ctx.lineCap = 'round';
  for (const tile of field.water) {
    const [x, y] = ground(tile.x, tile.y), n = seed(tile.x, tile.y, 17), phase = seed(tile.x, tile.y, 73) * TAU;
    const drift = Math.sin(time / 3700 + phase) * .024, shallow = tile.ch === 'w';
    if (n < .42) glow(ctx, x + .1, y + .02, .44, rgba(light.water, shallow ? .065 : .043), .40);
    if (n < .70) {
      // Broken horizontal glints read as reflected sky instead of glowing tile borders.
      ctx.strokeStyle = rgba(light.water, .15 + .12 * Math.sin(time / 2900 + phase) ** 2); ctx.lineWidth = .009;
      ctx.beginPath(); ctx.moveTo(x - .18 + n * .08, y + drift);
      ctx.quadraticCurveTo(x - .025, y - .018 + drift, x + .15 - n * .08, y + .006 + drift); ctx.stroke();
    }
    if (n < .28) {
      const pulse = (time / 6200 + n * 7) % 1, radius = .045 + pulse * .18;
      ctx.strokeStyle = rgba(light.water, Math.sin(pulse * Math.PI) * .17); ctx.lineWidth = .006;
      ctx.beginPath(); ctx.ellipse(x - .08, y + .04, radius, radius * .40, 0, .15, TAU - .35); ctx.stroke();
    }
    if (shallow && n > .26 && n < .73) {
      // Low-contrast moving caustic arcs stay inside shallow-water cells.
      ctx.strokeStyle = rgba(light.water, .085); ctx.lineWidth = .008;
      for (let i = 0; i < 3; i++) {
        const yy = y - .075 + i * .064, shift = Math.sin(time / 4900 + phase + i) * .026;
        ctx.beginPath(); ctx.moveTo(x - .22 + shift, yy);
        ctx.bezierCurveTo(x - .09, yy + .07, x + .035, yy - .05, x + .19 - shift, yy + .005); ctx.stroke();
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const shore of field.shores) {
    const cx = shore.x + shore.dx * .5, cy = shore.y + shore.dy * .5;
    const a = shore.dx ? ground(cx, cy - .5) : ground(cx - .5, cy);
    const b = shore.dx ? ground(cx, cy + .5) : ground(cx + .5, cy);
    const [ix, iy] = ground(-shore.dx * .045, -shore.dy * .045);
    ctx.strokeStyle = rgba(light.shadow, .32); ctx.lineWidth = .027;
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    const wave = Math.sin(time / 3600 + seed(shore.x, shore.y, 21) * TAU) * .010;
    ctx.strokeStyle = rgba(light.water, .24); ctx.lineWidth = .009;
    ctx.beginPath(); ctx.moveTo(a[0] + ix, a[1] + iy);
    ctx.quadraticCurveTo((a[0] + b[0]) / 2 + ix, (a[1] + b[1]) / 2 + iy + wave, b[0] + ix, b[1] + iy); ctx.stroke();
  }
  ctx.restore();
}

/**
 * World-anchored dressing and light, drawn once all floors exist. Broad shadows
 * can cross tile edges, but the revealed-floor mask keeps fog and void intact.
 * Movement/target highlights and all actors are painted after this pass.
 */
export function drawIsoEnvironment(
  ctx: CanvasRenderingContext2D, tiles: readonly IsoEnvironmentTile[], view: IsoView, set: Tileset,
  time: number, opts: IsoEnvironmentOptions = {},
): void {
  if (!tiles.length || !validView(view)) return;
  const field = fieldFor(tiles), t = sceneryTime(time, opts.motion !== false);
  if (!field.visible.length) return;
  const light = sceneLight(set, opts.lighting);
  const outdoors = set === 'town' || set === 'forest' || set === 'ruins';
  ctx.save(); ctx.translate(view.originX, view.originY); ctx.scale(view.tileWidth, view.tileWidth); ctx.clip(field.mask);
  ctx.globalCompositeOperation = 'source-over';
  ambientGround(ctx, field, set, light);
  canopyShadows(ctx, field, light, t);
  buildingShadows(ctx, field, opts.buildings ?? [], light);
  architecturalLight(ctx, field, set, light);
  waterSurface(ctx, field, light, t);
  // Low painted dressing shares the same world positions as the map's props.
  for (const tile of field.visible) {
    const [x, y] = ground(tile.x, tile.y), n = seed(tile.x, tile.y);
    if (tile.ch === 'T' || tile.ch === 'L') {
      if (outdoors) {
        sprite(ctx, tile.ch === 'L' || n < .4 ? 6 : n > .84 && set === 'forest' ? 3 : 11, x, y + .12, .34, n > .5);
        if (set === 'forest' && n > .6) sprite(ctx, 9, x - .19, y + .1, .17);
      }
    } else if (tile.ch === 'P') {
      oval(ctx, x + light.shadowX * .43, y + light.shadowY * .43, .48 * light.shadowLength, .11, rgba(light.shadow, .19), -.17);
    } else if (tile.ch === '#' && n > .62) {
      // Contact depth only: building-sized shadows belong to exact footprints.
      oval(ctx, x + .10, y + .08, .43, .105, 'rgba(8,18,24,.13)');
    }
    if ((tile.ch === ',' || set === 'forest' && tile.ch === '.') && n < .20) {
      const index = set === 'forest' ? (n < .06 ? 9 : 6) : n < .055 ? 8 : 0;
      sprite(ctx, index, x + .12 * (seed(tile.x, tile.y, 4) - .5), y + .075, index === 6 ? .19 : .20, n < .1);
    } else if (tile.ch === 'w' && outdoors && n < .28) {
      const bank = [[-1, 0], [0, -1], [1, 0], [0, 1]].find(([dx, dy]) => {
        const neighbor = field.byPosition.get(`${tile.x + dx},${tile.y + dy}`);
        return neighbor && (',Ttn'.includes(neighbor.ch) || set === 'forest' && neighbor.ch === '.');
      });
      if (bank) {
        const [bx, by] = ground(bank[0] * .38, bank[1] * .38);
        sprite(ctx, 4, x + bx, y + by + .04, .28, n < .1);
      } else if (n < .18) sprite(ctx, 5, x + .02, y + .07, .21, n < .1);
    } else if (tile.ch === 'A' && !outdoors) {
      sprite(ctx, 14, x - .22, y + .08, .18);
    } else if (tile.ch === ':' && outdoors && n < .10) {
      sprite(ctx, 6, x, y + .08, .16, n < .05);
    } else if ((set === 'ruins' || set === 'undercroft') && tile.ch === '.' && n < .07) {
      sprite(ctx, 7, x, y + .075, .13, n < .04);
    }
  }
  // Light pools stay below overlays: a glowing brazier cannot hide a danger tile.
  ctx.globalCompositeOperation = 'screen';
  for (const tile of field.visible) {
    const [x, y] = ground(tile.x, tile.y), phase = seed(tile.x, tile.y, 6) * TAU;
    if ('lfFA'.includes(tile.ch)) {
      const pulse = 1 + (opts.motion === false ? 0 : Math.sin(t / 650 + phase) * .045);
      const fire = tile.ch === 'F' || tile.ch === 'f';
      const afterDark = light.lighting === 'night' || light.lighting === 'dark' || light.lighting === 'fog';
      glow(ctx, x + .10, y + .06, (fire ? 1.80 : 1.45) * pulse,
        rgba(fire ? '232,124,44' : light.warm, afterDark ? .20 : .15));
      glow(ctx, x + .06, y + .04, .47, 'rgba(255,218,156,.13)');
    } else if (tile.ch === 'L') {
      glow(ctx, x, y, 2.0, 'rgba(233,179,93,.08)');
    } else if ((set === 'vault' || set === 'dome') && (tile.ch === '%' || tile.ch === 'P')) {
      glow(ctx, x, y, 1.10, 'rgba(135,114,228,.095)');
    }
  }
  ctx.restore();
}

/** Sparse depth motes only: water and broad light stay beneath actors and targeting. */
export function drawIsoAtmosphere(
  ctx: CanvasRenderingContext2D, tiles: readonly IsoEnvironmentTile[], view: IsoView, set: Tileset,
  time: number, opts: IsoEnvironmentOptions = {},
): void {
  if (!tiles.length || !validView(view)) return;
  const field = fieldFor(tiles), t = sceneryTime(time, opts.motion !== false);
  if (!field.visible.length) return;
  const light = sceneLight(set, opts.lighting);
  const arcane = set === 'vault' || set === 'dome', woodland = set === 'forest' || set === 'town';
  ctx.save(); ctx.translate(view.originX, view.originY); ctx.scale(view.tileWidth, view.tileWidth); ctx.clip(field.mask);
  ctx.globalCompositeOperation = 'source-over';
  for (const tile of field.visible) {
    const n = seed(tile.x, tile.y, 17), [x, y] = ground(tile.x, tile.y);
    if (n > (woodland ? .047 : .035) || 'W#a'.includes(tile.ch)) continue;
    const phase = seed(tile.x, tile.y, 92) * TAU;
    const lift = .20 + (Math.sin(t / 5100 + phase) + 1) * .12, drift = Math.sin(t / 6200 + phase) * .12;
    const alpha = .20 + .19 * Math.sin(t / 3700 + phase) ** 2;
    const color = rgba(light.motes, alpha * (woodland || arcane || set === 'cathedral' ? 1 : .65));
    if (woodland || arcane) glow(ctx, x + drift, y - lift, .065, rgba(light.motes, .055), 1);
    oval(ctx, x + drift, y - lift, .010 + n * .035, .010 + n * .035, color);
  }
  ctx.restore();
}
