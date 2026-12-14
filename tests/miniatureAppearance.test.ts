import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../src/engine/types';
import { random, seeded, setRandomSource } from '../src/core/rng';
import { COMPANIONS } from '../src/data/companions';
import { ENEMIES } from '../src/data/enemies';
import { NPCS } from '../src/data/npcs';
import { MAPS } from '../src/data/maps/prologue';
import { PLAYER_PORTRAITS } from '../src/ui/portraits';
import {
  DIRECTIONAL_SHEETS, MINIATURE_APPEARANCES, COMPANION_MINIATURES, ENEMY_MINIATURES,
  NPC_MINIATURES, PLAYER_PORTRAIT_MINIATURES, resolveMiniatureAppearance,
} from '../src/ui/render/miniatureAppearance';

function character(overrides: Partial<Character> = {}): Character {
  return {
    id: 'player', kind: 'player', name: 'A traveller', ancestry: 'human', classId: 'fighter',
    portrait: { hue: 30, sigil: '', initials: 'AT', style: 0 }, ...overrides,
  } as Character;
}

afterEach(() => { setRandomSource(null); vi.restoreAllMocks(); });

describe('directional miniature identities', () => {
  it('defines fifty-two immutable bodies in thirteen agreed four-row sheets', () => {
    const appearances = Object.values(MINIATURE_APPEARANCES);
    expect(DIRECTIONAL_SHEETS).toHaveLength(13); expect(appearances).toHaveLength(52);
    expect(new Set(appearances.map(art => `${art.sheet}:${art.row}`)).size).toBe(52);
    for (const art of appearances) {
      expect(art.sheet).toBe(DIRECTIONAL_SHEETS[art.page]);
      expect(art.row).toBeGreaterThanOrEqual(0); expect(art.row).toBeLessThan(4);
      expect(art.height).toBeGreaterThan(.4); expect(art.height).toBeLessThan(1.4);
      expect(Object.isFrozen(art)).toBe(true);
    }
  });

  it('explicitly covers every enemy template without letting its name or fighter defaults choose a body', () => {
    for (const enemy of ENEMIES) {
      expect(Object.hasOwn(ENEMY_MINIATURES, enemy.id), enemy.id).toBe(true);
      const c = character({ kind: 'enemy', templateId: enemy.id, creatureType: enemy.type, name: 'Wolf Kael Bellwarden' });
      expect(resolveMiniatureAppearance(c).id, enemy.id).toBe(ENEMY_MINIATURES[enemy.id]);
    }
  });

  it('explicitly covers every NPC definition and every authored NPC board placement', () => {
    const ids = new Set([...NPCS.map(npc => npc.id), ...MAPS.flatMap(map => map.objects.filter(o => o.kind === 'npc').map(o => o.id))]);
    for (const id of ids) {
      expect(Object.hasOwn(NPC_MINIATURES, id), id).toBe(true);
      expect(resolveMiniatureAppearance(undefined, 'A renamed person', id, 'W').id, id).toBe(NPC_MINIATURES[id]);
    }
  });

  it('keeps all ten companion bodies distinct and consistent with their recruitment placements', () => {
    const placements: Record<string, string> = {
      brakka: 'a1a_brakka', vaelis: 'a1v_vaelis', orren: 'a1w_orren', tessa: 'a1a_tessa',
      kael: 'a1a_kael', seris: 'a1v_seris', nima: 'a1a_nima', ilyra: 'a1a_ilyra', varek: 'a1a_varek_bound', korr: 'a1w_korr',
    };
    const selected = COMPANIONS.map(c => resolveMiniatureAppearance(character({ kind: 'companion', companionId: c.id, name: 'Fog Hound' })));
    expect(new Set(selected.map(art => art.id)).size).toBe(COMPANIONS.length);
    for (const c of COMPANIONS) {
      expect(resolveMiniatureAppearance(character({ companionId: c.id })).id).toBe(COMPANION_MINIATURES[c.id]);
      expect(resolveMiniatureAppearance(undefined, '', placements[c.id]).id).toBe(COMPANION_MINIATURES[c.id]);
      expect(resolveMiniatureAppearance(undefined, '', `comp:${c.id}`).id).toBe(COMPANION_MINIATURES[c.id]);
    }
  });

  it('resolves companion-quest people by their own identities, never the quest owner substring', () => {
    const expected = {
      cq_kael_mira: 'mira', cq_seris_children: 'pell', cq_seris_weaver: 'merchant', cq_seris_knight: 'knight',
      cq_ilyra_abel: 'smith', cq_ilyra_coll: 'smith', cq_korr_thal: 'korr', a1w_breaking: 'npc-caddoc',
      a1w_sefa: 'wayfarer', a1w_rue: 'wayfarer',
    };
    for (const [id, art] of Object.entries(expected)) {
      expect(resolveMiniatureAppearance(undefined, 'Seris Kael Korr Warden Sentry', id).id, id).toBe(art);
    }
  });

  it('keeps named NPCs recognizable when their encounter becomes combat', () => {
    for (const [npc, enemy] of [
      ['halric', 'bellwarden'], ['sentinel', 'echo_sentinel'], ['a1v_dome_wyrm', 'ossaryx'],
      ['ysolt', 'seeker_ysolt'], ['dag', 'sellsword_captain'], ['a1w_caddoc', 'a1w_caddoc_foe'],
      ['a1a_sollace', 'a1a_sollace'], ['a1a_oakes', 'a1a_oakes'], ['a1v_vex', 'a1v_high_seeker'],
    ]) {
      expect(resolveMiniatureAppearance(undefined, '', npc).id).toBe(resolveMiniatureAppearance(character({ kind: 'enemy', templateId: enemy })).id);
    }
  });

  it('maps all sixteen cosmetic portrait choices independently of player names, roles and glyphs', () => {
    expect(PLAYER_PORTRAITS).toHaveLength(16);
    for (const portrait of PLAYER_PORTRAITS) {
      expect(Object.hasOwn(PLAYER_PORTRAIT_MINIATURES, portrait.id), portrait.id).toBe(true);
      const c = character({ portrait: { hue: 20, sigil: 'W', initials: 'KW', style: 0, art: portrait.id } });
      for (const name of ['Wolf', 'The Bellwarden', 'Kael Veyran', 'A different name']) {
        expect(resolveMiniatureAppearance({ ...c, name }, 'skeleton wizard', '', '☽').id).toBe(PLAYER_PORTRAIT_MINIATURES[portrait.id]);
      }
    }
  });

  it('gives older saves deterministic class/ancestry bodies and presentation-only small stature', () => {
    expect(resolveMiniatureAppearance(character({ classId: 'wizard' })).id).toBe('arcanist');
    expect(resolveMiniatureAppearance(character({ classId: 'ranger' })).id).toBe('warden');
    expect(resolveMiniatureAppearance(character({ ancestry: 'dwarf', classId: 'wizard' })).id).toBe('stoneguard');
    expect(resolveMiniatureAppearance(character({ ancestry: 'ashkin', classId: 'rogue' })).id).toBe('ashkin');
    const portrait = { hue: 0, sigil: '', initials: '', style: 0, art: 'hero-arcanist' };
    const tall = resolveMiniatureAppearance(character({ portrait }));
    const small = resolveMiniatureAppearance(character({ portrait, ancestry: 'gnome' }));
    expect(small.id).toBe(tall.id); expect(small.height).toBeLessThan(tall.height);
    expect(small).toBe(resolveMiniatureAppearance(character({ portrait, ancestry: 'gnome' })));
  });

  it('supplies body-specific movement metrics and transparent variants for known echoes', () => {
    expect(MINIATURE_APPEARANCES.wolf.motion).toBe('quadruped');
    expect(MINIATURE_APPEARANCES.crystalwyrm.motion).toBe('quadruped');
    expect(MINIATURE_APPEARANCES.crawler.motion).toBe('crawler');
    expect(MINIATURE_APPEARANCES.wraith.motion).toBe('hover');
    expect(MINIATURE_APPEARANCES.vaelis.motion).toBe('robe');
    expect(MINIATURE_APPEARANCES.pell.height).toBeLessThan(MINIATURE_APPEARANCES.guard.height);
    for (const id of ['ysolde_echo', 'a1w_maddie', 'a1w_lenn', 'cq_ilyra_coll', 'cq_korr_thal']) {
      const art = resolveMiniatureAppearance(undefined, '', id);
      expect(art.motion).toBe('hover'); expect(art.alpha).toBeLessThan(1); expect(Object.isFrozen(art)).toBe(true);
    }
    expect(resolveMiniatureAppearance(undefined, '', 'a1w_lenn_home').alpha).toBeUndefined();
  });

  it('ignores unknown and inherited property names instead of guessing identities from display text', () => {
    for (const id of ['unknown', 'constructor', '__proto__']) {
      expect(resolveMiniatureAppearance(undefined, 'Wolf Brakka', id).id).toBe('scholar');
      expect(resolveMiniatureAppearance(character({ kind: 'enemy', templateId: id, creatureType: 'beast' })).id).toBe('wolf');
      expect(resolveMiniatureAppearance(character({ portrait: { hue: 0, sigil: '', initials: '', style: 0, art: id } })).id).toBe('knight');
    }
  });

  it('never mutates saved appearance inputs or consumes gameplay randomness', () => {
    const c = Object.freeze(character({ ancestry: 'gnome', name: 'Wolf', portrait: Object.freeze({ hue: 60, sigil: 'x', initials: 'W', style: 0, art: 'hero-wayfarer' }) }));
    const before = JSON.stringify(c), expected = seeded(7435);
    setRandomSource(seeded(7435)); expect(random()).toBe(expected());
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Artwork identity must not draw randomness'); });
    for (let i = 0; i < 20; i++) {
      expect(resolveMiniatureAppearance(c).id).toBe('wayfarer');
      resolveMiniatureAppearance(undefined, '', 'cq_kael_mira');
    }
    expect(JSON.stringify(c)).toBe(before); expect(random()).toBe(expected());
  });
});
