import { describe, it, expect } from 'vitest';
import { MAIN_CAST, NPC_CAST, NPC_FULL, voiceFor, voiceKey, styleId, SUPERTONIC_STYLES } from '../src/audio/voice/cast';
import { splitLine, cleanForSpeech, chunkSentences, findQuotes, supertonicText } from '../src/audio/voice/script';
import { piecesFor } from '../src/audio/voice';
import { ALL_DIALOGUES } from '../src/data/dialogue/index';
import { NPCS } from '../src/data/npcs';
import { COMPANIONS } from '../src/data/companions';
import VCTK from './fixtures/vctk-speakers.json';

const vctk = VCTK as Record<string, { gender: 'M' | 'F'; accent: string; f0: number }>;

/** Gender of each NPC as written (checked against their descriptions and the pronouns in their scenes). */
const NPC_GENDER: Record<string, 'M' | 'F'> = {
  maren: 'F', wenna: 'F', hale: 'M', mayor: 'F', tobin: 'M', garrick: 'M', ysolde: 'F', ysolde_echo: 'F', pell: 'M', corvin: 'M', dag: 'M',
  lio: 'M', hob: 'M', mira: 'F', abel: 'M', lira: 'F', halric: 'M', ysolt: 'F', maelis: 'F', sentinel: 'M',
  a1w_aunra: 'F', a1w_caddoc: 'M', a1w_agna: 'F', a1w_sefa: 'F', a1w_rue: 'F', a1w_lenn: 'M', a1w_dunla: 'F', a1w_piet: 'M', a1w_maddie: 'F',
  a1a_greaves: 'M', a1a_dray: 'F', a1a_bram: 'M', a1a_sollace: 'F', a1a_wick: 'F', a1a_hooper: 'M', a1a_pike: 'M', a1a_oakes: 'M', a1a_iven: 'M',
  a1a_brisk: 'F', a1a_rusk: 'M', a1a_cole: 'F', a1a_harrow: 'F', a1a_annick: 'F', a1a_odile: 'F', a1a_calder: 'F', a1a_mott: 'M', a1a_tarrant: 'M',
  a1a_aldo: 'M', a1a_jory: 'M', a1a_pip: 'M', a1v_severin: 'M', a1v_ossaryx: 'M', a1v_scout: 'M', a1v_archivist: 'M', a1v_lamplighter: 'F', a1v_lanternbearer: 'F',
  a1v_refugee: 'F', a1v_rider: 'F', a1v_vex: 'M',
};
// Boys and dragons get a voice of the other register or a pitched one on purpose.
const PITCHED = new Set(['pell']);

function speakers(): Set<string> {
  const out = new Set<string>();
  for (const t of ALL_DIALOGUES) for (const n of Object.values(t.nodes)) {
    out.add(n.speaker ?? 'dm');
    for (const ij of n.interjections ?? []) if (ij.who !== 'any') out.add(`comp:${ij.who}`);
  }
  return out;
}

