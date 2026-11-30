import { describe, expect, it } from 'vitest';
import { CombatScreen } from '../src/ui/screens/combat';
import { createIsoView, isoPoint, isoTileAt } from '../src/ui/render/isometric';

function screen(templateId: string) {
  const screen = Object.create(CombatScreen.prototype) as any;
  const actor = { id: 'creature', x: 12, y: 8, side: 'enemy', removed: false,
    char: { kind: 'enemy', templateId, hp: 10 } };
  Object.assign(screen, {
    canvas: { getBoundingClientRect: () => ({ left: 17, top: 23 }) },
    view: createIsoView(1440, 900, 12, 8, 72), ts: 72,
    disp: new Map(), selected: null,
    cb: { combatants: [actor], objects: [], tileChar: () => '.' },
  });
  return screen;
}

const click = (x: number, y: number) => ({ clientX: x + 17, clientY: y + 23 }) as MouseEvent;

describe('directional miniature silhouette height', () => {
  it.each([['bellwarden', 1.12], ['echo_sentinel', 1.05], ['ossaryx', 1.20]] as const)(
    'picks the visible upper body of %s above the former fixed-height box', (templateId, height) => {
      const s = screen(templateId), feet = isoPoint(12, 8, s.view);
      const event = click(feet.x, feet.y - s.ts * height);
      expect(s.toTile(event)).toEqual({ x: 12, y: 8 });
      for (const selected of [{ target: 'point' }, { target: 'enemy', area: { shape: 'radius' } }]) {
        s.selected = selected;
        expect(s.toTile(event)).toEqual(isoTileAt(feet.x, feet.y - s.ts * height, s.view));
        expect(s.toTile(event)).not.toEqual({ x: 12, y: 8 });
      }
    },
  );

  it('does not let a short crawler steal a click in the empty space above its body', () => {
    const s = screen('ossuary_crawler'), feet = isoPoint(12, 8, s.view);
    expect(s.toTile(click(feet.x, feet.y - s.ts * .42))).toEqual({ x: 12, y: 8 });
    const emptyY = feet.y - s.ts * .80;
    expect(s.toTile(click(feet.x, emptyY))).toEqual(isoTileAt(feet.x, emptyY, s.view));
    expect(s.toTile(click(feet.x, emptyY))).not.toEqual({ x: 12, y: 8 });
  });
});
