/** Painted dialogue surroundings. Only explicit map IDs choose art; no state or RNG is read here. */
import { h } from './dom';
import { resolveMiniatureAppearance, type MiniatureArtId } from './render/miniatureAppearance';

export const DIALOGUE_SCENERY_ATLASES = Object.freeze({
  a: Object.freeze({ file: 'dialogue/locations-a.webp', width: 1536, height: 1024, columns: 2, rows: 3 }),
  b: Object.freeze({ file: 'dialogue/locations-b.webp', width: 1024, height: 1536, columns: 1, rows: 3 }),
});

interface SceneDefinition {
  readonly name: string;
  readonly atlas: keyof typeof DIALOGUE_SCENERY_ATLASES;
  readonly cell: number;
  readonly accent: string;
}

/** Fixed cell ordering also documents the two original, uncropped atlas paintings. */
const SCENES = Object.freeze({
  hollowmere: Object.freeze({ name: 'Hollowmere', atlas: 'a', cell: 0, accent: '#d3a168' }),
  inn: Object.freeze({ name: 'The Lantern & Lamb', atlas: 'a', cell: 1, accent: '#dfb275' }),
  cathedral: Object.freeze({ name: 'Cathedral of Saint Orlen', atlas: 'a', cell: 2, accent: '#b8a5da' }),
  undercroft: Object.freeze({ name: 'The Undercroft of Saint Orlen', atlas: 'a', cell: 3, accent: '#8bbdb9' }),
  woods: Object.freeze({ name: 'The Whispering Woods', atlas: 'a', cell: 4, accent: '#a5b88a' }),
  ashenford: Object.freeze({ name: 'Ashenford', atlas: 'a', cell: 5, accent: '#c4aa8f' }),
  vault: Object.freeze({ name: 'The Anchor Vault', atlas: 'b', cell: 0, accent: '#a0bde7' }),
  valdros: Object.freeze({ name: 'The Ruins of Valdros', atlas: 'b', cell: 1, accent: '#bbc8ba' }),
  valdros_dome: Object.freeze({ name: 'The Senate Dome of Valdros', atlas: 'b', cell: 2, accent: '#b8b2df' }),
} satisfies Record<string, SceneDefinition>);

export type DialogueSceneryId = keyof typeof SCENES;

/** These twelve named people have their own painted bodies. Generic/narrator faces stay absent. */
const SPEAKER_BODIES = new Set<MiniatureArtId>([
  'npc-cole', 'npc-greaves', 'npc-brisk', 'npc-harrow',
  'npc-aunra', 'npc-caddoc', 'npc-dunla', 'npc-agna',
  'npc-severin', 'npc-vex', 'npc-annet', 'npc-ressa',
]);

export interface DialogueScenery {
  readonly id: DialogueSceneryId;
  readonly name: string;
  readonly accent: string;
  readonly atlas: typeof DIALOGUE_SCENERY_ATLASES[keyof typeof DIALOGUE_SCENERY_ATLASES];
  readonly source: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

/** Unknown maps, travel and prototype keys never select an unrelated location painting. */
export function resolveDialogueScenery(mapId: string): DialogueScenery | null {
  if (!Object.hasOwn(SCENES, mapId)) return null;
  const id = mapId as DialogueSceneryId;
  const scene = SCENES[id];
  const atlas = DIALOGUE_SCENERY_ATLASES[scene.atlas];
  const width = atlas.width / atlas.columns, height = atlas.height / atlas.rows;
  // Fractional cell coordinates preserve the complete 1024px-high source. A small runtime inset
  // keeps painted panel seams outside the view; the bundled image pixels are never cropped.
  const inset = 3;
  return {
    id, name: scene.name, accent: scene.accent, atlas,
    source: {
      x: (scene.cell % atlas.columns) * width + inset,
      y: Math.floor(scene.cell / atlas.columns) * height + inset,
      width: width - 2 * inset, height: height - 2 * inset,
    },
  };
}

/** SVG crops at display time and keeps the panorama's proportions at every panel width. */
export function dialogueScenerySvg(mapId: string): string | null {
  const scene = resolveDialogueScenery(mapId);
  if (!scene) return null;
  const { x, y, width, height } = scene.source;
  const atlas = scene.atlas;
  const href = `${import.meta.env.BASE_URL}art/${atlas.file}`;
  return `<svg class="d-scenery-art" viewBox="${x} ${y} ${width} ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><image href="${href}" width="${atlas.width}" height="${atlas.height}"/></svg>`;
}

/** Front view of the same named body shown on the board; existing HUD portraits are untouched. */
export function dialogueSpeakerSvg(speaker: string): string | null {
  const body = resolveMiniatureAppearance(undefined, '', speaker);
  if (!SPEAKER_BODIES.has(body.id)) return null;
  const href = `${import.meta.env.BASE_URL}art/directional/${body.sheet}.webp`;
  // Normalized cells work with the original 1774×887, 8-column/4-row transparent sheets.
  return `<svg class="d-scenery-figure" data-dialogue-speaker-body="${body.id}" viewBox="0 0 1 1" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false"><svg width="1" height="1" viewBox="0 ${body.row} 1 1" overflow="hidden"><image href="${href}" width="8" height="4" opacity="${body.alpha ?? 1}"/></svg></svg>`;
}

/** Swap only the decorative actor as dialogue speakers change, never the active dialogue session. */
export function updateDialogueScenerySpeaker(root: HTMLElement, speaker: string): void {
  if (root.dataset.speaker === speaker) return;
  root.dataset.speaker = speaker;
  root.querySelector('.d-scenery-actor')?.remove();
  const svg = dialogueSpeakerSvg(speaker);
  root.classList.toggle('has-speaker', svg !== null);
  if (!svg) return;
  const actor = h('div', { class: 'd-scenery-actor', html: svg, 'aria-hidden': 'true' });
  actor.querySelector('image')?.addEventListener('error', () => {
    if (!root.contains(actor)) return; // A late error for a previous speaker must not hide the next.
    actor.remove(); root.classList.remove('has-speaker');
  }, { once: true });
  root.appendChild(actor);
}

/**
 * Created only when a dialogue opens, then reused for its successive lines/rolls/votes. The
 * browser loads one shared location atlas on demand: two location URLs plus three shared named
 * NPC sheets, with no JS image cache or animation loop. A failed image leaves the quiet gradient
 * and location label. Unknown/travel maps use that same gradient rather than a guessed place.
 */
export function createDialogueScenery(mapId: string): HTMLElement {
  const scene = resolveDialogueScenery(mapId);
  const root = h('div', {
    class: `d-scenery${scene ? '' : ' d-scenery-fallback'}`,
    'data-dialogue-scenery': scene?.id ?? 'unknown',
    html: dialogueScenerySvg(mapId),
  }, h('div', { class: 'd-scenery-caption' },
    h('span', { class: 'd-scenery-mark', 'aria-hidden': 'true' }, '◇'),
    h('span', { class: 'd-scenery-name' }, scene?.name ?? 'Elyndra')));
  root.style.setProperty('--scenery-accent', scene?.accent ?? '#a4b0ba');
  root.querySelector('image')?.addEventListener('error', () => root.classList.add('is-unavailable'), { once: true });
  return root;
}
