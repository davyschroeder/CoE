import type { MiniatureAction } from './miniatureAnimation';
import { DIRECTIONAL_SHEETS, type MiniatureAppearance } from './miniatureAppearance';
import { articulateMiniaturePoint, fitMiniatureMesh, hoverMiniatureTransform, type MiniatureRig } from './miniatureRig';
import { drawPaintedAnimation, preparePaintedAnimation } from './paintedAnimationAtlas';

/** Screen compass, clockwise from the front: S, SW, W, NW, N, NE, E, SE. */
export type DirectionIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface DirectionalMiniatureOptions {
  facing?: number;
  color?: string;
  effectColor?: string;
  /** false or 0: no articulation; true or 1: full; between: calmer (reduced motion). */
  motion?: boolean | number;
  gait?: { distance: number; moving: boolean };
  action?: { kind: MiniatureAction; progress: number };
}
interface Frame {
  x: number; y: number; w: number; h: number;
  anchorX: number; anchorY: number; bodyFraction: number;
  footLeft: number; footRight: number;
}
interface Sheet { image: HTMLImageElement; ready: boolean; failed: boolean; frames: Frame[] | null; }
interface Kinematics { step: number; dx: number; dy: number; strike: number; cast: number; }
const TAU = Math.PI * 2;
const sheets = new Map<string, Sheet>();
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const finite = (n: number | undefined, fallback = 0): number => n !== undefined && Number.isFinite(n) ? n : fallback;

/** Accept radians from the displayed travel/target vector, without touching game state. */
export function directionIndex(facing = Math.PI / 2): DirectionIndex {
  const step = Math.round((finite(facing, Math.PI / 2) - Math.PI / 2) / (Math.PI / 4));
  return ((step % 8 + 8) % 8) as DirectionIndex;
}

function readFrames(image: HTMLImageElement): Frame[] {
  const cellW = image.naturalWidth / 8, cellH = image.naturalHeight / 4;
  const frames: Frame[] = [];
  let pixels: Uint8ClampedArray | undefined;
  try {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) { ctx.drawImage(image, 0, 0); pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data; }
    }
  } catch { /* Fixed full-cell anchoring still works if a host disallows readback. */ }
  for (let row = 0; row < 4; row++) {
    const rowFrames: Frame[] = [];
    const heights: number[] = [];
    for (let col = 0; col < 8; col++) {
      const x = col * cellW + .5, y = row * cellH + .5, w = cellW - 1, h = cellH - 1;
      let top = Math.ceil(y + h), bottom = Math.floor(y), count = 0;
      if (pixels) for (let py = Math.ceil(y); py < y + h; py++) for (let px = Math.ceil(x); px < x + w; px++) {
        if (pixels[(py * image.naturalWidth + px) * 4 + 3] > 48) { top = Math.min(top, py); bottom = Math.max(bottom, py); count++; }
      }
      let anchorX = .5, anchorY = .92, bodyFraction = .82;
      let footLeft = -.19 * bodyFraction, footRight = .19 * bodyFraction;
      if (pixels && count > 12 && bottom > top) {
        anchorY = clamp((bottom + 1 - y) / h, .4, 1);
        bodyFraction = clamp((bottom - top + 1) / h, .25, .98);
        // Anchor on the lower silhouette mass, not a sword, staff or cape width.
        // Each view may be padded differently, but no view is scaled separately.
        let mass = 0, weightedX = 0, footTotal = 0;
        const footMass = new Float64Array(Math.ceil(w) + 1);
        const band = top + (bottom - top) * .82;
        for (let py = Math.ceil(band); py <= bottom; py++) for (let px = Math.ceil(x); px < x + w; px++) {
          const alpha = pixels[(py * image.naturalWidth + px) * 4 + 3];
          if (alpha > 96) {
            mass += alpha; weightedX += (px + .5 - x) * alpha;
            if (py >= top + (bottom - top) * .88) { footMass[Math.floor(px - x)] += alpha; footTotal += alpha; }
          }
        }
        if (mass) anchorX = clamp(weightedX / mass / w, .14, .86);
        // Protect this view's actual feet/hem, including asymmetrically padded
        // side views. Trim thin outlying staffs/blades from the mass quantiles.
        if (footTotal) {
          let sum = 0, first = 0, last = footMass.length - 1;
          for (let px = 0; px < footMass.length; px++) {
            sum += footMass[px];
            if (sum < footTotal * .12) first = px + 1;
            if (sum >= footTotal * .88) { last = px; break; }
          }
          footLeft = (first - anchorX * w) / h;
          footRight = (last + 1 - anchorX * w) / h;
        }
      }
      rowFrames.push({ x, y, w, h, anchorX, anchorY, bodyFraction, footLeft, footRight }); heights.push(bodyFraction);
    }
    heights.sort((a, b) => a - b);
    const commonHeight = (heights[3] + heights[4]) / 2;
    for (const frame of rowFrames) {
      frame.bodyFraction = commonHeight; frame.footLeft /= commonHeight; frame.footRight /= commonHeight;
      frames.push(frame);
    }
  }
  return frames;
}

