import type { Tileset } from '../../data/maps/types';
import type { IsoView } from './isometric';

/** Already-revealed, culled tiles supplied by either board. No game state is read. */
export interface IsoEnvironmentTile { readonly x: number; readonly y: number; readonly ch: string; readonly dim?: boolean; }
export interface IsoEnvironmentOptions { motion?: boolean; }
interface Frame { x: number; y: number; w: number; h: number; }
interface Field { mask: Path2D; visible: readonly IsoEnvironmentTile[]; byPosition: ReadonlyMap<string, IsoEnvironmentTile>; }

const TAU = Math.PI * 2;
const fields = new WeakMap<readonly IsoEnvironmentTile[], Field>();
let previousTiles: readonly IsoEnvironmentTile[] | null = null;
let previousField: Field | null = null;
let artwork: HTMLImageElement | null = null;
let frames: Frame[] | null = null;
let failed = false;

function seed(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + salt * 17, 374761393) ^ Math.imul(y + salt * 31, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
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
    artwork = new Image(); artwork.decoding = 'async';
    artwork.onerror = () => { failed = true; };
    artwork.src = `${import.meta.env.BASE_URL}art/environment.png`;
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
  const visible = tiles.filter(t => !t.dim && t.ch !== 'v');
  const mask = new Path2D();
  for (const tile of visible) {
    const [x, y] = ground(tile.x, tile.y);
    mask.moveTo(x, y - .253); mask.lineTo(x + .506, y); mask.lineTo(x, y + .253); mask.lineTo(x - .506, y); mask.closePath();
  }
  const field = { visible, mask, byPosition: new Map(visible.map(tile => [`${tile.x},${tile.y}`, tile])) }; fields.set(tiles, field);
  previousTiles = tiles; previousField = field; return field;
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
  if (!tiles.length) return;
  const field = fieldFor(tiles), t = opts.motion === false ? 0 : time;
  const outdoors = set === 'town' || set === 'forest' || set === 'ruins';
  ctx.save(); ctx.translate(view.originX, view.originY); ctx.scale(view.tileWidth, view.tileWidth); ctx.clip(field.mask);
  // Long, soft canopy shadows put the props in the same light as the ground.
  for (const tile of field.visible) {
    const [x, y] = ground(tile.x, tile.y), n = seed(tile.x, tile.y);
    if (tile.ch === 'T' || tile.ch === 'L') {
      oval(ctx, x + .31, y + .22, .83, .24, 'rgba(10,30,33,.10)', -.12);
      oval(ctx, x + .25, y + .17, .64, .19, 'rgba(6,23,29,.12)', -.12);
      oval(ctx, x + .13, y + .075, .34, .115, 'rgba(6,18,24,.16)');
      if (outdoors) {
        sprite(ctx, tile.ch === 'L' || n < .4 ? 6 : n > .84 && set === 'forest' ? 3 : 11, x, y + .12, .34, n > .5);
        if (set === 'forest' && n > .6) sprite(ctx, 9, x - .19, y + .1, .17);
      }
    } else if (tile.ch === 'P') {
      oval(ctx, x + .27, y + .13, .48, .11, 'rgba(6,15,27,.19)', -.17);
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
      glow(ctx, x + .10, y + .06, (fire ? 1.65 : 1.20) * pulse, fire ? 'rgba(226,112,37,.15)' : 'rgba(245,184,78,.13)');
      glow(ctx, x + .06, y + .04, .43, 'rgba(255,213,137,.10)');
    } else if (tile.ch === 'L') {
      glow(ctx, x, y, 2.0, 'rgba(233,179,93,.08)');
    } else if ((set === 'vault' || set === 'dome') && (tile.ch === '%' || tile.ch === 'P')) {
      glow(ctx, x, y, 1.10, 'rgba(135,114,228,.095)');
    }
  }
  ctx.restore();
}

/** Restrained motes and water reflections, clipped to already-known floor. */
export function drawIsoAtmosphere(
  ctx: CanvasRenderingContext2D, tiles: readonly IsoEnvironmentTile[], view: IsoView, set: Tileset,
  time: number, opts: IsoEnvironmentOptions = {},
): void {
  if (!tiles.length) return;
  const field = fieldFor(tiles), t = opts.motion === false ? 0 : time;
  const arcane = set === 'vault' || set === 'dome', woodland = set === 'forest' || set === 'town';
  ctx.save(); ctx.translate(view.originX, view.originY); ctx.scale(view.tileWidth, view.tileWidth); ctx.clip(field.mask);
  for (const tile of field.visible) {
    const n = seed(tile.x, tile.y, 17), [x, y] = ground(tile.x, tile.y);
    if ((tile.ch === 'w' || tile.ch === '~') && n < .27) {
      const drift = opts.motion === false ? 0 : Math.sin(t / 2700 + n * TAU) * .03;
      ctx.beginPath(); ctx.moveTo(x - .17, y + drift); ctx.quadraticCurveTo(x - .04, y - .014 + drift, x + .13, y + drift);
      ctx.strokeStyle = tile.ch === 'w' ? 'rgba(189,222,199,.22)' : 'rgba(146,196,210,.16)';
      ctx.lineWidth = .006; ctx.stroke();
    }
    if (n > .036 || tile.ch === 'W' || tile.ch === '#' || tile.ch === 'a') continue;
    const phase = n * 530, lift = opts.motion === false ? .24 : .17 + (Math.sin(t / 4100 + phase) + 1) * .10;
    const drift = opts.motion === false ? 0 : Math.sin(t / 5200 + phase) * .16;
    const alpha = opts.motion === false ? .35 : .25 + .20 * Math.sin(t / 2300 + phase) ** 2;
    const color = arcane ? `rgba(185,171,243,${alpha})` : woodland ? `rgba(229,217,143,${alpha})` : `rgba(202,200,181,${alpha * .5})`;
    if (woodland || arcane) glow(ctx, x + drift, y - lift, .075, arcane ? 'rgba(154,138,222,.065)' : 'rgba(222,202,132,.07)', 1);
    oval(ctx, x + drift, y - lift, .009, .009, color);
  }
  ctx.restore();
}
