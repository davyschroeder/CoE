/**
 * Difficulty follows progression: each fight is winnable at the level a party normally has when it gets
 * there (Adventurer, AI on both sides). Davy found the first fights too hard: the fog-night rescues were
 * fought at level 1, back to back, and the Bellwarden and the Seeker at level 2. Measure with
 * `BALANCE=1 npx vitest run tests/balance.report.test.ts` before changing XP, enemies or encounters.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { setRandomSource, seeded } from '../src/core/rng';
import { applyLevelUp, autoLevelChoices } from '../src/engine/character';
import { XP_TABLE, levelForXp } from '../src/rules/abilities';
import { Combat } from '../src/engine/combat/combat';
import { aiStep } from '../src/engine/combat/ai';
import { applyEffects } from '../src/engine/effects';
import { QUEST_BY_ID } from '../src/data/quests';
import { makeGame } from './helpers';
import { stageFor } from './sim';
import type { GameState } from '../src/engine/types';

afterEach(() => setRandomSource(null));

const levelParty = (s: GameState, level: number) => { for (const c of s.party) while (c.level < level) { c.xp = XP_TABLE[c.level + 1]; applyLevelUp(c, autoLevelChoices(c)); } };
const PARTIES: [string[], string][] = [[['brakka', 'ilyra', 'vaelis'], 'fighter'], [['kael', 'seris', 'nima'], 'wizard'], [['orren', 'tessa', 'korr'], 'rogue']];

function fight(s: GameState, id: string): boolean {
  stageFor(s, id);
  const cb = new Combat(s, id);
  let guard = 0;
  while (!cb.over && cb.round <= 40 && guard++ < 5000) {
    const c = cb.current();
    for (let i = 0; i < 14 && !cb.over && c.char.hp > 0; i++) { if (!aiStep(cb, c)) break; }
    if (!cb.over) cb.endTurn();
  }
  for (const c of s.party) { if (c.hp <= 0) c.hp = 1; c.conditions = []; c.deathSaves = { successes: 0, failures: 0 }; }
  return cb.over === 'victory';
}

/** Wins out of 6 (three parties, two seeds) for a run of fights at a level, with `between` after each win. */
function wins(level: number, ids: string[], between: string[] = []): number {
  let won = 0;
  for (const [comp, cls] of PARTIES) for (let seed = 1; seed <= 2; seed++) {
    setRandomSource(seeded(seed * 7919 + level * 13 + comp.length));
    const s = makeGame(comp, cls); levelParty(s, level);
    if (ids.every((id) => { const ok = fight(s, id); if (ok && between.length) applyEffects(s, between); return ok; })) won++;
  }
  return won;
}

describe('difficulty follows progression (Adventurer)', () => {
  it('the bell at midnight brings even a party that skipped the festival to level 2', () => {
    expect(levelForXp(QUEST_BY_ID.mq_bell.stages.midnight.xp ?? 0)).toBeGreaterThanOrEqual(2);
  });

  it('the three fog-night rescues, back to back at level 2, with the breather after each', () => {
    expect(wins(2, ['enc_mill', 'enc_well', 'enc_shop'], ['heal half'])).toBeGreaterThanOrEqual(5);
  }, 120_000);

  it.each([
    [2, 'enc_nave'], [2, 'enc_ossuary'], [2, 'enc_crawlers'], [2, 'enc_sentinel'],
    [3, 'enc_bellwarden'], [3, 'enc_ysolt'],
    [4, 'a1_enc_wolves'], [4, 'a1w_enc_tree'], [4, 'a1w_enc_hollow'], [4, 'a1w_enc_thornwake'],
    [6, 'a1_enc_ossaryx'],
  ])('level %i: %s is usually won', (level, id) => {
    expect(wins(level, [id])).toBeGreaterThanOrEqual(4);
  }, 120_000);

  it('losing to the Seeker does not end the game', async () => {
    const { ENCOUNTER_BY_ID } = await import('../src/data/encounters');
    const enc = ENCOUNTER_BY_ID.enc_ysolt;
    expect(enc.nonlethal).toBe(true);
    expect(enc.onDefeat?.some((e) => e.startsWith('set ysolt_outcome'))).toBe(true);
    expect(enc.onDefeat).toContain('dialogue prologue_end');
  });
});