function sheetFor(name: MiniatureAppearance['sheet']): Sheet | null {
  // The explicit page manifest bounds decoded artwork and prevents per-token caches.
  if (!DIRECTIONAL_SHEETS.includes(name) || typeof Image === 'undefined') return null;
  let sheet = sheets.get(name);
  if (!sheet) {
    const image = new Image();
    sheet = { image, ready: false, failed: false, frames: null }; sheets.set(name, sheet);
    const entry = sheet;
    image.decoding = 'async';
    image.onload = () => {
      entry.ready = image.naturalWidth >= 16 && image.naturalHeight >= 8;
      entry.failed = !entry.ready;
    };
    image.onerror = () => { entry.failed = true; };
    image.src = `${import.meta.env.BASE_URL}art/directional/${name}.webp`;
    if (image.complete && image.naturalWidth >= 16 && image.naturalHeight >= 8) entry.ready = true;
  }
  if (!sheet.ready || sheet.failed) return null;
  if (!sheet.frames) sheet.frames = readFrames(sheet.image);
  return sheet;
}

function kinematics(options: DirectionalMiniatureOptions, index: DirectionIndex): Kinematics {
  const angle = Math.PI / 2 + index * Math.PI / 4;
  const scale = options.motion === false ? 0 : typeof options.motion === 'number' ? clamp(finite(options.motion, 1), 0, 1) : 1;
  const enabled = scale > 0;
  const step = enabled && options.gait?.moving ? Math.sin(finite(options.gait.distance) * Math.PI) * scale : 0;
  const p = clamp(finite(options.action?.progress), 0, 1);
  const active = enabled && p > 0 && p < 1;
  let strike = 0, cast = 0;
  if (active && options.action?.kind === 'attack') {
    strike = p < .20 ? -.35 * Math.sin(p / .20 * Math.PI / 2)
      : p < .44 ? -.35 + 1.35 * Math.sin((p - .20) / .24 * Math.PI / 2)
      : Math.cos((p - .44) / .56 * Math.PI / 2);
  } else if (active && options.action?.kind === 'cast') cast = Math.sin(p * Math.PI);
  return { step, dx: Math.cos(angle), dy: Math.sin(angle), strike: strike * scale, cast: cast * scale };
}

interface MeshPoint { x: number; y: number; }

