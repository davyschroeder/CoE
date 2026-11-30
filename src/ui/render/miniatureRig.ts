import type { MiniatureMotion } from './miniatureAppearance';

/** Local artwork coordinates: feet at zero, one unit is the painted body height. */
export interface RigPoint { x: number; y: number; }
export interface MiniatureRig {
  kind: MiniatureMotion;
  dx: number;
  dy: number;
  step: number;
  strike: number;
  cast: number;
  footLeft?: number;
  footRight?: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const smooth = (n: number): number => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t); };

function rotated(x: number, y: number, px: number, py: number, angle: number): RigPoint {
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return { x: px + (x - px) * cosine - (y - py) * sine, y: py + (x - px) * sine + (y - py) * cosine };
}

/**
 * A continuous skin deformation. Foot, knee and shoulder weights share the same
 * vertices, keeping the painted anatomy and carried equipment attached. It does
 * not move the actor's world position or introduce its own animation clock.
 */
export function articulateMiniaturePoint(point: RigPoint, rig: MiniatureRig): RigPoint {
  const { x, y } = point, { kind, dx, dy, step, strike, cast } = rig;
  if (step === 0 && strike === 0 && cast === 0) return { x, y };
  if (kind === 'quadruped' || kind === 'crawler') {
    const crawler = kind === 'crawler';
    const lower = smooth((y + (crawler ? .46 : .43)) / (crawler ? .46 : .43));
    const stride = step * clamp(x / (crawler ? .16 : .13), -1, 1);
    const lift = Math.max(0, stride);
    const headX = dx * .30, headY = (crawler ? -.37 : -.64) + dy * .10;
    const head = Math.exp(-((x - headX) ** 2 / .16 + (y - headY) ** 2 / .12));
    return {
      x: x + dx * stride * .13 * lower + strike * dx * (.035 + head * .13)
        + cast * x * .055 * (1 - lower),
      y: y + (dy * stride * .020 - lift * .115 + Math.abs(step) * (1 - lift) * Math.abs(clamp(x / .13, -1, 1)) * .03) * lower
        + Math.abs(step) * .018 * (1 - lower)
        + strike * (dy * head * .065 + (1 - head) * .035) - cast * .045 * (1 - lower),
    };
  }

  const robe = kind === 'robe', hip = robe ? -.31 : -.36;
  const lower = smooth((y - hip) / -hip), upper = 1 - lower;
  const torso = rotated(x, y, 0, hip, step * .018 + strike * dx * .075);
  let outX = x + (torso.x - x) * upper + strike * dy * .022 * upper;
  let outY = y + (torso.y - y) * upper - cast * .018 * upper;

  // The old four-column mesh diluted each foot into the centre of the body.
  // The new vertices sit over both boots: a visible step is 4–7px at game scale.
  const side = clamp(x / .075, -1, 1), stride = step * side;
  const leg = lower * (1 - smooth((Math.abs(x) - (robe ? .15 : .17)) / .17));
  const gait = robe ? .72 : 1;
  outX += dx * stride * .115 * leg * gait;
  const lift = Math.max(0, stride), planted = Math.abs(step) * (1 - lift) * Math.abs(side) * .04;
  outY += (dy * stride * .012 - lift * .105 + planted) * leg * gait;
  if (robe) outX += step * .027 * lower * smooth(Math.abs(x) / .10) * (1 - smooth(Math.abs(x) / .42));

  // Arms and the outer portions of their weapons rotate about the shoulders.
  // Unlike a whole-sprite tilt, this stays readable in front and rear views too.
  // Upper arms may overlap the body's horizontal footprint, but boots and the
  // central robe hem are never shoulder joints. Only a far-out weapon can keep
  // the shoulder influence close to the ground.
  const upperArm = smooth((-y - .08) / .24);
  const footEdge = x < 0 ? -(rig.footLeft ?? -.195) : rig.footRight ?? .195;
  const bootWidth = .14 + (Math.max(.14, footEdge + .045) - .14) * smooth((y + .16) / .16);
  const outerWeapon = smooth((Math.abs(x) - bootWidth) / .07);
  const arm = smooth((Math.abs(x) - .075) / .17) * smooth((y + .84) / .24) * Math.max(upperArm, outerWeapon);
  const shoulderX = side * (.075 + Math.abs(dy) * .085), shoulderY = -.74;
  const leadSide = Math.abs(dy) > .35 ? -Math.sign(dy) : Math.sign(dx || 1);
  const lead = .30 + .70 * smooth((x * leadSide + .015) / .15);
  const armAngle = -step * side * .09 - strike * side * .34 * lead - cast * side * .28;
  const hand = rotated(x, y, shoulderX, shoulderY, armAngle);
  outX += (hand.x - x + strike * dx * .15 * lead + cast * side * .045) * arm;
  outY += (hand.y - y + strike * (dy * .055 - .065) * lead - cast * .12) * arm;
  return { x: outX, y: outY };
}

/** Prevent a strong pose from folding a painted triangle over its neighbour. */
export function fitMiniatureMesh(source: readonly (readonly RigPoint[])[], posed: RigPoint[][]): RigPoint[][] {
  const area = (a: RigPoint, b: RigPoint, c: RigPoint): number => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
  const at = (row: number, col: number, amount: number): RigPoint => ({
    x: source[row][col].x + (posed[row][col].x - source[row][col].x) * amount,
    y: source[row][col].y + (posed[row][col].y - source[row][col].y) * amount,
  });
  const safe = (amount: number): boolean => {
    for (let row = 0; row < source.length - 1; row++) for (let col = 0; col < source[row].length - 1; col++) {
      const a = source[row][col], b = source[row][col + 1], c = source[row + 1][col], d = source[row + 1][col + 1];
      const aa = at(row, col, amount), bb = at(row, col + 1, amount), cc = at(row + 1, col, amount), dd = at(row + 1, col + 1, amount);
      if (area(aa, bb, cc) < area(a, b, c) * .25 || area(bb, dd, cc) < area(b, d, c) * .25) return false;
    }
    return true;
  };
  if (safe(1)) return posed;
  let low = 0, high = 1;
  for (let i = 0; i < 7; i++) { const middle = (low + high) / 2; if (safe(middle)) low = middle; else high = middle; }
  return source.map((row, r) => row.map((_, c) => at(r, c, low)));
}

/** A single affine image layer preserves the alpha of ghosts and trailing cloth. */
export function hoverMiniatureTransform(rig: MiniatureRig): readonly [number, number, number, number, number, number] {
  const angle = rig.step * .045 + rig.strike * (rig.dx * .13 + rig.dy * .055);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const stretch = 1 + rig.cast * .075 - Math.abs(rig.step) * .018;
  const shear = -rig.step * .038 + rig.cast * (rig.dx || .5) * .06;
  return [cosine, sine, -sine * stretch + shear, cosine * stretch, 0, 0];
}
