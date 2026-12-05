import type { Lighting, Tileset } from '../../data/maps/types';

/** Shared world-light values, never derived from simulation randomness. */
export interface SceneLight {
  readonly lighting: Lighting;
  readonly warm: string; readonly cool: string; readonly water: string; readonly shadow: string;
  readonly shadowX: number; readonly shadowY: number; readonly shadowLength: number;
  readonly strength: number; readonly canopy: number; readonly motes: string;
}

const LIGHTS: Readonly<Record<Lighting, SceneLight>> = Object.freeze({
  day: Object.freeze({ lighting: 'day', warm: '243,222,169', cool: '152,181,173', water: '196,224,210',
    shadow: '11,26,34', shadowX: .76, shadowY: .31, shadowLength: .82, strength: .11, canopy: .12, motes: '230,224,181' }),
  dusk: Object.freeze({ lighting: 'dusk', warm: '246,173,88', cool: '135,151,182', water: '241,191,126',
    shadow: '23,23,44', shadowX: .90, shadowY: .32, shadowLength: 1.48, strength: .17, canopy: .17, motes: '246,202,132' }),
  night: Object.freeze({ lighting: 'night', warm: '226,171,94', cool: '135,174,207', water: '179,211,226',
    shadow: '5,13,28', shadowX: .61, shadowY: .30, shadowLength: 1.05, strength: .13, canopy: .11, motes: '182,211,224' }),
  fog: Object.freeze({ lighting: 'fog', warm: '205,188,151', cool: '164,187,190', water: '188,214,209',
    shadow: '14,28,33', shadowX: .48, shadowY: .25, shadowLength: .65, strength: .07, canopy: .08, motes: '210,218,206' }),
  dark: Object.freeze({ lighting: 'dark', warm: '230,166,86', cool: '126,150,185', water: '150,188,203',
    shadow: '5,10,22', shadowX: .58, shadowY: .28, shadowLength: .78, strength: .065, canopy: .09, motes: '181,194,207' }),
});

const FOREST: Readonly<Record<Lighting, SceneLight>> = Object.freeze(Object.fromEntries(
  Object.entries(LIGHTS).map(([key, light]) => [key, Object.freeze({ ...light,
    warm: key === 'dusk' ? '226,187,112' : '207,220,155',
    cool: key === 'night' ? '119,169,185' : '126,173,153',
    canopy: light.canopy * 1.22, strength: light.strength * .93,
  })]),
) as Record<Lighting, SceneLight>);

/** Cached palettes keep lighting coherent without allocating on every frame. */
export function sceneLight(set: Tileset, lighting: Lighting = 'day'): SceneLight {
  const key = Object.hasOwn(LIGHTS, lighting) ? lighting : 'day';
  return set === 'forest' ? FOREST[key] : LIGHTS[key];
}

/** Scenery freezes independently of the character-motion preference. */
export function sceneryTime(time: number, motion = true): number {
  return motion && Number.isFinite(time) && time > 0 ? time : 0;
}

/** Integer world hash; never calls Math.random or the gameplay RNG. */
export function scenerySeed(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + salt * 17, 374761393) ^ Math.imul(y + salt * 31, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