/** Adjacent triangles share vertices, so a boot, robe or staff can never split. */
function meshTriangle(
  ctx: CanvasRenderingContext2D, draw: () => void,
  a: MeshPoint, b: MeshPoint, c: MeshPoint, aa: MeshPoint, bb: MeshPoint, cc: MeshPoint,
): void {
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
  const determinant = bx * cy - cx * by;
  if (Math.abs(determinant) < .00001) return;
  const ux = bb.x - aa.x, uy = bb.y - aa.y, vx = cc.x - aa.x, vy = cc.y - aa.y;
  const xx = (ux * cy - vx * by) / determinant, xy = (vx * bx - ux * cx) / determinant;
  const yx = (uy * cy - vy * by) / determinant, yy = (vy * bx - uy * cx) / determinant;
  const centerX = (aa.x + bb.x + cc.x) / 3, centerY = (aa.y + bb.y + cc.y) / 3;
  ctx.save(); ctx.beginPath();
  // Subpixel overlap seals antialiased triangle edges. Translucent hovering
  // bodies use the unsliced single-image path below instead of this mesh.
  for (const [i, point] of [aa, bb, cc].entries()) {
    const dx = point.x - centerX, dy = point.y - centerY, length = Math.hypot(dx, dy) || 1;
    const x = point.x + dx / length * .35, y = point.y + dy / length * .35;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.clip();
  ctx.transform(xx, yx, xy, yy, aa.x - xx * a.x - xy * a.y, aa.y - yx * a.x - yy * a.y);
  draw(); ctx.restore();
}

function painted(
  ctx: CanvasRenderingContext2D, sheet: Sheet, frame: Frame, height: number,
  appearance: MiniatureAppearance, motion: Kinematics,
): void {
  const cellH = height / frame.bodyFraction, cellW = cellH * frame.w / frame.h;
  const left = -cellW * frame.anchorX, top = -cellH * frame.anchorY;
  const draw = (): void => { ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, left, top, cellW, cellH); };
  const active = Math.abs(motion.step) + Math.abs(motion.strike) + motion.cast > .0001;
  if (!active) { draw(); return; }
  const rig: MiniatureRig = { kind: appearance.motion, ...motion, footLeft: frame.footLeft, footRight: frame.footRight };
  if (appearance.motion === 'hover') {
    ctx.save(); ctx.transform(...hoverMiniatureTransform(rig)); draw(); ctx.restore(); return;
  }
  const animal = appearance.motion === 'quadruped' || appearance.motion === 'crawler';
  const right = left + cellW;
  // Forty triangles for walking, fifty during a hand action. Vertices sit on shoulders,
  // knees and both feet instead of spreading a subpixel gait across the torso.
  const handAction = !animal && (Math.abs(motion.strike) + motion.cast > .0001);
  const bodyLeft = Math.min(-.14, frame.footLeft - .045), bodyRight = Math.max(.14, frame.footRight + .045);
  const columns = handAction ? [bodyLeft - .14, bodyLeft, bodyRight, bodyRight + .14] : [-.26, -.08, .08, .26];
  const xs = [left, ...columns.map(x => clamp(x * height, left, right)), right]
    .filter((x, i, values) => i === 0 || x - values[i - 1] > .001);
  const bottom = top + cellH;
  const rows = handAction ? [-.74, -.36, -.16, -.06] : [animal ? -.65 : -.74, -.36, -.16];
  const ys = [top, ...rows.map(y => clamp(y * height, top, bottom)), bottom]
    .filter((y, i, values) => i === 0 || y - values[i - 1] > .001);
  const source = ys.map(y => xs.map(x => ({ x, y })));
  const target = fitMiniatureMesh(source, source.map(row => row.map(p => {
    const point = articulateMiniaturePoint({ x: p.x / height, y: p.y / height }, rig);
    return { x: point.x * height, y: point.y * height };
  })));
  for (let row = 0; row < ys.length - 1; row++) for (let col = 0; col < xs.length - 1; col++) {
    const a = source[row][col], b = source[row][col + 1], c = source[row + 1][col], d = source[row + 1][col + 1];
    const aa = target[row][col], bb = target[row][col + 1], cc = target[row + 1][col], dd = target[row + 1][col + 1];
    meshTriangle(ctx, draw, a, b, c, aa, bb, cc);
    meshTriangle(ctx, draw, b, d, c, bb, dd, cc);
  }
}

function line(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], color: string, width: number): void {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function shape(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], color: string): void {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fillStyle = color; ctx.fill();
}

