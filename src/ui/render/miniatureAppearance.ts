import type { Character } from '../../engine/types';

/** Each local sheet has four bodies and eight actual views: S, SW, W, NW, N, NE, E, SE. */
export const DIRECTIONAL_SHEETS = [
  'heroes-a', 'heroes-b', 'companions-a', 'companions-b', 'companions-c',
  'monsters-a', 'monsters-b', 'civilians-a', 'civilians-b', 'civilians-c',
  'npcs-a', 'npcs-b', 'npcs-c',
] as const;
export type MiniatureMotion = 'biped' | 'robe' | 'quadruped' | 'crawler' | 'hover';

// Row order is an asset contract. Heights are visual tile-width units, never size/range rules.
const BODIES = [
  ['knight', .98, 'biped'], ['arcanist', .97, 'robe'], ['wayfarer', .94, 'biped'], ['veilborn', .98, 'robe'],
  ['stoneguard', .73, 'biped'], ['ashkin', 1.02, 'robe'], ['warden', .95, 'biped'], ['lightbearer', .98, 'robe'],
  ['brakka', .73, 'biped'], ['vaelis', 1.00, 'robe'], ['orren', .64, 'biped'], ['tessa', .63, 'biped'],
  ['kael', .94, 'biped'], ['seris', .99, 'biped'], ['nima', .95, 'robe'], ['ilyra', .96, 'robe'],
  ['varek', .99, 'robe'], ['korr', 1.04, 'biped'], ['bellwarden', 1.16, 'hover'], ['crawler', .49, 'crawler'],
  ['wolf', .56, 'quadruped'], ['wraith', .98, 'hover'], ['skeleton', .92, 'biped'], ['cultist', .97, 'robe'],
  ['ogre', 1.18, 'biped'], ['crystalwyrm', 1.25, 'quadruped'], ['sentinel', 1.08, 'biped'], ['brigand', .94, 'biped'],
  ['innkeeper', .86, 'biped'], ['smith', .94, 'biped'], ['witch', .89, 'robe'], ['mayor', .91, 'robe'],
  ['scholar', .93, 'robe'], ['guard', .98, 'biped'], ['merchant', .87, 'robe'], ['bard', .92, 'biped'],
  ['pell', .55, 'biped'], ['mira', .59, 'biped'], ['lira', .56, 'hover'], ['jory', .52, 'biped'],
  ['npc-cole', .96, 'biped'], ['npc-greaves', .95, 'robe'], ['npc-brisk', .90, 'biped'], ['npc-harrow', .86, 'robe'],
  ['npc-aunra', .99, 'robe'], ['npc-caddoc', 1.03, 'robe'], ['npc-dunla', .65, 'biped'], ['npc-agna', .87, 'biped'],
  ['npc-severin', 1.00, 'robe'], ['npc-vex', 1.08, 'biped'], ['npc-annet', .86, 'robe'], ['npc-ressa', .98, 'biped'],
] as const satisfies readonly (readonly [string, number, MiniatureMotion])[];

export type MiniatureArtId = (typeof BODIES)[number][0];
export interface MiniatureAppearance {
  readonly id: MiniatureArtId;
  /** Filename stem under art/directional/, relative to the Vite base. */
  readonly sheet: (typeof DIRECTIONAL_SHEETS)[number];
  readonly page: number;
  readonly row: number;
  readonly height: number;
  readonly motion: MiniatureMotion;
  readonly alpha?: number;
}

export const MINIATURE_APPEARANCES: Readonly<Record<MiniatureArtId, MiniatureAppearance>> = Object.freeze(
  Object.fromEntries(BODIES.map(([id, height, motion], index) => [id, Object.freeze({
    id, sheet: DIRECTIONAL_SHEETS[Math.floor(index / 4)], page: Math.floor(index / 4), row: index % 4, height, motion,
  })])) as Record<MiniatureArtId, MiniatureAppearance>,
);

type IdentityMap = Readonly<Record<string, MiniatureArtId>>;

/** Keep these identities separate from shared NPC archetypes and cosmetic player choices. */
export const COMPANION_MINIATURES: IdentityMap = Object.freeze({
  brakka: 'brakka', vaelis: 'vaelis', orren: 'orren', tessa: 'tessa',
  kael: 'kael', seris: 'seris', nima: 'nima', ilyra: 'ilyra', varek: 'varek', korr: 'korr',
});

