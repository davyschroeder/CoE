import type { Tileset } from '../../data/maps/types';

/** Adjacent world-grid cells. Omit unrevealed cells: no edge is inferred for them. */
export interface TerrainNeighbors { north?: string; east?: string; south?: string; west?: string; }
export type TerrainFamily = 'grass' | 'earth' | 'paving' | 'planks' | 'water' | 'acid' | 'carpet' | 'wall' | 'void';

const PERIOD = 8;
const TAU = Math.PI * 2;
type Point = readonly [number, number];
interface Edge { name: keyof TerrainNeighbors; dx: number; dy: number; tx: number; ty: number; }
const EDGES: readonly Edge[] = [
  { name: 'north', dx: 0, dy: -1, tx: 1, ty: 0 },
  { name: 'east', dx: 1, dy: 0, tx: 0, ty: 1 },
  { name: 'south', dx: 0, dy: 1, tx: 1, ty: 0 },
  { name: 'west', dx: -1, dy: 0, tx: 0, ty: 1 },
];

function wrap(n: number, period = PERIOD): number { return ((Math.floor(n) % period) + period) % period; }
function hash(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + salt * 31, 374761393) ^ Math.imul(y + salt * 67, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function point(u: number, v: number, z = 0): Point { return [(u - v) / 2, (u + v) / 4 - z]; }
function polygon(ctx: CanvasRenderingContext2D, points: readonly Point[], color: string): void {
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function stroke(ctx: CanvasRenderingContext2D, points: readonly Point[], color: string, width: number): void {
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function oval(ctx: CanvasRenderingContext2D, u: number, v: number, radius: number, color: string): void {
  const [x, y] = point(u, v);
  ctx.beginPath(); ctx.ellipse(x, y, radius, radius * .47, 0, 0, TAU); ctx.fillStyle = color; ctx.fill();
}
function wash(ctx: CanvasRenderingContext2D, u: number, v: number, radius: number, color: string): void {
  const [x, y] = point(u, v);
  ctx.save(); ctx.translate(x, y); ctx.scale(1, .5);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, color); gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient; ctx.fillRect(-radius, -radius, radius * 2, radius * 2); ctx.restore();
}

/** Visual ground families only. This never replaces collision or terrain rules. */
export function terrainFamily(ch: string, set: Tileset): TerrainFamily {
  if (ch === '~' || ch === 'w') return 'water';
  if (ch === 'v') return 'void';
  if (ch === 'a') return 'acid';
  if (ch === '#' || ch === 'W') return 'wall';
  if (ch === 'r') return 'carpet';
  if (ch === '_') return 'planks';
  if (ch === ':') return 'earth';
  if (ch === ',' || ch === 'T' || ch === 't') return 'grass';
  // Gravestones also occur inside crypts; their floor follows that interior.
  if ((ch === 'g' || ch === 'n') && (set === 'town' || set === 'forest' || set === 'cathedral' || set === 'ruins')) return 'grass';
  if (ch === '=' || ch === 'l' || ch === 'L') return 'paving';
  return set === 'forest' ? 'grass' : set === 'interior' ? 'planks' : 'paving';
}

/**
 * Keep only inputs that change pixels. Raw tree/grass/prop neighbor combinations
 * otherwise exceed the bounded ground cache on a fully explored woodland.
 */
export function terrainDetailKey(ch: string, x: number, y: number, set: Tileset, neighbors: TerrainNeighbors = {}): string {
  const base = `${set}:${ch}:${wrap(x)},${wrap(y)}`;
  const family = terrainFamily(ch, set);
  // These floors return before consulting any neighbor in drawTerrainDetail.
  if (family === 'wall' || family === 'void') return base;
  const adjacent = EDGES.map(e => neighbors[e.name]);
  const nearTree = (family === 'grass' || family === 'earth' && set === 'forest')
    && (/[TtL]/.test(ch) || adjacent.some(symbol => /[TtL]/.test(symbol ?? '')));
  const edges = adjacent.map(symbol => symbol === undefined ? '?'
    : family === 'water' && ch === 'w' && symbol === '~' ? 'water.deep'
    : terrainFamily(symbol, set));
  return `${base}:${edges.join('|')}:${nearTree ? 'tree' : 'clear'}`;
}

/** Broad stains belong to the world, so they continue across tile boundaries. */
function broadWear(ctx: CanvasRenderingContext2D, x: number, y: number, family: TerrainFamily, set: Tileset): void {
  const gx = Math.floor(x / 2), gy = Math.floor(y / 2);
  for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const sx = wrap(i, PERIOD / 2), sy = wrap(j, PERIOD / 2);
    const u = i * 2 + .25 + hash(sx, sy, 2) * 1.5 - x;
    const v = j * 2 + .25 + hash(sx, sy, 3) * 1.5 - y;
    const radius = .65 + hash(sx, sy, 4) * .5;
    if (Math.abs(u - v) / 2 > radius + .52 || Math.abs(u + v) / 4 > radius / 2 + .27) continue;
    const bright = hash(sx, sy, 5) > .48;
    const color = family === 'grass' ? (bright ? 'rgba(147,151,71,.13)' : 'rgba(30,44,23,.17)')
      : family === 'earth' ? (bright ? 'rgba(179,153,106,.12)' : 'rgba(48,40,28,.16)')
      : family === 'water' ? (bright ? 'rgba(129,180,163,.09)' : 'rgba(5,29,39,.17)')
      : family === 'planks' ? (bright ? 'rgba(210,168,107,.08)' : 'rgba(34,25,20,.13)')
      : family === 'carpet' ? 'rgba(43,21,25,.12)'
      : set === 'vault' || set === 'dome' ? (bright ? 'rgba(170,157,197,.07)' : 'rgba(23,28,44,.13)')
      : bright ? 'rgba(224,215,174,.09)' : 'rgba(39,51,39,.13)';
    wash(ctx, u, v, radius, color);
  }
}

function pebble(ctx: CanvasRenderingContext2D, u: number, v: number, size: number, bright: boolean): void {
  oval(ctx, u + .006, v + .006, size * .58, 'rgba(18,26,23,.22)');
  polygon(ctx, [point(u - size, v), point(u - size * .35, v - size * .7), point(u + size * .8, v - size * .3), point(u + size, v + size * .4), point(u, v + size * .7)], bright ? '#9d9a79' : '#777965');
  stroke(ctx, [point(u - size * .35, v - size * .7), point(u + size * .8, v - size * .3)], 'rgba(218,209,167,.4)', .003);
}
function leaf(ctx: CanvasRenderingContext2D, u: number, v: number, size: number, angle: number, color: string): void {
  const du = Math.cos(angle) * size, dv = Math.sin(angle) * size;
  polygon(ctx, [point(u - du, v - dv), point(u - dv * .4, v + du * .4), point(u + du, v + dv), point(u + dv * .4, v - du * .4)], color);
  stroke(ctx, [point(u - du * .7, v - dv * .7), point(u + du * .8, v + dv * .8)], 'rgba(224,204,143,.22)', .0025);
}
function tuft(ctx: CanvasRenderingContext2D, u: number, v: number, seed: number, dry = false): void {
  const base = point(u, v), length = .023 + seed * .019;
  const color = dry ? 'rgba(163,145,80,.6)' : 'rgba(117,135,70,.66)';
  stroke(ctx, [point(u - .025, v, length * .4), base, point(u + .012, v, length), base, point(u + .034, v + .01, length * .45)], color, .0045);
}

function scatter(ctx: CanvasRenderingContext2D, x: number, y: number, ch: string, family: TerrainFamily, set: Tileset, neighbors: TerrainNeighbors): void {
  const forest = set === 'forest';
  const nearTree = ch === 'T' || ch === 't' || ch === 'L' || EDGES.some(e => /[TtL]/.test(neighbors[e.name] ?? ''));
  if (family === 'grass' || (family === 'earth' && forest)) {
    const count = nearTree ? 7 : forest ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const u = hash(x, y, 20 + i) * .92 - .46, v = hash(y, x, 41 + i) * .92 - .46;
      if (forest || nearTree) {
        leaf(ctx, u, v, .026 + hash(x + i, y, 61) * .026, hash(y + i, x, 71) * TAU,
          ['rgba(134,105,57,.55)', 'rgba(166,128,64,.45)', 'rgba(95,113,57,.6)'][i % 3]);
      } else tuft(ctx, u, v, hash(x + i, y, 42));
    }
    if (!forest && hash(x, y, 62) > .91) {
      const u = hash(x, y, 64) * .56 - .28, v = hash(x, y, 65) * .56 - .28;
      tuft(ctx, u, v, .5);
      for (let i = 0; i < 3; i++) { const p = point(u + i * .025, v - i * .014, .019); ctx.fillStyle = i % 2 ? '#b9c1a1' : '#d3bf8c'; ctx.beginPath(); ctx.arc(p[0], p[1], .0055, 0, TAU); ctx.fill(); }
    }
  }
  if (family === 'earth' || (family === 'paving' && (set === 'ruins' || hash(x, y, 31) > .8))) {
    for (let i = 0; i < (family === 'earth' ? 3 : 2); i++) pebble(ctx, hash(x, y, 80 + i) * .7 - .35, hash(y, x, 90 + i) * .7 - .35, .016 + hash(x + i, y, 81) * .014, i % 2 === 0);
  }
  if (family === 'paving' && hash(x, y, 101) > (set === 'ruins' ? .5 : .83)) {
    const u = hash(x, y, 102) * .3 - .15, v = hash(y, x, 103) * .3 - .15;
    const crack: Point[] = [point(u - .24, v - .16), point(u - .06, v - .09), point(u - .08, v + .02), point(u + .11, v + .09), point(u + .20, v + .23)];
    stroke(ctx, crack.map(p => [p[0], p[1] + .004] as Point), 'rgba(208,202,165,.17)', .006);
    stroke(ctx, crack, 'rgba(25,36,34,.37)', .0045);
    if (set === 'ruins' || set === 'cathedral' || set === 'undercroft') {
      oval(ctx, u - .07, v, .045, 'rgba(89,110,58,.29)');
      oval(ctx, u + .07, v + .1, .024, 'rgba(121,131,69,.27)');
    }
  }
  if (family === 'planks' && hash(x, y, 104) > .75) {
    const u = hash(x, y, 105) * .5 - .25, v = hash(y, x, 106) * .6 - .3;
    stroke(ctx, [point(u - .13, v), point(u + .18, v + .018)], 'rgba(216,170,108,.20)', .004);
    oval(ctx, u - .15, v + .04, .007, 'rgba(29,31,26,.55)');
  }
}

