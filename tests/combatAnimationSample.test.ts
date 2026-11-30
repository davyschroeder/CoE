import { describe, expect, it, vi } from 'vitest';
import { CombatAnimationQueue, type CombatWalkHooks } from '../src/ui/render/combatAnimation';

const hooks = (): CombatWalkHooks => ({ startWalk: vi.fn(), advanceWalk: () => true, skipWalk: vi.fn() });

describe('combat sprite action sampling', () => {
  it('samples the queue clock without starting delayed clips, advancing time, or firing marks', () => {
    const queue = new CombatAnimationQueue(), impact = vi.fn();
    const direction = Object.freeze({ x: -2, y: 1 });
    queue.enqueue({ duration: 120, clips: [
      { id: 'hero', kind: 'attack', duration: 80, delay: 20, direction },
    ], marks: [{ at: 70, fire: impact }] });
    expect(queue.activeClipFor('hero')).toBeUndefined();
    queue.tick(10, hooks());
    expect(queue.activeClipFor('hero')).toBeUndefined();
    queue.tick(30, hooks());
    for (let i = 0; i < 20; i++) {
      expect(queue.activeClipFor('hero')).toEqual({ kind: 'attack', progress: .25, direction });
    }
    expect(queue.activeClipFor('someone-else')).toBeUndefined();
    expect(impact).not.toHaveBeenCalled();
    const snapshot = queue.activeClipFor('hero')!;
    (snapshot.direction as { x: number; y: number }).x = 99;
    expect(queue.activeClipFor('hero')!.direction).toEqual({ x: -2, y: 1 });
    expect(direction).toEqual({ x: -2, y: 1 });
    queue.tick(60, hooks());
    expect(impact).toHaveBeenCalledTimes(1);
    expect(queue.busy).toBe(true);
    expect(queue.activeClipFor('hero')).toBeUndefined();
  });

  it('gives fall and impact reactions priority only while their own clips are playing', () => {
    const queue = new CombatAnimationQueue(), direction = { x: 1, y: 0 };
    queue.enqueue({ duration: 120, clips: [
      { id: 'hero', kind: 'attack', duration: 100, direction },
      { id: 'hero', kind: 'cast', duration: 100, direction },
      { id: 'hero', kind: 'dodge', duration: 45, delay: 10, direction },
      { id: 'hero', kind: 'hit', duration: 40, delay: 20, direction },
      { id: 'hero', kind: 'fall', duration: 20, delay: 50, direction },
    ] });
    queue.tick(0, hooks());
    expect(queue.activeClipFor('hero')?.kind).toBe('cast');
    queue.tick(15, hooks());
    expect(queue.activeClipFor('hero')?.kind).toBe('dodge');
    queue.tick(10, hooks());
    expect(queue.activeClipFor('hero')?.kind).toBe('hit');
    queue.tick(30, hooks());
    expect(queue.activeClipFor('hero')).toEqual({ kind: 'fall', progress: .25, direction });
    queue.tick(25, hooks());
    expect(queue.activeClipFor('hero')?.kind).toBe('cast');
    queue.tick(30, hooks());
    expect(queue.activeClipFor('hero')).toBeUndefined();
    queue.tick(10, hooks());
    expect(queue.busy).toBe(false);
  });

  it('leaves no action sample after instant completion or cancellation', () => {
    const queue = new CombatAnimationQueue();
    queue.enqueue({ duration: 200, clips: [
      { id: 'hero', kind: 'cast', duration: 200, direction: { x: 0, y: -1 } },
    ] });
    queue.tick(20, hooks());
    expect(queue.activeClipFor('hero')?.progress).toBe(.1);
    queue.tick(0, hooks(), true);
    expect(queue.activeClipFor('hero')).toBeUndefined();
    expect(queue.busy).toBe(false);
    queue.enqueue({ duration: 200, clips: [
      { id: 'hero', kind: 'hit', duration: 200, direction: { x: 1, y: 0 } },
    ] });
    queue.tick(20, hooks());
    queue.clear();
    expect(queue.activeClipFor('hero')).toBeUndefined();
  });
});
