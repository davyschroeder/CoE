/**
 * Balance report (not part of the normal run): BALANCE=1 npx vitest run tests/balance.report.test.ts
 * Every encounter, fought by the AI on both sides, at several party levels and difficulties.
 */
import { describe, it } from 'vitest';
import { ENCOUNTERS } from '../src/data/encounters';
import { setRandomSource, seeded } from '../src/core/rng';
import { applyLevelUp, autoLevelChoices } from '../src/engine/character';
import { XP_TABLE } from '../src/rules/abilities';
import { Combat } from '../src/engine/combat/combat';
import { aiStep } from '../src/engine/combat/ai';
import { makeGame } from './helpers';
import { stageFor } from './sim';
import type { GameState } from '../src/engine/types';

const levelParty = (s: GameState, level: number) => { for (const c of s.party) while (c.level < level) { c.xp = XP_TABLE[c.level + 1]; applyLevelUp(c, autoLevelChoices(c)); } };
const PARTIES: [string[], string][] = [[['brakka', 'ilyra', 'vaelis'], 'fighter'], [['kael', 'seris', 'nima'], 'wizard'], [['orren', 'tessa', 'korr'], 'rogue']];
const ONLY = process.env.ENC?.split(',');
const LEVELS = (process.env.LEVELS ?? '1,2,3').split(',').map(Number);
const DIFFS = (process.env.DIFFS ?? 'storyteller,adventurer').split(',');
const SEEDS = Number(process.env.SEEDS ?? 12);

describe.runIf(process.env.BALANCE)('balance report', () => {
  it('prints win rates', () => {
    const rows: string[] = [];
    for (const enc of ENCOUNTERS) {
      if (ONLY && !ONLY.includes(enc.id)) continue;
      for (const diff of DIFFS) for (const lvl of LEVELS) {
        let wins = 0, n = 0, downs = 0, hpLeft = 0, rounds = 0;
        for (const [comp, cls] of PARTIES) for (let seed = 1; seed <= SEEDS; seed++) {
          setRandomSource(seeded(seed * 7919 + lvl * 13 + comp.length));
          const s = makeGame(comp, cls); s.difficulty = diff as any; levelParty(s, lvl);
          stageFor(s, enc.id);
          let cb: Combat;
          try { cb = new Combat(s, enc.id); } catch { continue; }
          let guard = 0;
          while (!cb.over && cb.round <= 40 && guard++ < 5000) {
            const c = cb.current();
            for (let i = 0; i < 14 && !cb.over && c.char.hp > 0; i++) { if (!aiStep(cb, c)) break; }
            if (!cb.over) cb.endTurn();
          }
          n++; rounds += cb.round;
          const party = cb.combatants.filter((x) => x.side === 'party' && !x.id.startsWith('sum'));
          if (cb.over === 'victory') wins++;
          downs += party.filter((x) => x.char.hp <= 0).length;
          hpLeft += party.reduce((a, x) => a + Math.max(0, x.char.hp), 0) / party.reduce((a, x) => a + x.char.maxHp, 0);
        }
        rows.push(`${enc.id.padEnd(24)} ${diff.padEnd(11)} L${lvl}  win ${String(Math.round(100 * wins / n)).padStart(3)}%  down/fight ${(downs / n).toFixed(1)}  hp left ${String(Math.round(100 * hpLeft / n)).padStart(3)}%  rounds ${(rounds / n).toFixed(1)}`);
      }
    }
    console.log('\n' + rows.join('\n'));
  }, 3_600_000);
});

/** SEQ=enc_mill,enc_well,enc_shop: fights in a row, damage carried over; REST=1 a short rest after each, HEAL=1 half health back (the rescues). */
describe.runIf(process.env.BALANCE && process.env.SEQ)('balance report: fights in a row', () => {
  it('prints how far a party gets', async () => {
    const { shortRest } = await import('../src/engine/rest');
    const seq = process.env.SEQ!.split(',');
    const rows: string[] = [];
    for (const diff of DIFFS) for (const lvl of LEVELS) {
      const reached = new Array(seq.length + 1).fill(0); let n = 0;
      for (const [comp, cls] of PARTIES) for (let seed = 1; seed <= SEEDS; seed++) {
        setRandomSource(seeded(seed * 104729 + lvl));
        const s = makeGame(comp, cls); s.difficulty = diff as any; levelParty(s, lvl);
        let k = 0;
        for (; k < seq.length; k++) {
          stageFor(s, seq[k]);
          const cb = new Combat(s, seq[k]);
          let guard = 0;
          while (!cb.over && cb.round <= 40 && guard++ < 5000) {
            const c = cb.current();
            for (let i = 0; i < 14 && !cb.over && c.char.hp > 0; i++) { if (!aiStep(cb, c)) break; }
            if (!cb.over) cb.endTurn();
          }
          if (cb.over !== 'victory') break;
          for (const c of s.party) { if (c.hp <= 0) c.hp = 1; c.conditions = []; c.deathSaves = { successes: 0, failures: 0 }; }
          if (process.env.REST) shortRest(s);
          if (process.env.HEAL) for (const c of s.party) c.hp = Math.min(c.maxHp, c.hp + Math.ceil(c.maxHp / 2));
        }
        reached[k]++; n++;
      }
      rows.push(`${diff.padEnd(11)} L${lvl}  ` + reached.map((r, i) => `${i === seq.length ? 'all won' : 'lost at ' + seq[i]}: ${Math.round(100 * r / n)}%`).join('  '));
    }
    console.log('\n' + rows.join('\n'));
  }, 3_600_000);
});
