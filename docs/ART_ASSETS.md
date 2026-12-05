# Art assets

The image sheets under `public/art/` combine artwork supplied earlier in this project with newly generated artwork for the Isometric Edition. The new child and companion portraits, scenery cutouts, civilian miniatures and material atlas were generated for this iteration with OpenAI image generation.

The earlier hero, NPC and miniature sheets were recovered unchanged from the supplied project files. The menu art, the map of Elyndra, the paper grain and the dedicated portraits of Kael, Seris, Nima, Ilyra, Varek and Korr live in `src/assets/visuals/` and are bundled by Vite.

Art direction: richly painted dark fantasy; warm bronze and ivory light against slate, moss and aether violet. Miniatures use a consistent overhead three-quarter view. Scenery is cut out against transparent alpha; material sheets use top-down surfaces projected by the renderer.

The civilian sheet was corrected to depict innkeeper Tobin as a man and mayor Edda as a woman. Minor NPCs share archetypal art. Atlas source pixels are preserved; the game uses source rectangles and clipping to display cells.

The atlas indices and their named assignments live in `src/ui/portraits.ts`, `src/ui/render/isometric.ts` and `src/ui/render/materials.ts`.

All art was made with ChatGPT / OpenAI image generation for the project owner.

## Current production formats, December 2026.

The production atlases now use local lossless WebP. The R4 conversion preserved all original artwork; its original comparison is documented in `ART_OPTIMIZATION.md`. The R7 visual update replaces only the floor source with `public/art/terrain-materials-v2.webp`: newly painted meadow, leaf litter, weathered paving, timber, crypt stone, slate and water. It retains the sixteen-cell `MATERIALS` ordering and 1254 × 1254 dimensions. The old floor atlas is removed from the shipped build; `materials.webp` continues to provide wall/roof art and the loading fallback. This new artwork is deliberately different from the earlier floor pixels. See `LANDSCAPE_UPDATE.md` and `LANDSCAPE_ART_PROMPT.txt` for provenance, verification and payload. The historical entries below name the original PNG sources.

## Environment and floor upgrade, November 2026.

Two additional 1254 × 1254 PNG atlases were generated for this update. Both use a 4 × 4 layout and remain local assets:

- `public/art/terrain-materials.png` contains the new painted floor surfaces, in the same 16-cell order as `MATERIALS` in `src/ui/render/materials.ts`. Floors sample continuous portions of each surface across neighboring world tiles. The original `materials.png` remains the wall/roof source and the fallback while the new floor atlas loads or if loading fails.
- `public/art/environment.png` contains transparent scenery cutouts: grass and flowers, ferns, mossy stones, fallen wood, reeds, lily pads, fallen leaves, paving fragments, heather, mushrooms, a broken column, roots, crystals, fractured stone, candles and a broken rosette. `src/ui/render/environment.ts` selects cells for low ground dressing and existing thicket/rubble scenery; not every available cutout is placed in the current maps.

The floor sampler preserves fractional cell boundaries and a one-pixel inset to prevent sampling adjacent materials. The environment renderer trims transparent cell margins at runtime; source images are preserved. Surface variation, shoreline details, shadows and small atmosphere effects use deterministic world coordinates, with the explored-floor mask preserving fog. Tactical overlays and miniature rendering remain separate layers.

The exact generation prompts are recorded in `docs/ENVIRONMENT_ART_PROMPTS.txt`. See `docs/ENVIRONMENT_UPDATE.md` for the file manifest, installation requirements and verification status.

## Eight-direction miniature upgrade, November 2026.

Ten new transparent PNG sheets under `public/art/directional/` provide 40 full-body archetypes, each with eight separately depicted views. Every sheet is 1774 × 887 pixels, arranged as four rows and eight equal columns. The column order is south, southwest, west, northwest, north, northeast, east and southeast. These views replace the old single-view board miniatures and their painted circular display bases; the original assets remain available for existing portrait use.

`src/ui/render/miniatureAppearance.ts` assigns bodies by explicit companion, enemy-template, NPC-placement and saved portrait-art IDs. `src/ui/render/directionalMiniatures.ts` loads the local sheets, anchors their figures at the feet and selects the view from the displayed heading. The board uses small contact shadows and corner selection marks instead of circular token bases. HUD, character-sheet and dialogue portraits are unchanged.

The sheets contain directional views, not separately drawn walk, attack or death frames. Walking uses code-based leg/hem articulation together with the existing travel-driven body pose. Attacks and casting add local articulation and effects sampled from the existing combat animation clock; dodge, hit and fall retain their existing presentation poses. This distinction matters when extending the artwork: adding a view does not add a new authored animation sequence.

All ten companions have separate bodies. Important children, the Bellwarden, the crawler, the crystal wyrm and the sentinel also receive dedicated rows. Minor NPCs and several related enemies share archetypes; the 16 player portrait choices select cosmetic body counterparts rather than 16 unique full-body designs. See `docs/DIRECTIONAL_MINIATURES.md` for the complete sheet contract, identity rules, coverage limits and verification status. The exact ten generation prompts and reference paths are recorded in `docs/DIRECTIONAL_ART_PROMPTS.txt`.