function edgePoint(edge: Edge, along: number, inward: number, z = 0): Point {
  return point(edge.dx * (.5 - inward) + edge.tx * along, edge.dy * (.5 - inward) + edge.ty * along, z);
}
function edgeSeed(x: number, y: number, edge: Edge, i: number, salt: number): number {
  // Opposite sides of the same physical edge use the same seed and tangent.
  return hash(wrap(x * 2 + edge.dx, PERIOD * 2), wrap(y * 2 + edge.dy, PERIOD * 2), salt + i * 11);
}
function ribbon(ctx: CanvasRenderingContext2D, edge: Edge, x: number, y: number, width: number, color: string, salt: number): void {
  const points: Point[] = [edgePoint(edge, -.51, -.004), edgePoint(edge, .51, -.004)];
  for (let i = 8; i >= 0; i--) points.push(edgePoint(edge, -.51 + i * 1.02 / 8, width * (.45 + edgeSeed(x, y, edge, i, salt) * .75)));
  polygon(ctx, points, color);
}

function shore(ctx: CanvasRenderingContext2D, edge: Edge, x: number, y: number, family: TerrainFamily): void {
  if (family === 'water') {
    ribbon(ctx, edge, x, y, .17, 'rgba(73,80,48,.26)', 130);
    ribbon(ctx, edge, x, y, .075, 'rgba(13,29,29,.45)', 131);
    const glints: Point[] = [];
    for (let i = 0; i <= 10; i++) glints.push(edgePoint(edge, -.5 + i / 10, .085 + edgeSeed(x, y, edge, i, 132) * .028));
    stroke(ctx, glints, 'rgba(194,215,183,.23)', .005);
  } else if (family !== 'void' && family !== 'wall') {
    ribbon(ctx, edge, x, y, .15, family === 'grass' ? 'rgba(91,74,45,.40)' : 'rgba(40,47,37,.27)', 130);
    ribbon(ctx, edge, x, y, .035, 'rgba(174,157,109,.35)', 131);
    for (let i = 0; i < 5; i++) {
      const along = -.42 + i * .20 + (edgeSeed(x, y, edge, i, 133) - .5) * .07;
      const inward = .065 + edgeSeed(x, y, edge, i, 134) * .09;
      const u = edge.dx * (.5 - inward) + edge.tx * along, v = edge.dy * (.5 - inward) + edge.ty * along;
      if (i % 2 === 0 || family === 'paving') pebble(ctx, u, v, .022 + edgeSeed(x, y, edge, i, 135) * .02, i % 3 === 0);
      else if (family === 'grass' || family === 'earth') tuft(ctx, u, v, edgeSeed(x, y, edge, i, 136), true);
    }
  }
}

