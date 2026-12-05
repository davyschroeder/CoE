import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings, updateSettings } from '../src/core/settings';
import { ACTION_BY_ID } from '../src/data/actions';
import { CombatScreen } from '../src/ui/screens/combat';
import { ExploreScreen } from '../src/ui/screens/explore';
import { CombatAnimationQueue } from '../src/ui/render/combatAnimation';
import { actionDuration } from '../src/ui/render/miniatureAnimation';
import { COMBAT_WALK_MS, WALK_MS_PER_TILE } from '../src/ui/render/motion';
import { SUBTLE_MOTION_SCALE } from '../src/ui/render/motionPreference';
import { createIsoView, drawIsoProp, drawIsoToken, drawIsoEnvironment, drawIsoAtmosphere } from '../src/ui/render/isometric';

// Exercise the real screen draw path up to its renderer boundary. The renderer's
// own tests check the image deformation; these ensure the screen supplies live
// movement/action samples instead of a static token or prematurely fallen actor.
vi.mock('../src/ui/render/isometric', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ui/render/isometric')>();
  return { ...actual, drawIsoGround: vi.fn(), drawIsoProp: vi.fn(), drawIsoToken: vi.fn(),
    drawIsoHighlight: vi.fn(), drawIsoBuilding: vi.fn(), drawIsoEnvironment: vi.fn(), drawIsoAtmosphere: vi.fn() };
});

