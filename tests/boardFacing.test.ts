import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings, updateSettings } from '../src/core/settings';
import { ACTION_BY_ID } from '../src/data/actions';
import { CombatScreen } from '../src/ui/screens/combat';
import { ExploreScreen } from '../src/ui/screens/explore';
import { CombatAnimationQueue, type CombatAnimationStep, type CombatWalkHooks } from '../src/ui/render/combatAnimation';
import { COMBAT_WALK_MS, WALK_MS_PER_TILE } from '../src/ui/render/motion';
import { fallenPose } from '../src/ui/render/miniatureAnimation';

const directions = [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
const heading = (dx: number, dy: number) => Math.atan2((dx + dy) / 4, (dx - dy) / 2);
let priorSpeed = settings().cpuSpeed;
beforeEach(() => { priorSpeed = settings().cpuSpeed; updateSettings({ cpuSpeed: 'normal' }); });
afterEach(() => { updateSettings({ cpuSpeed: priorSpeed }); vi.restoreAllMocks(); });

function combatScreen() {
  const screen = Object.create(CombatScreen.prototype) as any;
  const caster = Object.freeze({ id: 'hero', x: 99, y: 99, char: Object.freeze({ name: 'Arlen', hp: 12 }) });
  const target = Object.freeze({ id: 'target', x: 88, y: 88, char: Object.freeze({ name: 'Mira', hp: 7 }) });
  Object.assign(screen, {
    disp: new Map([
      ['hero', { x: 0, y: 0, queue: [], facing: Math.PI / 2 }],
      ['target', { x: 2, y: 2, queue: [], facing: 0 }],
    ]),
    animations: new CombatAnimationQueue(), fallen: new Set(), fallDirection: new Map(), retained: new Set(),
    cb: Object.freeze({ current: () => caster, get: (id: string) => id === 'hero' ? caster : id === 'target' ? target : undefined }),
    feedback: vi.fn(),
  });
  return screen;
}

function walkHooks(screen: any): CombatWalkHooks {
  return {
    startWalk: (id, path) => { const d = screen.disp.get(id); d.queue = path; d.moving = path.length > 0; },
    advanceWalk: (id, dt) => screen.advanceDisplayedWalk(id, dt),
    skipWalk: (id, path) => screen.skipDisplayedWalk(id, path),
  };
}

describe('persistent combat heading', () => {
  it.each(directions)('faces the projected %s,%s step and keeps that heading when stopped', (dx, dy) => {
    const screen = combatScreen(), d = screen.disp.get('hero');
    d.queue = [{ x: dx, y: dy }];
    expect(screen.advanceDisplayedWalk('hero', WALK_MS_PER_TILE / 2)).toBe(false);
    expect(d.x).toBeCloseTo(dx / 2); expect(d.y).toBeCloseTo(dy / 2);
    expect(d.facing).toBeCloseTo(heading(dx, dy));
    expect(screen.advanceDisplayedWalk('hero', WALK_MS_PER_TILE / 2)).toBe(true);
    screen.advanceDisplayedWalk('hero', 1000);
    expect(d.facing).toBeCloseTo(heading(dx, dy));
    expect(d.distance).toBeCloseTo(1);
    expect(d.moving).toBe(false);
  });

  it('preserves each existing CPU walking pace', () => {
    for (const speed of ['slow', 'normal', 'fast'] as const) {
      updateSettings({ cpuSpeed: speed });
      const screen = combatScreen(), d = screen.disp.get('hero');
      d.queue = [{ x: 1, y: 0 }];
      screen.advanceDisplayedWalk('hero', COMBAT_WALK_MS[speed] / 4);
      expect(d.x).toBeCloseTo(.25); expect(d.distance).toBeCloseTo(.25);
    }
  });

  it('uses the last nonzero path segment in instant mode, including a speed change mid-walk', () => {
    const screen = combatScreen(), d = screen.disp.get('hero');
    const path = Object.freeze([Object.freeze({ x: 1, y: 0 }), Object.freeze({ x: 1, y: -1 }), Object.freeze({ x: 1, y: -1 })]);
    d.x = .4;
    screen.skipDisplayedWalk('hero', path);
    expect({ x: d.x, y: d.y }).toEqual({ x: 1, y: -1 });
    expect(d.facing).toBeCloseTo(heading(0, -1));
    expect(d.queue).toEqual([]); expect(d.moving).toBe(false);
    screen.skipDisplayedWalk('hero', [Object.freeze({ x: 1, y: -1 })]);
    expect(d.facing).toBeCloseTo(heading(0, -1));
    expect(path).toHaveLength(3);
  });

  it.each(['attack', 'cast'] as const)('turns %s toward the displayed target when its queued step begins', kind => {
    const screen = combatScreen(), d = screen.disp.get('hero'), step: CombatAnimationStep = { duration: 0 };
    screen.addClip(step, 'hero', kind, 0, 'hero', 'target');
    expect(d.facing).toBe(Math.PI / 2);
    screen.disp.get('target').x = -2; screen.disp.get('target').y = -2;
    step.start!(false);
    expect(d.facing).toBeCloseTo(-Math.PI / 2);
    expect(step.clips![0].direction).toEqual({ x: 0, y: -1 });
    expect(screen.cb.get('target').x).toBe(88);
    expect(screen.cb.get('hero').x).toBe(99);
  });

  it.each(['hit', 'dodge', 'fall'] as const)('keeps the victim facing during %s instead of looking along the recoil vector', kind => {
    const screen = combatScreen(), step: CombatAnimationStep = { duration: 0 };
    screen.addClip(step, 'target', kind, 0, 'hero', 'target');
    step.start!(false);
    expect(screen.disp.get('target').facing).toBe(0);
  });

  it('faces the actual action after instant movement and leaves no pending clip', () => {
    const screen = combatScreen();
    screen.animations.enqueue({ duration: 0, walk: { id: 'hero', path: [{ x: 1, y: 0 }, { x: 1, y: -1 }] } });
    const step: CombatAnimationStep = { duration: 0 };
    screen.addClip(step, 'hero', 'attack', 0, 'hero', 'target');
    screen.animations.enqueue(step);
    screen.animations.tick(0, walkHooks(screen), true);
    expect(screen.disp.get('hero').facing).toBeCloseTo(heading(1, 3));
    expect(screen.animations.activeClipFor('hero')).toBeUndefined();
    expect(screen.animations.busy).toBe(false);
  });
});

describe('spell aim from recorded combat effects', () => {
  it('aims an AI heal toward its recipient without requiring a player action context', () => {
    const screen = combatScreen();
    screen.disp.get('target').x = -3; screen.disp.get('target').y = 0;
    const events = Object.freeze([
      Object.freeze({ type: 'text', text: 'Arlen casts Healing Word (level 1 slot).' }),
      Object.freeze({ type: 'heal', targetId: 'target', amount: 4 }),
    ]);
    screen.queueEvents(events, { actorId: 'hero' });
    screen.animations.tick(0, walkHooks(screen));
    expect(screen.disp.get('hero').facing).toBeCloseTo(heading(-3, 0));
    expect(screen.animations.activeClipFor('hero')?.kind).toBe('cast');
    expect(screen.disp.get('target').facing).toBe(0);
  });

  it('uses an AoE footprint when the AI does not expose its aim, and keeps self-radius spells facing forward', () => {
    const screen = combatScreen();
    const events = Object.freeze([{ type: 'aoe', actionId: 'fireball', color: '#f90', tiles: Object.freeze([
      Object.freeze({ x: 3, y: 1 }), Object.freeze({ x: 4, y: 1 }), Object.freeze({ x: 5, y: 1 }),
    ]) }]);
    expect(screen.castAim(events, 0, 'hero', ACTION_BY_ID.fireball)).toEqual({ x: 4, y: 1 });
    expect(screen.castAim(events, 0, 'hero', ACTION_BY_ID.thunderwave)).toBeUndefined();
  });

  it('ignores expired concentration conditions and never borrows a later action target', () => {
    const screen = combatScreen();
    const events = [
      { type: 'condition', targetId: 'old-target', condition: 'blessed', added: false },
      { type: 'condition', targetId: 'target', condition: 'blessed', added: true },
      { type: 'text', text: 'Arlen casts Fire Bolt.' },
      { type: 'damage', targetId: 'unrelated', amount: 3 },
    ];
    expect(screen.castAim(events, 0, 'hero', ACTION_BY_ID.bless)).toBe('target');
    expect(screen.castAim(events, 2, 'hero', ACTION_BY_ID.fire_bolt)).toBeUndefined();
    expect(screen.castAim([{ type: 'move', id: 'hero', path: [] }, events[1]], 0, 'hero', ACTION_BY_ID.bless)).toBeUndefined();
  });

  it('prefers the explicitly selected spell point over an affected-tile centroid', () => {
    const screen = combatScreen(), action = ACTION_BY_ID.fireball;
    screen.queueEvents([
      { type: 'text', text: 'Arlen casts Fireball.' },
      { type: 'aoe', actionId: action.id, color: '#f90', tiles: [{ x: -2, y: -2 }] },
    ], { actorId: 'hero', action, target: { x: 3, y: 3 } });
    screen.animations.tick(0, walkHooks(screen));
    expect(screen.disp.get('hero').facing).toBeCloseTo(Math.PI / 2);
  });

  it('faces an explicitly targeted battlefield object at its position rather than the origin', () => {
    const screen = combatScreen(), action = ACTION_BY_ID.fire_bolt;
    screen.cb = { ...screen.cb, objects: Object.freeze([Object.freeze({ id: 'barrel', x: 2, y: -2 })]) };
    screen.queueEvents([{ type: 'text', text: 'Arlen casts Fire Bolt.' }], { actorId: 'hero', action, target: { id: 'barrel' } });
    screen.animations.tick(0, walkHooks(screen));
    expect(screen.disp.get('hero').facing).toBeCloseTo(0);
    expect(screen.cb.objects[0]).toEqual({ id: 'barrel', x: 2, y: -2 });
  });
});

describe('exploration heading and NPC attention', () => {
  it.each(directions)('uses actual walking travel for the %s,%s heading and retains it while idle', (dx, dy) => {
    const screen = Object.create(ExploreScreen.prototype) as any;
    const actor = { x: 0, y: 0, facing: Math.PI / 2, stride: 0, moving: false };
    screen.walkActor(actor, dx, dy, WALK_MS_PER_TILE / 2, false, false);
    expect(actor.x).toBeCloseTo(dx / 2); expect(actor.y).toBeCloseTo(dy / 2);
    expect(actor.facing).toBeCloseTo(heading(dx, dy));
    expect(actor.stride).toBeCloseTo(.5);
    screen.walkActor(actor, dx, dy, WALK_MS_PER_TILE / 2, false, false);
    screen.walkActor(actor, dx, dy, 1000, false, false);
    expect(actor.facing).toBeCloseTo(heading(dx, dy));
    expect(actor.moving).toBe(false); expect(actor.stride).toBe(0);
  });

  it('preserves walking pace under reduced motion and uses the heading cosine for fallen orientation', () => {
    const screen = Object.create(ExploreScreen.prototype) as any;
    const actor: { x: number; y: number; facing: number; stride: number; pose?: { lift?: number } } = { x: 0, y: 0, facing: 0, stride: 0, pose: {} };
    screen.walkActor(actor, -1, 0, WALK_MS_PER_TILE / 2, true, false);
    expect(actor.x).toBe(-.5); expect(actor.pose?.lift ?? 0).toBeGreaterThan(0); // calm step, not frozen
    screen.walkActor(actor, -.5, 0, 16, true, true);
    expect(actor.pose).toEqual(fallenPose(-1));
    actor.facing = -.2;
    screen.walkActor(actor, -.5, 0, 16, true, true);
    expect(actor.pose).toEqual(fallenPose(1));
  });

  it('turns nearby NPCs only when attentive, retains their direction, and scopes it to the map', () => {
    const screen = Object.create(ExploreScreen.prototype) as any;
    screen.npcFacing = new Map();
    const npc = Object.freeze({ id: 'guard', x: 2, y: 2 });
    expect(screen.npcFacingFor('town', npc, { x: 1, y: 3 }, false)).toBe(Math.PI / 2);
    expect(screen.npcFacingFor('town', npc, { x: 1, y: 3 }, true)).toBeCloseTo(Math.PI);
    expect(screen.npcFacingFor('town', npc, { x: 3, y: 1 }, false)).toBeCloseTo(Math.PI);
    expect(screen.npcFacingFor('town', npc, { x: 3, y: 1 }, true)).toBeCloseTo(0);
    expect(screen.npcFacingFor('town', npc, { x: 20, y: 20 }, true)).toBeCloseTo(0);
    expect(screen.npcFacingFor('town', npc, { x: 2, y: 2 }, true)).toBeCloseTo(0);
    expect(screen.npcFacingFor('crypt', npc, { x: 1, y: 3 }, false)).toBe(Math.PI / 2);
    expect(npc).toEqual({ id: 'guard', x: 2, y: 2 });
  });
});