function edges(ctx: CanvasRenderingContext2D, x: number, y: number, ch: string, family: TerrainFamily, set: Tileset, neighbors: TerrainNeighbors): void {
  for (const edge of EDGES) {
    const symbol = neighbors[edge.name];
    if (symbol === undefined) continue;
    const other = terrainFamily(symbol, set);
    if (family === other) {
      if (family === 'water' && ch === 'w' && symbol === '~') ribbon(ctx, edge, x, y, .18, 'rgba(17,52,65,.18)', 138);
      continue;
    }
    if ((family === 'water' || other === 'water') && family !== 'void' && other !== 'void' && family !== 'acid' && other !== 'acid') { shore(ctx, edge, x, y, family); continue; }
    if (other === 'wall' && family !== 'void') {
      ribbon(ctx, edge, x, y, .14, 'rgba(11,22,24,.22)', 141);
      if (set !== 'interior' && set !== 'vault' && set !== 'dome') ribbon(ctx, edge, x, y, .055, 'rgba(83,101,54,.25)', 142);
    } else if (other === 'void' && family !== 'wall' && family !== 'water') {
      ribbon(ctx, edge, x, y, .075, 'rgba(13,20,24,.42)', 144);
      stroke(ctx, [edgePoint(edge, -.5, .075), edgePoint(edge, .5, .075)], 'rgba(174,172,142,.23)', .006);
    } else if (family === 'grass' && (other === 'earth' || other === 'paving' || other === 'planks')) {
      ribbon(ctx, edge, x, y, other === 'earth' ? .16 : .085, 'rgba(110,90,52,.27)', 150);
      for (let i = 0; i < 5; i++) {
        const t = -.43 + i * .22, depth = .06 + edgeSeed(x, y, edge, i, 151) * .055;
        tuft(ctx, edge.dx * (.5 - depth) + edge.tx * t, edge.dy * (.5 - depth) + edge.ty * t, edgeSeed(x, y, edge, i, 152));
      }
    } else if ((family === 'earth' || family === 'paving' || family === 'planks') && other === 'grass') {
      ribbon(ctx, edge, x, y, .14, 'rgba(37,49,28,.24)', 153);
      ribbon(ctx, edge, x, y, .065, 'rgba(101,116,55,.34)', 154);
      for (let i = 0; i < 6; i++) {
        const t = -.44 + i * .18 + (edgeSeed(x, y, edge, i, 155) - .5) * .04;
        const depth = .025 + edgeSeed(x, y, edge, i, 156) * .095;
        const u = edge.dx * (.5 - depth) + edge.tx * t, v = edge.dy * (.5 - depth) + edge.ty * t;
        leaf(ctx, u, v, .025 + edgeSeed(x, y, edge, i, 157) * .02, edgeSeed(x, y, edge, i, 158) * TAU, 'rgba(111,130,59,.50)');
      }
    } else if (family === 'paving' && other === 'earth') {
      ribbon(ctx, edge, x, y, .11, 'rgba(122,98,58,.25)', 160);
      for (let i = 0; i < 3; i++) { const t = -.37 + i * .36; pebble(ctx, edge.dx * .43 + edge.tx * t, edge.dy * .43 + edge.ty * t, .022, false); }
    } else if (family === 'acid') {
      ribbon(ctx, edge, x, y, .09, 'rgba(30,49,24,.46)', 162);
      stroke(ctx, [edgePoint(edge, -.45, .09), edgePoint(edge, 0, .07), edgePoint(edge, .45, .10)], 'rgba(172,191,74,.37)', .008);
    } else if (family === 'carpet') {
      stroke(ctx, [edgePoint(edge, -.5, .07), edgePoint(edge, .5, .07)], 'rgba(201,166,93,.43)', .009);
      stroke(ctx, [edgePoint(edge, -.5, .095), edgePoint(edge, .5, .095)], 'rgba(52,27,29,.45)', .006);
    }
  }
}