/** Temporary art uses facing-aware geometry, never an old portrait or based token. */
function procedural(ctx: CanvasRenderingContext2D, height: number, appearance: MiniatureAppearance, motion: Kinematics, color: string): void {
  ctx.save(); ctx.scale(height, height);
  const { dx, dy, step } = motion;
  const point = (side: number, forward: number, z = 0): [number, number] => [dy * side + dx * forward, -dx * side * .44 + dy * forward * .44 - z];
  if (appearance.motion === 'crawler' || appearance.motion === 'quadruped') {
    const crawler = appearance.motion === 'crawler', legs = crawler ? 5 : 2;
    for (const side of [-1, 1]) for (let i = 0; i < legs; i++) {
      const along = crawler ? -.31 + i * .14 : i ? .28 : -.28;
      const stride = Math.sin(step * 1.5 + i * 1.7 + side) * (Math.abs(step) > .001 ? .05 : 0);
      line(ctx, [point(side * .13, along, .30), point(side * .26, along + .025, .19), point(side * .36, along + stride, 0)], '#8c9a85', crawler ? .032 : .063);
    }
    if (crawler) {
      for (let i = 0; i < 6; i++) { const p = point(0, -.30 + i * .12, .34); oval(ctx, p[0], p[1], .17, .12, i % 2 ? '#968c71' : '#b2a481'); }
    } else {
      const rear = point(0, -.35, .31), front = point(0, .32, .40);
      line(ctx, [rear, front], color, .35);
      line(ctx, [rear, point(0, -.63, .30), point(.08, -.77, .40)], '#657986', .075);
    }
    const head = point(0, .42, .35);
    oval(ctx, head[0], head[1], .14, .12, crawler ? '#bdad86' : '#93a4ae');
    const nose = point(0, .59, .34); oval(ctx, nose[0], nose[1], .06, .045, '#35434d');
    if (dy > -.5) { const eye = point(.065, .47, .42); oval(ctx, eye[0], eye[1], .018, .013, '#dfbb75'); }
  } else if (appearance.id === 'bellwarden') {
    shape(ctx, [[-.16,-.65],[.16,-.65],[.20,-.23],[.33,-.06],[.30,.02],[-.31,.02],[-.34,-.06],[-.20,-.23]], '#9d8858');
    line(ctx, [[-.28,-.08],[0,-.02],[.28,-.08]], '#dfc48b', .026);
    shape(ctx, [[-.20,-.71],[0,-.89],[.19,-.72],[.14,-.44],[-.14,-.44]], '#475460');
    oval(ctx, dx * .035, -.87, .105, .13, '#34424b');
    if (dy > -.2) { oval(ctx, dx * .065 - .024, -.88, .012, .009, '#cbb9ec'); oval(ctx, dx * .065 + .024, -.88, .012, .009, '#cbb9ec'); }
    line(ctx, [[0,-.04],[0,.10]], '#5d503d', .026);
  } else {
    const robe = appearance.motion === 'robe' || appearance.motion === 'hover';
    if (!robe) for (const side of [-1, 1]) {
      const stride = step * side;
      const hip = point(side * .085, 0, .36), knee = point(side * .095, stride * .06, .18);
      const foot = point(side * .10, stride * .09, Math.max(0, stride) * .035);
      line(ctx, [hip, knee, foot], side < 0 ? '#45535a' : '#65737a', .095);
      line(ctx, [foot, [foot[0] + dx * .07, foot[1] + dy * .025]], '#283842', .07);
    }
    const front = dy > .15, width = .12 + Math.abs(dy) * .045;
    shape(ctx, [[-width,-.77],[width,-.77],[robe ? .22 : .14,robe ? -.025 : -.30],[-(robe ? .22 : .14),robe ? -.025 : -.30]], color);
    if (front) line(ctx, [[-.12,-.44],[.12,-.44]], '#c2ab78', .026);
    else shape(ctx, [[-width,-.74],[width,-.74],[.19,-.12],[-.19,-.12]], '#4d5666');
    for (const side of [-1, 1]) {
      const shoulder = point(side * .16, 0, .70), elbow = point(side * .22, .02, .48);
      const hand = point(side * .24, motion.strike * .11, .36 + motion.cast * .12);
      line(ctx, [shoulder, elbow, hand], color, .08); oval(ctx, hand[0], hand[1], .034, .039, '#c7a281');
    }
    oval(ctx, dx * .018, -.865, .09 - Math.abs(dx) * .015, .12, '#b6977a');
    shape(ctx, [[-.095,-.88],[-.07,-.985],[.03,-1.01],[.09,-.91],[.055,-.91],[-.03,-.95]], '#4a4550');
    if (front) { oval(ctx, -.03 + dx * .04, -.875, .010, .008, '#24323a'); oval(ctx, .03 + dx * .04, -.875, .010, .008, '#24323a'); }
    else if (Math.abs(dx) > .8) oval(ctx, dx * .066, -.875, .01, .008, '#24323a');
  }
  ctx.restore();
}

