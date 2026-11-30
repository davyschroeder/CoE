import { it, expect } from 'vitest';
import { Combat } from '../src/engine/combat/combat';
import { aiStep } from '../src/engine/combat/ai';
import { ENCOUNTERS } from '../src/data/encounters';
import { getMap, isPassable } from '../src/engine/exploration';
import { setRandomSource, seeded } from '../src/core/rng';
import { makeGame } from './helpers';

/**
 * Davy got stuck in a fight in Hollowmere: an echo had been placed behind a house (the spot search
 * crossed walls), so nobody could reach it and the fight never ended. Every fighter must start on
 * open ground connected to the party, inside the arena, from any square the party can stand on.
 */
it('every fighter can reach every foe inside the arena, wherever the fight starts', () => {
  setRandomSource(seeded(7));
  const report: string[] = [];
  for (const enc of ENCOUNTERS) {
    const m = getMap(enc.map);
    const H = m.grid.length, W = m.grid[0].length;
    let cx = enc.enemies[0].x, cy = enc.enemies[0].y, R = 8, step = 1;
    // Random encounters can start anywhere on the map: sample it.
    if (enc.relative) { cx = Math.floor(W / 2); cy = Math.floor(H / 2); R = 60; step = 3; }
    let tried = 0, bad = 0; const examples: string[] = [];
    for (let y = Math.max(0, cy - R); y < Math.min(H, cy + R + 1); y += step) for (let x = Math.max(0, cx - R); x < Math.min(W, cx + R + 1); x += step) {
      const s = makeGame();
      s.location.mapId = enc.map; s.location.x = x; s.location.y = y;
      if (!isPassable(s, m, x, y)) continue;
      let cb: Combat;
      try { cb = new Combat(s, enc.id); } catch (e: any) { examples.push(`(${x},${y}) throws ${e.message}`); bad++; continue; }
      tried++;
      // Flood fill over walkable arena tiles, ignoring creatures.
      const flood = (sx: number, sy: number) => {
        const seen = new Set([`${sx},${sy}`]); const q = [[sx, sy]];
        while (q.length) { const [px, py] = q.shift()!; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
          const nx = px + dx, ny = py + dy, k = `${nx},${ny}`; if (seen.has(k) || !cb.walkable(nx, ny)) continue;
          if (dx && dy && (!cb.walkable(px + dx, py) || !cb.walkable(px, py + dy))) continue; seen.add(k); q.push([nx, ny]); } }
        return seen;
      };
      const issues: string[] = [];
      for (const c of cb.combatants) {
        if (!cb.walkable(c.x, c.y)) issues.push(`${c.char.name}@${c.x},${c.y} on blocked tile '${cb.tileChar(c.x, c.y)}'`);
      }
      const partyArea = flood(cb.combatants.find((c) => c.side === 'party')!.x, cb.combatants.find((c) => c.side === 'party')!.y);
      for (const c of cb.combatants) {
        const adj = [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].some(([dx, dy]) => partyArea.has(`${c.x + dx},${c.y + dy}`));
        if (!adj) issues.push(`${c.side} ${c.char.name}@${c.x},${c.y} cut off`);
      }
      if (issues.length) { bad++; if (examples.length < 3) examples.push(`lead(${x},${y}) bounds ${JSON.stringify(cb.bounds)}: ${issues.join('; ')}`); }
    }
    if (bad) report.push(`${enc.id} [${enc.map}] ${bad}/${tried} starts broken\n    ${examples.join('\n    ')}`);
  }
  setRandomSource(null);
  expect(report.join('\n')).toBe('');
}, 300000);

/**
 * Computer-controlled fighters walked toward the nearest foe as the crow flies and stopped in front of a
 * row of trees forever (a Gloam Stalker fight in the woods reached round 139). They follow walking routes now.
 */
it('companions and enemies walk around trees and houses to reach each other', () => {
  for (let seed = 1; seed <= 10; seed++) {
    setRandomSource(seeded(seed));
    const s = makeGame();
    s.location.mapId = 'woods'; s.location.x = 35; s.location.y = 9;
    for (const c of s.party) { c.maxHp = 150; c.hp = 150; }
    const cb = new Combat(s, 'a1_enc_gloam');
    let guard = 0;
    while (!cb.over && cb.round <= 40 && guard++ < 6000) {
      const c = cb.current();
      for (let i = 0; i < 14 && !cb.over && c.char.hp > 0; i++) if (!aiStep(cb, c)) break;
      if (!cb.over) cb.endTurn();
    }
    expect(cb.over, `seed ${seed}`).toBeTruthy();
  }
  setRandomSource(null);
});
