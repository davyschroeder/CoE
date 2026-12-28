/**
 * Who speaks with which voice. Pure data and logic (no browser APIs), so it can be tested.
 *
 * Two open text-to-speech engines, both English and both downloaded at play time from Hugging Face:
 *  - Supertonic 2 (Supertone, OpenRAIL-M): ten studio voices, the most natural. Used in "full" mode for
 *    the Dungeon Master and nine of the companions.
 *  - Piper (rhasspy, MIT) with the VCTK voice (109 British, Irish, Scottish and other English speakers,
 *    CC BY 4.0): the story narrator, Korr and every other character. In "light" mode Piper speaks for
 *    everyone, which is a much smaller download.
 *
 * Roles: 'dm' is the Dungeon Master (dialogue narration and the stage directions around quoted
 * speech), 'narrator' reads the story passages (arriving in a new place, the epilogues), 'comp:<id>'
 * a companion, anything else an NPC id from data/npcs.ts.
 */

export type VoiceMode = 'light' | 'full';
export type SupertonicStyle = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'F1' | 'F2' | 'F3' | 'F4' | 'F5';

export interface SupertonicVoice { engine: 'supertonic'; style: SupertonicStyle; speed?: number; rate?: number }
/** `speaker` is a VCTK speaker id; `length` > 1 speaks slower; `rate` != 1 also shifts the pitch on playback. */
export interface PiperVoice { engine: 'piper'; speaker: string; length?: number; rate?: number }
export type VoiceSpec = SupertonicVoice | PiperVoice;

const st = (style: SupertonicStyle, speed = 1, rate = 1): SupertonicVoice => ({ engine: 'supertonic', style, speed, rate });
const pp = (speaker: string, length = 1, rate = 1): PiperVoice => ({ engine: 'piper', speaker, length, rate });

/** Supertonic voice descriptions (from Supertone's demo), so the casting choices can be checked. */
export const SUPERTONIC_STYLES: Record<SupertonicStyle, string> = {
  M1: 'Alex: lively, upbeat, confident', M2: 'James: deep, robust, calm and serious', M3: 'Robert: polished and authoritative',
  M4: 'Sam: soft, gentle, youthful and friendly', M5: 'Daniel: warm, soft-spoken, a natural storyteller',
  F1: 'Sarah: calm, slightly low, steady', F2: 'Lily: bright, cheerful, playful', F3: 'Jessica: clear and articulate',
  F4: 'Olivia: crisp, confident, strong delivery', F5: 'Emily: kind, gentle, soothing',
};

interface CastEntry { full: VoiceSpec; light: VoiceSpec; note: string }

/** The Dungeon Master, the narrator and the companions. */
export const MAIN_CAST: Record<string, CastEntry> = {
  dm: { full: st('M5', 0.97), light: pp('p254', 1.05), note: 'Dungeon Master: warm storyteller' },
  narrator: { full: pp('p225', 1.08), light: pp('p225', 1.08), note: 'Story narrator: calm Southern English' },
  'comp:vaelis': { full: st('M2'), light: pp('p226'), note: 'Elf wizard, scholar: deep and composed' },
  'comp:kael': { full: st('M1', 1.04), light: pp('p243', 0.97), note: 'Rogue: quick, charming, London' },
  'comp:varek': { full: st('M3', 0.97), light: pp('p258', 1.04), note: 'Warlock of noble birth: polished' },
  'comp:orren': { full: st('M4'), light: pp('p298'), note: 'Halfling ranger: soft and friendly' },
  'comp:korr': { full: pp('p237', 1.06, 0.93), light: pp('p237', 1.06, 0.93), note: 'Ashkin barbarian: low Fife voice, pitched down' },
  'comp:brakka': { full: st('F1', 0.98), light: pp('p234'), note: 'Dwarf fighter: low and steady' },
  'comp:nima': { full: st('F2', 1.04), light: pp('p288', 0.96), note: 'Wild sorcerer: bright and playful' },
  'comp:tessa': { full: st('F3'), light: pp('p240'), note: 'Gnome bard: clear and articulate' },
  'comp:seris': { full: st('F4', 0.98), light: pp('p267'), note: 'Paladin: crisp and confident' },
  'comp:ilyra': { full: st('F5', 0.96), light: pp('p231', 1.04), note: 'Hearth cleric: kind and gentle' },
};

/**
 * Every NPC has their own VCTK speaker, chosen by gender, age and character (accent shown for
 * reference). The same voice is used in both modes.
 */
