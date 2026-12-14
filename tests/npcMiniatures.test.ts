import { describe, expect, it } from 'vitest';
import type { Character } from '../src/engine/types';
import { NPCS } from '../src/data/npcs';
import {
  COMPANION_MINIATURES, DIRECTIONAL_SHEETS, MINIATURE_APPEARANCES,
  PLAYER_PORTRAIT_MINIATURES, resolveMiniatureAppearance,
} from '../src/ui/render/miniatureAppearance';

const named = [
  ['a1a_cole', 'npc-cole', 'npcs-a', 0],
  ['a1a_greaves', 'npc-greaves', 'npcs-a', 1],
  ['a1a_brisk', 'npc-brisk', 'npcs-a', 2],
  ['a1a_harrow', 'npc-harrow', 'npcs-a', 3],
  ['a1w_aunra', 'npc-aunra', 'npcs-b', 0],
  ['a1w_caddoc', 'npc-caddoc', 'npcs-b', 1],
  ['a1w_dunla', 'npc-dunla', 'npcs-b', 2],
  ['a1w_agna', 'npc-agna', 'npcs-b', 3],
  ['a1v_severin', 'npc-severin', 'npcs-c', 0],
  ['a1v_vex', 'npc-vex', 'npcs-c', 1],
  ['a1v_refugee', 'npc-annet', 'npcs-c', 2],
  ['a1v_rider', 'npc-ressa', 'npcs-c', 3],
] as const;

function character(overrides: Partial<Character>): Character {
  return {
    id: 'temporary-encounter-id', kind: 'enemy', name: 'Kael the Scholar',
    ancestry: 'human', classId: 'fighter',
    portrait: { hue: 30, sigil: '', initials: 'KS', style: 0 }, ...overrides,
  } as Character;
}

describe('named NPC miniature artwork', () => {
  it.each(named)('maps authored %s to its own art row, including an allied representation', (npcId, body, sheet, row) => {
    expect(NPCS.some(npc => npc.id === npcId)).toBe(true);
    const appearance = resolveMiniatureAppearance(undefined, 'Kael the Guard', npcId, 'K');
    expect(appearance.id).toBe(body);
    expect(appearance.sheet).toBe(sheet); expect(appearance.row).toBe(row);
    expect(resolveMiniatureAppearance(character({ id: npcId, kind: 'ally' })).id).toBe(body);
  });

  it('gives all twelve people distinct bodies without borrowing a companion or cosmetic player identity', () => {
    const bodies = named.map(([npcId]) => resolveMiniatureAppearance(undefined, '', npcId).id);
    expect(new Set(bodies).size).toBe(12);
    const protectedBodies = new Set([...Object.values(COMPANION_MINIATURES), ...Object.values(PLAYER_PORTRAIT_MINIATURES)]);
    for (const body of bodies) expect(protectedBodies.has(body), body).toBe(false);
  });

  it('appends three complete packaged pages without moving the original ten sheets', () => {
    expect(DIRECTIONAL_SHEETS.slice(0, 10)).toEqual([
      'heroes-a', 'heroes-b', 'companions-a', 'companions-b', 'companions-c',
      'monsters-a', 'monsters-b', 'civilians-a', 'civilians-b', 'civilians-c',
    ]);
    expect(DIRECTIONAL_SHEETS.slice(10)).toEqual(['npcs-a', 'npcs-b', 'npcs-c']);
    const packaged = Object.keys(import.meta.glob('../public/art/directional/npcs-*.webp'));
    expect(packaged.sort()).toEqual(['npcs-a', 'npcs-b', 'npcs-c'].map(sheet => `../public/art/directional/${sheet}.webp`));
    const cells = named.map(([npcId]) => resolveMiniatureAppearance(undefined, '', npcId));
    expect(new Set(cells.map(art => `${art.sheet}:${art.row}`)).size).toBe(12);
    for (const art of cells) expect(art.page).toBe(10 + ['npcs-a', 'npcs-b', 'npcs-c'].indexOf(art.sheet));
  });

  it('retains Caddoc at the Stone and both named enemy identities across presentation contexts', () => {
    const caddoc = resolveMiniatureAppearance(undefined, '', 'a1w_caddoc');
    expect(resolveMiniatureAppearance(undefined, '', 'a1w_breaking')).toBe(caddoc);
    expect(resolveMiniatureAppearance(character({ templateId: 'a1w_caddoc_foe', name: 'A renamed foe' }))).toBe(caddoc);
    const vex = resolveMiniatureAppearance(undefined, '', 'a1v_vex');
    expect(resolveMiniatureAppearance(character({ templateId: 'a1v_high_seeker', name: 'A renamed foe' }))).toBe(vex);
    expect(vex.id).toBe('npc-vex'); expect(caddoc.id).toBe('npc-caddoc');
  });

  it('keeps canonical stature and the Archon projection as presentation-only appearance properties', () => {
    const dunla = resolveMiniatureAppearance(undefined, '', 'a1w_dunla');
    expect(dunla.height).toBe(.65);
    expect(dunla.height).toBeLessThan(resolveMiniatureAppearance(undefined, '', 'a1w_agna').height);
    const archon = resolveMiniatureAppearance(undefined, '', 'a1v_severin');
    expect(archon.id).toBe('npc-severin'); expect(archon.motion).toBe('hover'); expect(archon.alpha).toBe(.65);
    expect(MINIATURE_APPEARANCES['npc-severin'].alpha).toBeUndefined();
    expect(Object.isFrozen(archon)).toBe(true);
    expect(resolveMiniatureAppearance(undefined, '', 'a1w_lenn').alpha).toBe(.65);
    expect(resolveMiniatureAppearance(undefined, '', 'a1w_lenn_home').alpha).toBeUndefined();
  });
});