describe('voice cast', () => {
  it('every speaker in the game has a cast voice in both modes (no fallback voices)', () => {
    for (const sp of speakers()) {
      if (sp === 'player') continue;
      expect(MAIN_CAST[sp] ?? NPC_CAST[sp], sp).toBeTruthy();
      for (const mode of ['light', 'full'] as const) {
        const v = voiceFor(sp, mode);
        if (v.engine === 'piper') expect(vctk[v.speaker], `${sp} ${v.speaker}`).toBeTruthy();
        else expect(SUPERTONIC_STYLES[v.style]).toBeTruthy();
      }
    }
    for (const n of NPCS) expect(NPC_CAST[n.id], n.id).toBeTruthy();
    for (const c of COMPANIONS) expect(MAIN_CAST[`comp:${c.id}`], c.id).toBeTruthy();
  });

  it('full mode: Supertonic for the Dungeon Master and nine companions, each a different voice', () => {
    const st = Object.entries(MAIN_CAST).filter(([, e]) => e.full.engine === 'supertonic');
    expect(st.map(([k]) => k).sort()).toEqual(['comp:brakka', 'comp:ilyra', 'comp:kael', 'comp:nima', 'comp:orren', 'comp:seris', 'comp:tessa', 'comp:vaelis', 'comp:varek', 'dm']);
    const styles = st.map(([, e]) => (e.full as { style: string }).style);
    expect(new Set(styles).size).toBe(styles.length);
    expect(MAIN_CAST.narrator.full.engine).toBe('piper');
    expect(MAIN_CAST['comp:korr'].full.engine).toBe('piper');
  });

  it('companions keep their gender in both modes', () => {
    for (const c of COMPANIONS) {
      const e = MAIN_CAST[`comp:${c.id}`];
      const g = c.pronoun === 'she' ? 'F' : 'M';
      for (const v of [e.full, e.light]) {
        if (v.engine === 'supertonic') expect(v.style[0], c.id).toBe(g);
        else expect(vctk[v.speaker].gender, c.id).toBe(g);
      }
    }
  });

  it('every voice in light mode is distinct among the main cast, and no NPC borrows one of them', () => {
    const main = Object.values(MAIN_CAST).map((e) => voiceKey(e.light));
    expect(new Set(main).size).toBe(main.length);
    const mainSpeakers = new Set(Object.values(MAIN_CAST).flatMap((e) => [e.full, e.light]).filter((v) => v.engine === 'piper').map((v) => (v as { speaker: string }).speaker));
    for (const [id, v] of Object.entries(NPC_CAST)) expect(mainSpeakers.has(v.speaker), `${id} uses ${v.speaker}`).toBe(false);
  });

  it('each NPC has their own speaker (an echo may share with the person it echoes) and the right gender', () => {
    const seen = new Map<string, string>();
    for (const [id, v] of Object.entries(NPC_CAST)) {
      const other = seen.get(v.speaker);
      if (other) expect([other, id].sort().join('+'), v.speaker).toBe('ysolde+ysolde_echo');
      seen.set(v.speaker, id);
      expect(NPC_GENDER[id], `${id} needs a gender entry`).toBeTruthy();
      if (!PITCHED.has(id)) expect(vctk[v.speaker].gender, `${id} (${v.speaker})`).toBe(NPC_GENDER[id]);
      expect(v.rate ?? 1).toBeGreaterThan(0.75); expect(v.rate ?? 1).toBeLessThan(1.25);
      expect(v.length ?? 1).toBeGreaterThan(0.85); expect(v.length ?? 1).toBeLessThan(1.3);
    }
  });

  it('full mode: every NPC speaks with their own blend of two Supertonic voices of their gender', () => {
    const seen = new Map<string, string>();
    for (const id of Object.keys(NPC_CAST)) {
      const v = voiceFor(id, 'full');
      expect(v.engine, id).toBe('supertonic');
      if (v.engine !== 'supertonic') continue;
      expect(v.mix, `${id} is a blend`).toBeTruthy();
      const { style: a } = v, { style: b, weight } = v.mix!;
      expect(a < b, `${id}: write the pair in order`).toBe(true);
      expect(weight).toBeGreaterThan(0.1); expect(weight).toBeLessThan(0.9);
      const gender = NPC_GENDER[id];
      expect(a[0] + b[0], `${id} (${gender})`).toBe(gender + gender);
      expect(v.speed ?? 1).toBeGreaterThan(0.8); expect(v.speed ?? 1).toBeLessThan(1.15);
      expect(v.rate ?? 1).toBeGreaterThan(0.75); expect(v.rate ?? 1).toBeLessThan(1.25);
      const blend = styleId(v);
      if (id !== 'ysolde_echo') {
        expect(seen.get(blend), `${id} and ${seen.get(blend)} share ${blend}`).toBeUndefined();
        seen.set(blend, id);
      }
    }
    expect(styleId(NPC_FULL.ysolde_echo)).toBe(styleId(NPC_FULL.ysolde));
    expect(Object.keys(NPC_FULL).sort()).toEqual(Object.keys(NPC_CAST).sort());
    expect(styleId(NPC_FULL.hob)).toBe('M2+M5@0.5');
    expect(voiceFor('hob', 'light')).toEqual(NPC_CAST.hob);
  });

  it('unknown speakers get a stable spare voice', () => {
    expect(voiceFor('a2_someone', 'full')).toEqual(voiceFor('a2_someone', 'light'));
    expect(voiceKey(voiceFor('a2_someone', 'full'))).toBe(voiceKey(voiceFor('a2_someone', 'full')));
  });
});