function actionAccent(ctx: CanvasRenderingContext2D, height: number, motion: Kinematics, options: DirectionalMiniatureOptions): void {
  const p = finite(options.action?.progress), color = options.effectColor ?? '#d9cbaa';
  if (options.motion === false || options.motion === 0 || p <= 0 || p >= 1) return;
  ctx.save();
  if (options.action?.kind === 'attack' && p > .22 && p < .73) {
    const power = Math.sin((p - .22) / .51 * Math.PI);
    const x = motion.dx * height * .17, y = -height * .52 + motion.dy * height * .035;
    ctx.globalAlpha *= power * .42; ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, height * .018); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - motion.dy * height * .13, y + motion.dx * height * .05);
    ctx.quadraticCurveTo(x + motion.dx * height * .40, y + motion.dy * height * .20,
      x + motion.dx * height * .30 + motion.dy * height * .13, y + motion.dy * height * .15 - motion.dx * height * .05); ctx.stroke();
  } else if (options.action?.kind === 'cast') {
    ctx.globalAlpha *= motion.cast * .55;
    const x = motion.dx * height * .22, y = -height * .55 + motion.dy * height * .06;
    for (let i = 0; i < 3; i++) {
      const t = p * TAU + i * TAU / 3, r = height * (.055 + motion.cast * .035), xx = x + Math.cos(t) * r, yy = y + Math.sin(t) * r * .6;
      line(ctx, [[xx-height*.015,yy],[xx+height*.015,yy]], color, Math.max(.8,height*.012));
      line(ctx, [[xx,yy-height*.025],[xx,yy+height*.025]], color, Math.max(.8,height*.01));
    }
  }
  ctx.restore();
}

/** Paint at the already-posed foot origin. All transforms and alpha are restored. */
export function drawDirectionalMiniature(
  ctx: CanvasRenderingContext2D, tileWidth: number, appearance: MiniatureAppearance, options: DirectionalMiniatureOptions = {},
): void {
  if (!Number.isFinite(tileWidth) || tileWidth <= 0) return;
  const direction = directionIndex(options.facing), motion = kinematics(options, direction);
  const height = tileWidth * appearance.height, sheet = sheetFor(appearance.sheet);
  preparePaintedAnimation(appearance.id, options.motion);
  ctx.save(); ctx.globalAlpha *= appearance.alpha ?? 1;
  const frame = sheet?.frames?.[appearance.row * 8 + direction];
  if (sheet && frame) {
    const drawnFrames = drawPaintedAnimation(ctx, height, appearance.id, direction, options,
      (layer, bodyHeight) => painted(layer, sheet, frame, bodyHeight, appearance, { ...motion, step: 0, strike: 0, cast: 0 }));
    if (!drawnFrames) painted(ctx, sheet, frame, height, appearance, motion);
  }
  else procedural(ctx, height, appearance, motion, options.color ?? '#73858d');
  actionAccent(ctx, height, motion, options);
  ctx.restore();
}