function contact(ctx: CanvasRenderingContext2D, ch: string, family: TerrainFamily): void {
  if (ch === 'F' || ch === 'f') {
    wash(ctx, 0, 0, ch === 'F' ? .29 : .21, 'rgba(28,24,20,.37)');
    return;
  }
  if (ch === 'T' || ch === 'L') {
    wash(ctx, 0, 0, .26, 'rgba(25,38,23,.31)');
    oval(ctx, -.02, .05, .115, 'rgba(73,86,43,.16)');
  } else if (/[PAgocbBK]/.test(ch)) {
    wash(ctx, .03, .04, .20, family === 'planks' ? 'rgba(31,25,21,.22)' : 'rgba(28,37,31,.21)');
  }
}

/**
 * Paint after the base floor texture, before actors, props and tactical overlays.
 * The caller uses tile-centred isometric coordinates with tileWidth = 1. Its
 * transform and alpha are preserved. Every mark is clipped to this tile; matching
 * world/edge samples make borders independent of draw order and camera position.
 */
export function drawTerrainDetail(ctx: CanvasRenderingContext2D, ch: string, x: number, y: number, set: Tileset, neighbors: TerrainNeighbors = {}): void {
  const family = terrainFamily(ch, set);
  if (family === 'void' || family === 'wall') return;
  const px = wrap(x), py = wrap(y);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, -.25); ctx.lineTo(.5, 0); ctx.lineTo(0, .25); ctx.lineTo(-.5, 0); ctx.closePath(); ctx.clip();
  broadWear(ctx, px, py, family, set);
  scatter(ctx, px, py, ch, family, set, neighbors);
  edges(ctx, px, py, ch, family, set, neighbors);
  contact(ctx, ch, family);
  ctx.restore();
}
