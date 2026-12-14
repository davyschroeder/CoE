import { describe, expect, it } from 'vitest';
import { COMPANIONS } from '../src/data/companions';
import { NPCS } from '../src/data/npcs';
import { ACT1 } from '../src/data/act1/index';
import { PLAYER_PORTRAITS, companionPortrait, npcPortrait, portraitCardSvg } from '../src/ui/portraits';
import { DIRECTIONAL_SHEETS } from '../src/ui/render/miniatureAppearance';
import { PAINTED_ANIMATION_BODIES } from '../src/ui/render/paintedAnimation';
import { DIALOGUE_SCENERY_ATLASES } from '../src/ui/dialogueScenery';

const packaged = new Set(Object.keys(import.meta.glob('../public/art/**/*.{webp,png}'))
  .map(path => path.replace('../public/art/', '')));
const atlases = [
  'civilians.webp', 'environment.webp', 'hero-portraits.webp', 'materials.webp', 'miniatures.webp',
  'npc-portraits-a.webp', 'npc-portraits-b.webp', 'props.webp', 'story-portraits.webp', 'terrain-materials-v2.webp',
  ...DIRECTIONAL_SHEETS.map(name => `directional/${name}.webp`),
  ...PAINTED_ANIMATION_BODIES.map(body => `animation/${body}.webp`),
  ...Object.values(DIALOGUE_SCENERY_ATLASES).map(atlas => atlas.file),
];
const loaders = import.meta.glob('../src/ui/render/{materials,environment,isometric,directionalMiniatures}.ts',
  { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

// tools/optimize-art.py performs the full decoded RGBA/dimension comparison
// against the original Git revision. These checks cover runtime package wiring.
describe('packaged artwork paths', () => {
  it('ships every expected atlas once, including directional, painted-motion and dialogue pages', () => {
    expect([...packaged].sort()).toEqual([...atlases].sort());
  });

  it('resolves every public player, companion and NPC portrait to a packaged WebP', () => {
    const portraits = [
      ...PLAYER_PORTRAITS.map(p => portraitCardSvg(p.id)),
      ...COMPANIONS.map(c => companionPortrait(c.id)),
      ...[...NPCS, ...ACT1.npcs].map(n => npcPortrait(n.id)),
    ];
    const prefix = `${import.meta.env.BASE_URL}art/`;
    for (const svg of portraits) {
      const href = /<image href="([^"]+)"/.exec(svg)?.[1];
      expect(href).toBeDefined();
      if (href?.startsWith(prefix)) {
        const file = href.slice(prefix.length);
        expect(file).toMatch(/\.webp$/);
        expect(packaged.has(file), file).toBe(true);
      }
    }
  });

  it('does not request a removed PNG through a dynamic material or scenery loader', () => {
    expect(Object.keys(loaders)).toHaveLength(4);
    for (const [file, source] of Object.entries(loaders)) expect(/art\/[^`'"\n]*\.png/.test(source), file).toBe(false);
  });
});