export const NPC_CAST: Record<string, PiperVoice> = {
  // Prologue: Hollowmere
  maren: pp('p228', 1.04), // gentle archivist; Southern England
  wenna: pp('p277', 1.1, 0.95), // 88-year-old hedge-witch; NE England
  hale: pp('p227', 1.02), // grey-bearded captain; Cumbria, the oldest VCTK man
  mayor: pp('p250'), // practical mayor; SE England
  tobin: pp('p259', 0.96), // chatty innkeeper; Nottingham
  garrick: pp('p256', 1.04), // blacksmith with a bellows voice; Birmingham
  ysolde: pp('p244', 0.97), // sharp merchant; Manchester
  ysolde_echo: pp('p244', 1.05, 0.95), // the same woman as an angrier echo
  pell: pp('p273', 0.95, 1.14), // ten-year-old boy; pitched up
  corvin: pp('p279', 0.95), // nervous scholar; Leicester
  dag: pp('p274', 0.98), // loud mercenary captain; Essex
  lio: pp('p286', 0.97), // young minstrel; Newcastle
  hob: pp('p270', 1.1, 0.96), // old farmer; Yorkshire
  mira: pp('p261', 0.95, 1.06), // twelve-year-old lantern-seller; Belfast
  abel: pp('p278', 1.03), // big miller; Cheshire
  lira: pp('p317', 1.05, 1.1), // small echo-girl
  halric: pp('p287', 1.18, 0.9), // man fused with a bell; slow and low
  ysolt: pp('p262', 1.04), // Seeker, "a voice like a closing door"; Edinburgh, lowest female voice
  maelis: pp('p265', 1.15, 0.93), // very old woman's voice from the Heart; Ross
  sentinel: pp('p374', 1.2, 0.86), // stone construct
  // Act I: the Whispering Woods
  a1w_aunra: pp('p249', 1.12, 0.95), // ancient elf Greenmother; Aberdeen
  a1w_caddoc: pp('p281', 1.05), // Thorn-Elder; Edinburgh
  a1w_agna: pp('p269'), // woodcutters' forewoman; Newcastle
  a1w_sefa: pp('p264'), // warden; West Lothian
  a1w_rue: pp('p351', 0.96), // fierce sixteen-year-old; Derry
  a1w_lenn: pp('p284', 1.05), // grey-bearded woodcutter; Fife
  a1w_dunla: pp('p266'), // halfling quartermaster; Athlone
  a1w_piet: pp('p271', 0.97), // young woodcutter; Fife
  a1w_maddie: pp('p239', 1.1), // fading woman; SW England
  // Act I: Ashenford
  a1a_greaves: pp('p232', 1.03), // polite factor; Southern England
  a1a_dray: pp('p230', 1.02), // garrison commander; Stockton-on-Tees
  a1a_bram: pp('p263', 1.05), // master glazier; Aberdeen
  a1a_sollace: pp('p257', 1.06), // the gentlest voice in the square; Southern England
  a1a_wick: pp('p276', 1.02), // archivist of the Unbound; Oxford
  a1a_hooper: pp('p260', 1.12), // huge, slow-spoken cooper; Orkney
  a1a_pike: pp('p252', 0.98), // prim registrar; Edinburgh
  a1a_oakes: pp('p246'), // barge-salvager; Selkirk
  a1a_iven: pp('p275', 1.03), // penitent priest; Midlothian
  a1a_brisk: pp('p236', 0.94), // quick-tongued tincture seller; Manchester
  a1a_rusk: pp('p285', 0.98), // young lieutenant reading from a card; Edinburgh
  a1a_cole: pp('p233'), // toll sergeant; Staffordshire
  a1a_harrow: pp('p268', 1.02), // matron of the Wren House; Southern England
  a1a_annick: pp('p283'), // refugee; Cork
  a1a_odile: pp('p253', 1.04), // small, immovable sister; Cardiff
  a1a_calder: pp('p293'), // loud innkeeper; Belfast
  a1a_mott: pp('p364', 1.06), // heavy, tired bailiff; Donegal
  a1a_tarrant: pp('p304'), // quartermaster; Belfast
  a1a_aldo: pp('p247', 1.1, 0.95), // old glassblower; Argyll
  a1a_jory: pp('p302', 1.04, 1.16), // eight-year-old Veilborn boy, very still; pitched up
  a1a_pip: pp('p363', 0.96, 1.08), // fifteen-year-old fiddler, all nerve; slightly pitched up
  // Act I: Valdros
  a1v_severin: pp('p245', 1.06), // Archon, quietly spoken; Dublin
  a1v_ossaryx: pp('p347', 1.18, 0.82), // the Gloaming Wyrm; pitched far down
  a1v_scout: pp('p255', 0.94), // terrified nineteen-year-old; Galloway
  a1v_archivist: pp('p241', 1.1, 0.95), // old Ithari archivist; Perth
  a1v_lamplighter: pp('p295', 1.04), // lamplighter; Dublin
  a1v_lanternbearer: pp('p313', 1.06), // woman who remembers you; County Down
  a1v_refugee: pp('p282', 1.04), // widow from Brindle Ford; Newcastle
  a1v_rider: pp('p314'), // hard-faced outrider; Cape Town
  a1v_vex: pp('p292', 1.06), // big, calm High Seeker; Belfast
};

/** Spare voices for NPCs added later without a casting entry (picked by a stable hash of the id). */
const SPARE: string[] = ['p272', 'p316', 'p311', 'p334', 'p248', 'p335', 'p323', 'p336', 'p303', 'p312', 'p299', 'p294'];

function hash(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

/** The voice for a speaker in the chosen mode. Unknown speakers get a stable spare voice. */
export function voiceFor(speaker: string, mode: VoiceMode): VoiceSpec {
  const main = MAIN_CAST[speaker];
  if (main) return mode === 'full' ? main.full : main.light;
  const npc = NPC_CAST[speaker];
  if (npc) return npc;
  if (speaker === 'player') return MAIN_CAST.dm[mode === 'full' ? 'full' : 'light'];
  return pp(SPARE[hash(speaker) % SPARE.length]);
}

/** A short, stable key for a voice, so the same voice is recognised across lines. */
export function voiceKey(v: VoiceSpec): string {
  return v.engine === 'supertonic' ? `st:${v.style}:${v.speed ?? 1}:${v.rate ?? 1}` : `pp:${v.speaker}:${v.length ?? 1}:${v.rate ?? 1}`;
}