/** Every authored enemy template is assigned explicitly, including Act I additions. */
export const ENEMY_MINIATURES: IdentityMap = Object.freeze({
  fog_hound: 'wolf', hollow_echo: 'wraith', sellsword: 'brigand', sellsword_captain: 'brigand',
  restless_pilgrim: 'skeleton', ossuary_guard: 'skeleton', ossuary_archer: 'skeleton',
  ossuary_crawler: 'crawler', echo_sentinel: 'sentinel', bellwarden: 'bellwarden',
  conclave_warden: 'guard', seeker_ysolt: 'arcanist', thornwake_warden: 'warden',
  gloam_stalker: 'wolf', covenant_soldier: 'guard', conclave_arcanist: 'cultist',
  echo_knight: 'knight', ossaryx: 'crystalwyrm', a1w_twilight_wolf: 'wolf', a1w_caddoc_foe: 'npc-caddoc',
  a1a_bailiff: 'guard', a1a_dawnblade: 'knight', a1a_sollace: 'lightbearer', a1a_rusk: 'guard',
  a1a_oakes: 'brigand', a1a_bargehand: 'brigand', a1v_high_seeker: 'npc-vex',
});

/**
 * Exact speaker/placement aliases, including recruitment and companion quests.
 * Quest ownership in an ID does not determine whose body appears on that tile.
 */
export const NPC_MINIATURES: IdentityMap = Object.freeze({
  maren: 'lightbearer', maren_night: 'lightbearer', wenna: 'witch', hale: 'guard', hale_night: 'guard',
  mayor: 'mayor', mayor_night: 'mayor', tobin: 'innkeeper', garrick: 'smith', ysolde: 'merchant',
  pell: 'pell', pell_inn: 'pell', corvin: 'scholar', dag: 'brigand', hawk_a: 'brigand', hawk_b: 'brigand',
  lio: 'bard', hob: 'smith', mira: 'mira', abel: 'smith', lira: 'lira', halric: 'bellwarden',
  ysolt: 'arcanist', maelis: 'wraith', sentinel: 'sentinel', ysolde_echo: 'merchant',

  a1w_aunra: 'npc-aunra', a1w_caddoc: 'npc-caddoc', a1w_sefa: 'wayfarer', a1w_dunla: 'npc-dunla',
  a1w_rue: 'wayfarer', a1w_agna: 'npc-agna', a1w_piet: 'smith', a1w_lenn: 'smith', a1w_maddie: 'merchant',
  a1w_lenn_home: 'smith', a1w_tree: 'wolf', a1w_breaking: 'npc-caddoc', a1w_korr: 'korr', a1w_orren: 'orren',

  a1a_cole: 'npc-cole', a1a_dray: 'guard', a1a_greaves: 'npc-greaves', a1a_mott: 'guard',
  a1a_harrow: 'npc-harrow', a1a_sollace: 'lightbearer', a1a_jory: 'jory', a1a_bram: 'smith',
  a1a_hooper: 'smith', a1a_wick: 'scholar', a1a_pike: 'scholar', a1a_brisk: 'npc-brisk',
  a1a_tarrant: 'scholar', a1a_rusk: 'guard', a1a_calder: 'merchant', a1a_pip: 'bard',
  a1a_odile: 'witch', a1a_aldo: 'smith', a1a_oakes: 'brigand', a1a_iven: 'scholar', a1a_annick: 'merchant',
  a1a_ilyra: 'ilyra', a1a_nima: 'nima', a1a_tessa: 'tessa', a1a_kael: 'kael', a1a_brakka: 'brakka',
  a1a_ysolt: 'arcanist', a1a_varek_bound: 'varek', a1a_varek_well: 'varek',

  a1v_severin: 'npc-severin', a1v_vex: 'npc-vex', a1v_ossaryx: 'crystalwyrm', a1v_scout: 'guard',
  a1v_archivist: 'scholar', a1v_lamplighter: 'smith', a1v_refugee: 'npc-annet',
  a1v_lanternbearer: 'merchant', a1v_rider: 'npc-ressa', a1v_mayor: 'mayor', a1v_hale: 'guard',
  a1v_maren_hm: 'lightbearer', a1v_seris: 'seris', a1v_vaelis: 'vaelis',
  a1v_dome_maren: 'lightbearer', a1v_dome_wyrm: 'crystalwyrm', a1h_pell: 'pell', a1h_hawks: 'brigand',

  cq_kael_mira: 'mira', cq_seris_weaver: 'merchant', cq_seris_children: 'pell', cq_seris_knight: 'knight',
  cq_ilyra_coll: 'smith', cq_ilyra_abel: 'smith', cq_korr_thal: 'korr',
});