describe('speech script', () => {
  it('quoted speech goes to the character, stage directions to the Dungeon Master', () => {
    const parts = splitLine('a1a_cole', '“Names. Business.” The sergeant doesn\'t look up. “Weapons I can see.”');
    expect(parts).toEqual([
      { role: 'a1a_cole', text: 'Names. Business.' },
      { role: 'dm', text: 'The sergeant doesn\'t look up.' },
      { role: 'a1a_cole', text: 'Weapons I can see.' },
    ]);
  });

  it('straight quotes work too, and a line without quotes is speech unless it opens with the name', () => {
    expect(splitLine('comp:vaelis', 'Vaelis frowns. "Three weeks of tremors."', 'dm', ['Vaelis']).map((p) => p.role)).toEqual(['dm', 'comp:vaelis']);
    expect(splitLine('comp:seris', 'My relic is warm. It\'s never warm.', 'dm', ['Seris'])).toEqual([{ role: 'comp:seris', text: 'My relic is warm. It\'s never warm.' }]);
    expect(splitLine('comp:ilyra', 'Ilyra goes to her. She doesn\'t say anything.', 'dm', ['Ilyra'])[0].role).toBe('dm');
  });

  it('the Dungeon Master and the narrator read their whole text, quotes included', () => {
    expect(splitLine('dm', 'When he says “expelled,” his thumb drifts.')).toEqual([{ role: 'dm', text: 'When he says expelled, his thumb drifts.' }]);
    expect(splitLine('narrator', 'The fog has lifted.')).toEqual([{ role: 'narrator', text: 'The fog has lifted.' }]);
  });

  it('cleans symbols that should not be read aloud', () => {
    expect(cleanForSpeech('*Good* — good. Hold this…')).toBe('Good, good. Hold this...');
    expect(cleanForSpeech('Salt & iron')).toBe('Salt and iron');
    expect(findQuotes('a “b” c "d"')).toEqual([[2, 4], [8, 10]]);
  });

  it('chunks long text at sentence ends with a short first piece', () => {
    const text = 'The road into Hollowmere winds between dark pines, past mile-stones nobody has read in a hundred years, and down into a valley of lanterns. '.repeat(4);
    const chunks = chunkSentences(text);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].length).toBeLessThanOrEqual(120);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(220);
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(text.trim().replace(/\s+/g, ' '));
  });

  it('every dialogue line in the game turns into speakable pieces of sane length', () => {
    let n = 0;
    for (const t of ALL_DIALOGUES) for (const node of Object.values(t.nodes)) {
      const texts = typeof node.text === 'string' ? [node.text] : node.text.map((x) => x.text);
      for (const text of texts) {
        const pieces = piecesFor([{ speaker: node.speaker ?? 'dm', text: text.replace(/\{player\}/g, 'Aria') }], 'full', true);
        for (const p of pieces) { expect(p.text.length).toBeLessThanOrEqual(260); expect(p.text).not.toMatch(/[“”*{}]/); n++; }
      }
    }
    expect(n).toBeGreaterThan(3000);
  });

  it('until Supertonic is ready, full mode speaks with the Piper voices', () => {
    const early = piecesFor([{ speaker: 'comp:kael', text: '“Hello.”' }], 'full', false);
    expect(early[0].voice.engine).toBe('piper');
    const later = piecesFor([{ speaker: 'comp:kael', text: '“Hello.”' }], 'full', true);
    expect(later[0].voice.engine).toBe('supertonic');
  });

  it('prepares text the way Supertonic expects', () => {
    expect(supertonicText('“Good — good,” she said')).toBe('"Good - good," she said.');
  });
});
