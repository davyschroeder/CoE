import { afterEach, describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/maps/prologue';
import { random, seeded, setRandomSource } from '../src/core/rng';
import { DIALOGUE_SCENERY_ATLASES, dialogueScenerySvg, dialogueSpeakerSvg, resolveDialogueScenery } from '../src/ui/dialogueScenery';

const packaged = new Set(Object.keys(import.meta.glob('../public/art/dialogue/*.webp'))
  .map(path => path.replace('../public/art/', '')));

afterEach(() => setRandomSource(null));

describe('dialogue location paintings', () => {
  it('gives every current playable map its own named painted scene', () => {
    const used = new Set<string>();
    for (const map of MAPS) {
      const scene = resolveDialogueScenery(map.id);
      expect(scene, map.id).not.toBeNull();
      expect(scene?.name, map.id).toBe(map.name);
      expect(scene?.id).toBe(map.id);
      used.add(`${scene?.atlas.file}:${scene?.source.x},${scene?.source.y}`);
    }
    expect(used.size).toBe(MAPS.length);
  });

  it('does not infer a future place or an image URL from unknown IDs', () => {
    for (const id of ['world', '', 'future_map', 'Hollowmere', 'hollowmere_night', 'constructor', '__proto__', 'toString', '../../secret', '<svg onload=bad()>']) {
      expect(resolveDialogueScenery(id), id).toBeNull();
      expect(dialogueScenerySvg(id), id).toBeNull();
    }
  });

  it('ships only the two exact local location atlases and resolves every scene to them', () => {
    const files = Object.values(DIALOGUE_SCENERY_ATLASES).map(atlas => atlas.file);
    expect([...packaged].sort()).toEqual(files.sort());
    for (const map of MAPS) {
      const scene = resolveDialogueScenery(map.id)!;
      expect(packaged.has(scene.atlas.file)).toBe(true);
      expect(dialogueScenerySvg(map.id)).toContain(`href="${import.meta.env.BASE_URL}art/${scene.atlas.file}"`);
    }
  });

  it('clips each view strictly within its own atlas cell, including fractional-height rows', () => {
    for (const map of MAPS) {
      const { source: frame, atlas } = resolveDialogueScenery(map.id)!;
      const cellWidth = atlas.width / atlas.columns, cellHeight = atlas.height / atlas.rows;
      const col = Math.floor(frame.x / cellWidth), row = Math.floor(frame.y / cellHeight);
      expect(frame.x).toBeGreaterThan(col * cellWidth);
      expect(frame.y).toBeGreaterThan(row * cellHeight);
      expect(frame.x + frame.width).toBeLessThan((col + 1) * cellWidth);
      expect(frame.y + frame.height).toBeLessThan((row + 1) * cellHeight);
      expect(frame.width).toBeGreaterThan(0);
      expect(frame.height).toBeGreaterThan(0);
      expect(row).toBeLessThan(atlas.rows);
      expect(col).toBeLessThan(atlas.columns);
      const svg = dialogueScenerySvg(map.id)!;
      expect(svg).toContain(`viewBox="${frame.x} ${frame.y} ${frame.width} ${frame.height}"`);
      expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
      expect(svg).toContain('aria-hidden="true"');
    }
  });

  it('does not mutate content, consume dice or accumulate per-speaker images', () => {
    const before = JSON.stringify(MAPS);
    const next = seeded(937);
    setRandomSource(seeded(937));
    for (let i = 0; i < 50; i++) for (const map of MAPS) dialogueScenerySvg(map.id);
    expect(random()).toBe(next());
    expect(JSON.stringify(MAPS)).toBe(before);
    expect(Object.values(DIALOGUE_SCENERY_ATLASES)).toHaveLength(2);
    expect(Object.isFrozen(DIALOGUE_SCENERY_ATLASES)).toBe(true);
  });

  it('shows all twelve named new NPC bodies and preserves the Caddoc alias and Severin projection', () => {
    const expected = {
      a1a_cole: 'npc-cole', a1a_greaves: 'npc-greaves', a1a_brisk: 'npc-brisk', a1a_harrow: 'npc-harrow',
      a1w_aunra: 'npc-aunra', a1w_caddoc: 'npc-caddoc', a1w_dunla: 'npc-dunla', a1w_agna: 'npc-agna',
      a1v_severin: 'npc-severin', a1v_vex: 'npc-vex', a1v_refugee: 'npc-annet', a1v_rider: 'npc-ressa',
    };
    const bodies = new Set<string>();
    for (const [speaker, body] of Object.entries(expected)) {
      const svg = dialogueSpeakerSvg(speaker)!;
      expect(svg, speaker).toContain(`data-dialogue-speaker-body="${body}"`);
      expect(svg).toContain(`${import.meta.env.BASE_URL}art/directional/npcs-`);
      expect(svg).toContain('width="8" height="4"');
      bodies.add(body);
    }
    expect(bodies.size).toBe(12);
    expect(dialogueSpeakerSvg('a1w_breaking')).toBe(dialogueSpeakerSvg('a1w_caddoc'));
    expect(dialogueSpeakerSvg('a1v_severin')).toContain('opacity="0.65"');
  });

  it('never draws generic figures for narration, the player, companions or unknown speakers', () => {
    for (const speaker of ['narrator', 'player', 'maren', 'comp:kael', 'Cole', '', '__proto__', 'future_npc']) {
      expect(dialogueSpeakerSvg(speaker), speaker).toBeNull();
    }
  });
});