/** HUD faces remain unchanged; these are their cosmetic full-body counterparts. */
export const PLAYER_PORTRAIT_MINIATURES: IdentityMap = Object.freeze({
  'hero-knight': 'knight', 'hero-arcanist': 'arcanist', 'hero-wayfarer': 'wayfarer', 'hero-veilborn': 'veilborn',
  'hero-stoneguard': 'stoneguard', 'hero-ashkin': 'ashkin', 'hero-warden': 'warden', 'hero-lightbearer': 'lightbearer',
  'npc-scholar': 'arcanist', 'npc-captain': 'guard', 'npc-stranger': 'scholar', 'npc-elder': 'scholar',
  'npc-alchemist': 'merchant', 'npc-outrider': 'wayfarer', 'npc-matron': 'mayor', 'npc-noble': 'bard',
});

const CLASS_MINIATURES: IdentityMap = Object.freeze({
  fighter: 'knight', paladin: 'knight', barbarian: 'brigand', rogue: 'wayfarer', ranger: 'warden',
  cleric: 'lightbearer', wizard: 'arcanist', sorcerer: 'arcanist', warlock: 'veilborn', bard: 'bard',
});
const ANCESTRY_MINIATURES: IdentityMap = Object.freeze({ dwarf: 'stoneguard', ashkin: 'ashkin', veilborn: 'veilborn' });
const CREATURE_MINIATURES: IdentityMap = Object.freeze({
  beast: 'wolf', undead: 'skeleton', echo: 'wraith', construct: 'sentinel', aberration: 'crawler', humanoid: 'brigand',
});

// Echoes retain the same underlying person rather than becoming a generic spectre.
const NPC_VARIANTS: Readonly<Record<string, MiniatureAppearance>> = Object.freeze(Object.fromEntries([
  ['ysolde_echo', 'merchant'], ['a1w_maddie', 'merchant'], ['a1w_lenn', 'smith'],
  ['cq_ilyra_coll', 'smith'], ['cq_korr_thal', 'korr'],
  ['a1v_severin', 'npc-severin'],
].map(([id, body]) => [id, Object.freeze({ ...MINIATURE_APPEARANCES[body as MiniatureArtId], motion: 'hover' as const, alpha: .65 })])));

// Cache the presentation-only height variants once; resolver calls allocate nothing.
const SHORT_APPEARANCES = Object.fromEntries((['dwarf', 'halfling', 'gnome'] as const).map(ancestry => [ancestry,
  Object.freeze(Object.fromEntries(Object.entries(MINIATURE_APPEARANCES).map(([id, art]) => [id,
    Object.freeze({ ...art, height: Math.min(art.height, ancestry === 'dwarf' ? .75 : ancestry === 'halfling' ? .65 : .63) }),
  ])) as Record<MiniatureArtId, MiniatureAppearance>),
])) as Record<string, Readonly<Record<MiniatureArtId, MiniatureAppearance>>>;

function mapped(map: IdentityMap, id: string | undefined): MiniatureArtId | undefined {
  return id !== undefined && Object.hasOwn(map, id) ? map[id] : undefined;
}

function npcAppearance(id: string): MiniatureAppearance {
  if (Object.hasOwn(NPC_VARIANTS, id)) return NPC_VARIANTS[id];
  const companionId = id.startsWith('comp:') ? id.slice(5) : id;
  return MINIATURE_APPEARANCES[mapped(COMPANION_MINIATURES, companionId) ?? mapped(NPC_MINIATURES, id) ?? 'scholar'];
}

/**
 * Board identity uses authored IDs only. Display names, roles and glyphs may be
 * localized, renamed or describe a quest owner, so they never choose artwork.
 * Reading a saved portrait choice does not change ancestry, class or save data.
 */
export function resolveMiniatureAppearance(character?: Character, _role = '', npcId = '', _glyph = ''): MiniatureAppearance {
  if (!character) return npcId ? npcAppearance(npcId) : MINIATURE_APPEARANCES.knight;
  const companion = mapped(COMPANION_MINIATURES, character.companionId);
  if (companion) return MINIATURE_APPEARANCES[companion];
  if (character.kind === 'enemy') {
    return MINIATURE_APPEARANCES[mapped(ENEMY_MINIATURES, character.templateId)
      ?? mapped(ENEMY_MINIATURES, character.id) ?? mapped(CREATURE_MINIATURES, character.creatureType) ?? 'brigand'];
  }
  if (character.kind === 'ally' && (npcId || Object.hasOwn(NPC_MINIATURES, character.id))) return npcAppearance(npcId || character.id);
  const portrait = mapped(PLAYER_PORTRAIT_MINIATURES, character.portrait?.art);
  const id = portrait ?? mapped(ANCESTRY_MINIATURES, character.ancestry) ?? mapped(CLASS_MINIATURES, character.classId) ?? 'knight';
  return Object.hasOwn(SHORT_APPEARANCES, character.ancestry) ? SHORT_APPEARANCES[character.ancestry][id] : MINIATURE_APPEARANCES[id];
}