let priorSpeed = settings().cpuSpeed;
let reducedMotion = false;
beforeEach(() => {
  priorSpeed = settings().cpuSpeed; updateSettings({ cpuSpeed: 'normal' }); reducedMotion = false;
  vi.stubGlobal('window', { devicePixelRatio: 1, matchMedia: () => ({ matches: reducedMotion }) });
  vi.stubGlobal('document', { hidden: false });
  vi.clearAllMocks();
});
afterEach(() => { updateSettings({ cpuSpeed: priorSpeed }); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
}

function screen(downed = false) {
  const s = Object.create(CombatScreen.prototype) as any;
  const hero = freeze({ id: 'hero', x: 1, y: 0, side: 'party', removed: false,
    char: { id: 'hero', name: 'Arlen', kind: 'player', classId: 'fighter', hp: 12, maxHp: 12,
      portrait: { hue: 30, sigil: '', initials: 'A', style: 0 }, conditions: [] } });
  const enemy = freeze({ id: 'enemy', x: 2, y: 0, side: 'enemy', removed: downed,
    char: { id: 'enemy', name: 'Sentinel', kind: 'enemy', templateId: 'echo_sentinel', classId: 'fighter',
      hp: downed ? 0 : 9, maxHp: 9, conditions: [], actions: ['m_sentinel_beam', 'm_toll'] } });
  const bounds = freeze({ x0: 0, y0: 0, x1: 3, y1: 3 });
  const gradient = { addColorStop: vi.fn() };
  const ctx = new Proxy({ createRadialGradient: () => gradient, createLinearGradient: () => gradient,
    measureText: () => ({ width: 40 }) } as Record<string, any>, {
    get: (target, key: string) => key in target ? target[key] : () => {},
  });
  Object.assign(s, {
    canvas: { width: 640, height: 480, clientWidth: 640, clientHeight: 480 }, ctx,
    ts: 72, view: createIsoView(640, 480, 1.5, 1.5, 72), gridVisible: false, hover: null,
    cb: { s: freeze({}), combatants: freeze([hero, enemy]), current: () => hero,
      get: (id: string) => id === 'hero' ? hero : id === 'enemy' ? enemy : undefined,
      bounds, map: { tileset: 'ruins', lighting: [{ value: 'night' }] }, fires: [], objects: [], over: null,
      inBounds: (x: number, y: number) => x >= 0 && x <= 3 && y >= 0 && y <= 3, tileChar: () => '.' },
    layoutView: vi.fn(), boardFrame: () => ({ bounds, grid: ['....', '....', '....', '....'],
      architecture: { covered: new Set(), buildings: [] }, buildings: [] }),
    isPlayerTurn: () => false, animations: new CombatAnimationQueue(),
    disp: new Map([
      ['hero', { x: 0, y: 0, queue: [], distance: 0, facing: Math.PI / 2 }],
      ['enemy', { x: 2, y: 0, queue: [], distance: 0, facing: Math.PI }],
    ]),
    retained: new Set(downed ? ['enemy'] : []), retainedObjects: new Set(), fallen: new Set(), fallDirection: new Map(),
    presentationTime: 1, disposed: false, floats: [], strikes: [], flashes: [], feedback: vi.fn(),
  });
  s.walkHooks = {
    startWalk: (id: string, path: { x: number; y: number }[]) => {
      const d = s.disp.get(id); d.queue = path; d.moving = path.length > 0;
    },
    advanceWalk: (id: string, dt: number) => s.advanceDisplayedWalk(id, dt),
    skipWalk: (id: string, path: { x: number; y: number }[]) => s.skipDisplayedWalk(id, path),
  };
  return s;
}

function advance(s: any, ms: number): void {
  let remaining = ms;
  while (remaining > 0) { const dt = Math.min(16, remaining); s.tickPresentation(s.presentationTime + dt); remaining -= dt; }
}

function rendered(s: any, id: string) {
  vi.mocked(drawIsoToken).mockClear(); s.draw(s.presentationTime);
  return vi.mocked(drawIsoToken).mock.calls.find(call => call[6]?.character?.id === id)?.[6];
}

const attack = () => ({ type: 'attack', attackerId: 'hero', targetId: 'enemy', roll: 15, total: 19, ac: 12,
  hit: true, crit: false, mode: 'normal', label: 'Attack' });

describe('live board animation signals', () => {
  it('uses the combat map lighting for both scenery layers without needing an application shell', () => {
    const s = screen();
    s.draw(s.presentationTime);
    expect(vi.mocked(drawIsoEnvironment).mock.lastCall?.[5]).toMatchObject({ lighting: 'night', motion: true });
    expect(vi.mocked(drawIsoAtmosphere).mock.lastCall?.[5]).toMatchObject({ lighting: 'night', motion: true });
  });
  it.each(['slow', 'normal', 'fast'] as const)('draws changing gait and body poses at the existing %s walking pace', speed => {
    updateSettings({ cpuSpeed: speed });
    const s = screen();
    s.queueEvents([{ type: 'move', id: 'hero', path: [{ x: 1, y: 0 }, { x: 2, y: 0 }] }], { actorId: 'hero' });
    advance(s, COMBAT_WALK_MS[speed] / 4);
    const first = rendered(s, 'hero')!;
    expect(first.motion).toBe(1); expect(first.gait?.moving).toBe(true);
    expect(first.gait?.distance).toBeCloseTo(.25); expect(first.pose?.lift).toBeGreaterThan(0);
    advance(s, COMBAT_WALK_MS[speed] / 4);
    const second = rendered(s, 'hero')!;
    expect(second.gait?.distance).toBeCloseTo(.5);
    expect(second.pose).not.toEqual(first.pose);
    expect(s.animations.busy).toBe(true);
  });

  it('draws a queued attack, impact and final fall in order despite the already-resolved HP and position', () => {
    const s = screen(true), before = JSON.stringify(s.cb.combatants);
    s.queueEvents([
      { type: 'move', id: 'hero', path: [{ x: 1, y: 0 }] }, attack(),
      { type: 'damage', targetId: 'enemy', amount: 9, dtype: 'slashing', note: '' },
      { type: 'down', targetId: 'enemy', dead: true },
    ], { actorId: 'hero' });
    advance(s, 80);
    expect(rendered(s, 'hero')?.action).toBeUndefined();
    expect(rendered(s, 'enemy')?.down).toBe(false);
    advance(s, WALK_MS_PER_TILE - 80 + actionDuration('attack', 'normal') * .25);
    const attacking = rendered(s, 'hero')!;
    expect(attacking.action?.kind).toBe('attack'); expect(attacking.action?.progress).toBeGreaterThan(.1);
    expect(Math.abs(attacking.pose?.offsetX ?? 0)).toBeGreaterThan(0);
    expect(rendered(s, 'enemy')?.down).toBe(false);
    advance(s, actionDuration('attack', 'normal') * .3);
    expect(rendered(s, 'enemy')?.action?.kind).toBe('hit');
    for (let i = 0; i < 60 && s.animations.activeClipFor('enemy')?.kind !== 'fall'; i++) advance(s, 16);
    advance(s, 80);
    expect(rendered(s, 'enemy')?.action?.kind).toBe('fall');
    expect(s.animations.busy).toBe(true); expect(s.retained.has('enemy')).toBe(true);
    advance(s, actionDuration('fall', 'normal'));
    expect(s.animations.busy).toBe(false); expect(rendered(s, 'enemy')).toBeUndefined();
    expect(JSON.stringify(s.cb.combatants)).toBe(before);
  });

  it('suppresses gait and clips in Instant, and preserves a brief subtle reduced-motion action', () => {
    updateSettings({ cpuSpeed: 'instant' });
    const instant = screen();
    instant.queueEvents([{ type: 'move', id: 'hero', path: [{ x: 1, y: 0 }] }, attack()], { actorId: 'hero' });
    instant.tickPresentation(2);
    const still = rendered(instant, 'hero')!;
    expect(still.motion).toBe(false); expect(still.gait?.moving).toBe(false); expect(still.action).toBeUndefined();
    expect(instant.animations.busy).toBe(false); expect(instant.disp.get('hero').x).toBe(1);
    updateSettings({ cpuSpeed: 'normal' }); reducedMotion = true;
    const reduced = screen(); reduced.queueEvents([attack()], { actorId: 'hero' });
    advance(reduced, 32);
    const subtle = rendered(reduced, 'hero')!;
    expect(subtle.motion).toBe(SUBTLE_MOTION_SCALE); expect(subtle.action?.kind).toBe('attack');
    expect(Math.abs(subtle.pose?.offsetX ?? 0)).toBeGreaterThan(0);
    advance(reduced, 240);
    expect(reduced.animations.busy).toBe(false);
  });

  it('keeps alternating exploration feet across a cell-boundary pause without animating while stopped', () => {
    const s = Object.create(ExploreScreen.prototype) as any;
    const actor = { x: 0, y: 0, facing: 0, stride: 0, moving: false, pose: {} };
    s.walkActor(actor, 1, 0, WALK_MS_PER_TILE / 2, false, false);
    expect(Math.sin(actor.stride * Math.PI)).toBeGreaterThan(.9);
    s.walkActor(actor, 1, 0, WALK_MS_PER_TILE / 2, false, false);
    s.walkActor(actor, 1, 0, 16, false, false);
    expect(actor.moving).toBe(false); expect(actor.stride).toBeCloseTo(1); expect(actor.pose).toBeUndefined();
    s.walkActor(actor, 2, 0, WALK_MS_PER_TILE / 2, false, false);
    expect(Math.sin(actor.stride * Math.PI)).toBeLessThan(-.9);
    s.walkActor(actor, 2, 0, WALK_MS_PER_TILE / 2, false, false);
    s.walkActor(actor, 2, 0, WALK_MS_PER_TILE, false, false);
    expect(actor.moving).toBe(false); expect(actor.stride).toBe(0);
  });
});

describe('previously invisible action paths', () => {
  it('animates an explicitly requested scenery strike and keeps destruction at the strike impact', () => {
    const s = screen(), barrel = freeze({ id: 'barrel', kind: 'barrel', name: 'Barrel of Lamp Oil', x: 1, y: 1, destroyed: true });
    s.cb.objects = [barrel];
    const explosion = freeze({ type: 'explosion', x: 1, y: 1 });
    const area = freeze({ type: 'aoe', actionId: 'explosion', color: '#f90', tiles: [{ x: 1, y: 1 }] });
    s.queueEvents([explosion, area], { actorId: 'hero', action: ACTION_BY_ID.attack, target: { id: 'barrel' } });
    advance(s, 32);
    expect(rendered(s, 'hero')?.action?.kind).toBe('attack');
    expect(s.retainedObjects.has('barrel')).toBe(true);
    expect(vi.mocked(drawIsoProp).mock.calls.some(call => call[1] === 'b')).toBe(true);
    expect(s.feedback).not.toHaveBeenCalled();
    advance(s, actionDuration('attack', 'normal') * .42 - 32 + .01);
    expect(s.retainedObjects.has('barrel')).toBe(false);
    expect(s.feedback.mock.calls.map((call: unknown[]) => call[0])).toEqual([explosion, area]);
    expect(s.animations.busy).toBe(true);
    expect(barrel).toEqual({ id: 'barrel', kind: 'barrel', name: 'Barrel of Lamp Oil', x: 1, y: 1, destroyed: true });
  });

  it('retains a spell-targeted barrel until the cast impact and synchronizes its blast and damage there', () => {
    const s = screen(), barrel = freeze({ id: 'barrel', kind: 'barrel', name: 'Barrel of Lamp Oil', x: 1, y: 1, destroyed: true });
    s.cb.objects = [barrel];
    const explosion = freeze({ type: 'explosion', x: 1, y: 1 });
    const area = freeze({ type: 'aoe', actionId: 'explosion', color: '#f90', tiles: [{ x: 1, y: 1 }] });
    const damage = freeze({ type: 'damage', targetId: 'enemy', amount: 3, dtype: 'fire', note: '' });
    s.queueEvents([
      { type: 'text', text: 'Arlen casts Fire Bolt.' },
      { type: 'text', text: 'Arlen attacks the barrel of lamp oil: 18 vs AC 10 — hit' }, explosion, area, damage,
    ], { actorId: 'hero', action: ACTION_BY_ID.fire_bolt, target: { id: 'barrel' } });
    const impact = actionDuration('cast', 'normal') * .7;
    advance(s, impact - 1);
    expect(rendered(s, 'hero')?.action?.kind).toBe('cast');
    expect(s.retainedObjects.has('barrel')).toBe(true); expect(s.feedback).not.toHaveBeenCalled();
    advance(s, 2);
    expect(s.retainedObjects.has('barrel')).toBe(false);
    expect(s.feedback.mock.calls.map((call: unknown[]) => call[0])).toEqual([explosion, area, damage]);
    expect(rendered(s, 'enemy')?.action?.kind).toBe('hit');
    expect(s.animations.busy).toBe(true);
    advance(s, actionDuration('cast', 'normal'));
    expect(s.animations.busy).toBe(false);
    expect(s.feedback).toHaveBeenCalledTimes(3);
    expect(barrel.destroyed).toBe(true);
  });

  it('recognizes only the AI engine object-result grammar and sequences its swing after movement', () => {
    const s = screen(); s.cb.objects = [{ id: 'barrel', name: 'Barrel of Lamp Oil', x: 1, y: 1 }];
    s.queueEvents([{ type: 'move', id: 'hero', path: [{ x: 1, y: 0 }] },
      { type: 'text', text: 'Arlen attacks the barrel of lamp oil: 18 vs AC 10 — hit' }], { actorId: 'hero' });
    advance(s, 80); expect(rendered(s, 'hero')?.action).toBeUndefined();
    advance(s, 320); expect(rendered(s, 'hero')?.action?.kind).toBe('attack');
    const prose = screen(); prose.cb.objects = s.cb.objects;
    prose.queueEvents([{ type: 'text', text: 'Arlen attacks the barrel of lamp oil: a story from years ago.' },
      { type: 'text', text: 'Someone else attacks the barrel of lamp oil: 18 vs AC 10 — hit' }], { actorId: 'hero' });
    expect(prose.animations.busy).toBe(false);
  });

  it('winds up a monster area ability before its effect and does not invent a caster for a terrain explosion', () => {
    const s = screen();
    const event = freeze({ type: 'aoe', actionId: 'm_sentinel_beam', color: '#88f', tiles: [{ x: 1, y: 0 }, { x: 0, y: 0 }] });
    s.queueEvents([event], { actorId: 'enemy' });
    advance(s, 80);
    expect(rendered(s, 'enemy')?.action?.kind).toBe('cast'); expect(s.feedback).not.toHaveBeenCalled();
    advance(s, actionDuration('cast', 'normal'));
    expect(s.feedback).toHaveBeenCalledWith(event, false);
    const environment = screen();
    environment.queueEvents([{ ...event, actionId: 'explosion' }]);
    advance(environment, 32);
    expect(rendered(environment, 'hero')?.action).toBeUndefined();
    expect(rendered(environment, 'enemy')?.action).toBeUndefined();
  });

  it('uses an unambiguous authored monster owner for a legendary area outside its turn', () => {
    const s = screen();
    s.queueEvents([{ type: 'aoe', actionId: 'm_toll', color: '#ccf', tiles: [{ x: 1, y: 0 }] }]);
    advance(s, 40);
    expect(rendered(s, 'enemy')?.action?.kind).toBe('cast');
    expect(rendered(s, 'hero')?.action).toBeUndefined();
  });
});
