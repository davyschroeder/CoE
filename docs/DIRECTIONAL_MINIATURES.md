# Eight-direction character miniatures.

## Scope and source.

This presentation update follows the environment/floor work on local branch `chatgpt/environment-floor-upgrade`, in repository `davyschroeder/CoE`. The original source base remains `60113d766293eb83f43ebb70e303d7bc38140e5e`. The earlier environment stage was recorded in local commit `c26706b`; its completed tests and browser observations are historical evidence for that stage, not final verification of this later directional work.

The board now selects eight views of full-body cutout artwork for players, companions, NPCs and enemies. The old painted circular miniature bases and the renderer's circular team rings are no longer used by the active board-art path. Small soft contact shadows sit at the feet; the selected character uses short corner marks. Combat targeting, floor highlights, spell effects and HUD portrait frames retain their separate purposes.

At the initial local delivery, the GitHub write integration returned HTTP 403 and no remote upload or CI result was available. That is historical delivery status. Consult the latest `HANDOFF.md` entry for subsequent authenticated-browser upload attempts, remote commit/PR identifiers and CI status; this report does not assert their outcome.

## Artwork contract.

Every file lives under `public/art/directional/` and is loaded through the Vite base path, so hosted subfolders and local previews use the same relative assets. All ten current files are RGBA PNGs, 1774 × 887 pixels. Each contains four rows and eight equal columns: a cell is 221.75 × 221.75 source pixels. The sampler preserves fractional boundaries and uses a half-pixel inset on every side.

The columns are fixed across every row:

| Column, zero-based | Facing | Screen-space angle |
|---|---|---|
| 0 | South | π/2 |
| 1 | Southwest | 3π/4 |
| 2 | West | π |
| 3 | Northwest | 5π/4, equivalent to −3π/4 |
| 4 | North | 3π/2, equivalent to −π/2 |
| 5 | Northeast | 7π/4, equivalent to −π/4 |
| 6 | East | 0 |
| 7 | Southeast | π/4 |

Angles use screen coordinates: positive x points right and positive y points down. The view is selected from the nearest compass direction. Views come from their own source cells; the renderer does not synthesize back views by mirroring a front image.

### All 40 archetypes.

The table uses row numbers 0–3, matching the registry and source sampling. A row contains all eight directions of the named body.

| Page | File | Row 0 | Row 1 | Row 2 | Row 3 |
|---|---|---|---|---|---|
| 0 | `heroes-a.png` | `knight` | `arcanist` | `wayfarer` | `veilborn` |
| 1 | `heroes-b.png` | `stoneguard` | `ashkin` | `warden` | `lightbearer` |
| 2 | `companions-a.png` | `brakka` | `vaelis` | `orren` | `tessa` |
| 3 | `companions-b.png` | `kael` | `seris` | `nima` | `ilyra` |
| 4 | `companions-c.png` | `varek` | `korr` | `bellwarden` | `crawler` |
| 5 | `monsters-a.png` | `wolf` | `wraith` | `skeleton` | `cultist` |
| 6 | `monsters-b.png` | `ogre` | `crystalwyrm` | `sentinel` | `brigand` |
| 7 | `civilians-a.png` | `innkeeper` | `smith` | `witch` | `mayor` |
| 8 | `civilians-b.png` | `scholar` | `guard` | `merchant` | `bard` |
| 9 | `civilians-c.png` | `pell` | `mira` | `lira` | `jory` |

The registry also stores each body's visual height and locomotion family: biped, robe, quadruped, crawler or hover. Short companions and child figures retain smaller silhouettes. Player dwarf, halfling and gnome ancestry applies a presentation-only height cap. These values never change combat size, reach, collision, movement cost or character statistics.

The loader caches the fixed ten-page manifest. When a page is ready, it reads alpha once to locate each figure's foot baseline and lower silhouette mass. All eight views in a row share a median body-height scale, preventing per-direction automatic resizing. While an asset loads, or if it cannot load, a facing-aware procedural body is used. That fallback has no portrait disk, letter or circular display base. The original single-view miniature/civilian atlases are not its fallback.

## Stable identity and cosmetic choices.

The authoritative mappings are in `src/ui/render/miniatureAppearance.ts`. Artwork is selected from explicit IDs, not a display name, role description, initials, glyph or a substring of a companion quest ID. The resolver reads identity fields and returns immutable presentation metadata; it does not modify characters or saves.

Resolution gives named companions their own bodies first. Enemies use their authored `templateId`, with explicit identity and creature-family fallbacks for unknown content. NPCs use their complete speaker/placement ID. Player characters use their saved `portrait.art` choice, then deterministic ancestry/class defaults for an older save without such a choice. Unknown NPC IDs receive a neutral scholar archetype rather than borrowing a companion based on similar text.

The explicit maps cover all 10 companion definitions, all 27 current enemy templates, all 59 NPC definitions and the 72 authored NPC placements in the current maps. These counts overlap: a placed NPC can have a definition, and several placements can represent the same person. The coverage tests iterate the actual current data collections rather than assuming that every future actor already has art.

### Player portrait relationship.

The 16 existing selectable portraits retain their HUD faces and their saved IDs. Their full-body counterparts are:

| Saved portrait ID | Board archetype |
|---|---|
| `hero-knight` | `knight` |
| `hero-arcanist` | `arcanist` |
| `hero-wayfarer` | `wayfarer` |
| `hero-veilborn` | `veilborn` |
| `hero-stoneguard` | `stoneguard` |
| `hero-ashkin` | `ashkin` |
| `hero-warden` | `warden` |
| `hero-lightbearer` | `lightbearer` |
| `npc-scholar` | `arcanist` |
| `npc-captain` | `guard` |
| `npc-stranger` | `scholar` |
| `npc-elder` | `scholar` |
| `npc-alchemist` | `merchant` |
| `npc-outrider` | `wayfarer` |
| `npc-matron` | `mayor` |
| `npc-noble` | `bard` |

Choosing a portrait remains cosmetic. It does not choose or change class, ancestry, gender, equipment or combat rules. A player called Wolf or Bellwarden keeps the selected hero body. The additional portrait choices use related archetypes; they are not eight additional bespoke full-body likenesses.

### Corrected identity collisions.

The former board selector could match a companion's name inside a quest-placement ID before identifying the actual person on that tile. Exact aliases now distinguish, for example:

- `cq_kael_mira` uses Mira, rather than Kael.
- `cq_seris_children` uses the child archetype; `cq_seris_weaver` uses the merchant archetype, rather than Seris.
- `cq_ilyra_abel` and `cq_ilyra_coll` use the smith body, rather than Ilyra; the Coll echo variant is translucent.
- `a1w_breaking` keeps Caddoc's scholar archetype, and the Sefa/Rue placements keep the wayfarer body.
- NPC and enemy forms of Ysolt, Sollace, Rusk, Oakes, Caddoc and Ossaryx use corresponding bodies consistently.

Echo aliases retain the underlying person where appropriate. Ysolde, Maddie, Lenn, Coll and Thal echo placements use a translucent hover variant of their assigned body. Thal shares Korr's ashkin archetype; this does not make him the companion character in game state.

### Deliberate sharing and limits.

The ten companions have ten distinct board bodies and preserve their unique existing HUD portraits. Pell, Mira, Lira and Jory each have a dedicated row. Bellwarden, crawler, sentinel and crystal wyrm use separate monster designs.

Minor townsfolk, guards, merchants and related enemies share the 40 archetypes. The Gloam Stalker currently shares the wolf design rather than receiving a separate panther body. Restless Pilgrim, Ossuary Guard and Ossuary Archer share the skeleton body; this does not add a unique zombie or bow-specific silhouette. Sellswords and several human foes share the brigand or guard design. Caddoc uses the scholar archetype. The ogre row is available without adding a new enemy or encounter. Weapon appearance is baked into an archetype; equipped inventory items do not regenerate the painted body.

## What moves and how.

The assets contain eight directional views of each figure. They do **not** contain individually painted walk, attack, cast, dodge, hit or death frame sequences. Those motions are produced by code using the current view:

- Walking articulates the lower body or hem through a continuous mesh whose triangles share their edge vertices. Movement blends into the hips and away from weapons/cape edges, keeping feet, robes and staffs connected. The amount follows actual displayed travel distance, alongside the existing whole-body walking pose. Robes, quadrupeds and crawlers use different movement factors. Hovering and translucent echo bodies stay on one uninterrupted image layer and use the existing whole-body pose.
- Attack and cast articulation samples the active combat clip and its normalized progress. The existing action pose supplies the lunge, lift, recoil, dodge or falling motion; local torso/hem movement and brief action accents add detail to the same clock.
- Persistent facing changes along real displayed walking segments. Attackers and casters turn toward their displayed target when their queued step starts. Victims keep their heading during hit, dodge and fall rather than turning to face the recoil vector.
- Instant combat drains the existing presentation queue and retains the final facing and fallen state without local gait/action animation. Reduced motion suppresses local articulation while retaining the existing shortened, subdued combat poses and the unchanged walking pace.
- Nearby NPCs turn toward an arriving party or an explicit interaction/hover and retain that direction in presentation state scoped to the map. This does not add autonomous NPC walking, AI decisions or new gameplay paths.

The final fall still belongs to the existing awaited combat queue. Sampling an active clip does not advance time, fire effects, reorder events or prolong a turn. Player controls, CPU action sequencing, final-result handling, unmount cancellation, fallen-body targeting and revival continue to use the established presentation lifecycle.

## Preservation and implementation files.

This update does not edit engine/rules/story/map data, save format, narration, autosave, dependencies, the walking constant or the existing animation-pose helpers. No gameplay RNG calls are added. HUD portraits and their selection UI remain in `src/ui/portraits.ts` and are unchanged by this directional stage.

| File | Change | Purpose |
|---|---|---|
| `src/ui/render/miniatureAppearance.ts` | Added | Immutable 40-body registry and explicit companion/enemy/NPC/player mappings. |
| `src/ui/render/directionalMiniatures.ts` | Added | Local eight-view sheet loader, stable foot anchoring, fallback silhouettes and connected-mesh articulation. |
| `src/ui/render/isometric.ts` | Modified | Draws the directional figures and corner selection marks, replacing the active circular-based board path. |
| `src/ui/render/combatAnimation.ts` | Modified | Exposes a read-only active clip sample from the existing presentation clock. |
| `src/ui/screens/combat.ts` | Modified | Keeps displayed heading, resolves action aim, supplies gait/clip state and aligns picking, HP bars and status markers with visible body height. |
| `src/ui/screens/explore.ts` | Modified | Keeps party/NPC heading and actual travel state; aligns NPC hit regions, labels and companion speech bubbles with visible body height. |
| `public/art/directional/*.png` | Added | Exactly the ten sheets listed in the artwork contract. |
| `tests/miniatureAppearance.test.ts` | Added | Covers authored identity mappings, cosmetic choices, name independence, unknown IDs, body variants and state/RNG purity. |
| `tests/boardFacing.test.ts` | Added | Covers projected travel, heading persistence, CPU pace, instant paths, queued action aim, reactions and NPC attention. |
| `tests/combatAnimationSample.test.ts` | Added | Covers delayed/expired clips, reaction priority, read-only samples, instant completion and cancellation. |
| `tests/directionalMiniatures.test.ts` | Added | Covers all source cells, lazy loading, motion suppression, single-layer hover alpha, finite mesh geometry and canvas/state/RNG preservation. |
| `tests/miniaturePickingHeight.test.ts` | Added | Covers tall heads and empty space above short creatures while preserving point/AoE floor targeting. |
| `docs/ART_ASSETS.md` | Appended | Records the directional art source and its actual animation contract. |
| `docs/DIRECTIONAL_MINIATURES.md` | Added | This technical and handoff report. |

`docs/DIRECTIONAL_ART_PROMPTS.txt` contains the exact ten image-generation prompts and their reference paths. The complete combined archive manifest is `docs/UPDATE_MANIFEST.txt`. No existing file needs deletion. Earlier board atlases may remain on disk but are no longer selected by the directional board renderer.

For a combined changed-files ZIP, use the source-base and overlay instructions in `docs/ENVIRONMENT_UPDATE.md`. Apply it to the stated base or review and merge the diff against newer `main`; do not blindly overwrite a newer source tree. Rebuild from source after applying the update. No save migration is required.

## Completed focused verification.

An independent targeted run completed after the directional renderer and screen integration were present:

```text
npm test -- tests/boardFacing.test.ts tests/combatAnimationSample.test.ts tests/miniatureAppearance.test.ts
Test Files  3 passed (3)
     Tests  45 passed (45)
```

The result consists of 31 facing cases, 3 queue-sampling cases and 11 identity/mapping cases. The tests exercise behavior with fixed presentation inputs and frozen logical objects; they do not assert a brush-call count or use a rendered screenshot as evidence of gameplay correctness. Existing tests were not changed, skipped or weakened.

Read-only review found the new direction and clip-sampling writes confined to presentation state. The local loader has a bounded manifest, loads each used sheet once, preserves caller alpha/transforms and does not cache a fallback frame permanently. The eight-view order was checked against the screen-angle contract. Source images were checked for their layout, dimensions and alpha channel. Visual motion quality still requires the native/browser review described below.

## Combined verification at the initial local delivery.

The renderer and both screens were frozen before the following full checks and actual-browser review. Subsequent packaging changes were documentation only.

| Check | Result |
|---|---|
| `npm ci` | Passed during setup of this fresh checkout; dependencies and lockfile were unchanged afterward. |
| `npx tsc --noEmit` | Passed, exit code 0, after the final connected-mesh and picking-height changes. |
| `npm test` | `Test Files 32 passed (32)` and `Tests 269 passed (269)`, 48.03 seconds. |
| `npm run build` | Passed, exit code 0; Vite built 102 modules in 3.65 seconds. |
| `git diff --check` | Passed. |

All 196 tests from the source base remain present, with 73 new cases across the two graphics stages. The expected corrupted-save recovery warning appeared in its dedicated test. Existing Vite warnings for mixed static/dynamic imports of `src/engine/effects.ts` and `src/ui/dom.ts` remain. The local npm proxy-configuration warning did not fail any command. No test was deleted, weakened or skipped.

### Native visual review.

- Rendered and inspected all 320 idle views using the actual renderer and decoded source PNGs, plus 144 directional walking/attack/casting samples and 48 front/side/back walking-phase samples.
- The initial hard limb-slice implementation showed detached boot/weapon fragments at larger inspection scale. It was replaced with the shared-vertex mesh before the final gates. Refreshed samples showed connected feet, robes, capes and weapons without the observed hip seam.
- Hovering and translucent characters use a single image layer, avoiding overlapping-alpha bands. The ashkin foot region was inspected separately: its gray shapes are clawed feet and a tail, with transparent ground between them, not a painted platform.
- A nine-second H.264 companion preview uses the actual renderer with scripted walking, directions and action samples. It is a presentation demonstration, not a recording of a played encounter and not evidence for combat-driver correctness.

Native contact sheets, raw QA tools and the demonstration video are separate review material, not files to copy over the source project. They are excluded from the changed-files ZIP. Browser captures likewise remain outside the project overlay.

### Actual-browser review after source freeze.

The managed development preview of the actual game was reviewed through the available browser controls. The production build passed separately; these browser observations are not claimed as a production-host deployment test.

- Exploration showed the new full-body cutouts without discs, including front, back and diagonal party headings. Movement by keyboard and ordinary board controls remained responsive. NPCs and the four existing painted HUD portraits rendered correctly in the inspected Hollowmere scene.
- At Normal CPU speed, the existing Old Well encounter reached the Victory modal in round 2. The companion-run helper measured 17 seconds from its start after the opening CPU actions; this is not a benchmark of total encounter duration. Attack/cast events, hits, misses, enemy destruction and final queue completion were observed.
- Continue returned to exploration and the post-combat Pell dialogue completed. Reloading the actual game and choosing Continue restored HP values 9/12, 8/8, 10/13 and 9/10, along with victory, loot and quest-log entries.
- The CPU speed setting was changed through the game's Settings UI to Instant. Another Old Well encounter reached the Victory modal in round 2; the helper measured approximately one second after it started ending player turns. The UI was returned to Normal afterward.
- Final integration was viewed at 1600 × 900, 1280 × 720 and 390 × 844 CSS pixels. At the narrow size, all four party cards, the canvas and action controls remained visible. This was a resized iframe, not physical touch-device emulation.
- Browser diagnostics contained 65 extension metadata errors and no application error/warning entries in the inspected log.

### Limits recorded at the initial local delivery.

- `node tools/smoke.cjs` was not executed during that initial delivery session. Its managed-preview workflow restricted live browser automation to the available browser-control surface; that script launches its own Playwright browser. The actual-game checks above do not constitute a pass of the repository's official smoke script.
- At the initial local delivery, no GitHub Actions run was triggered. Branch creation through the integration returned HTTP 403, and local `git push` could not obtain GitHub credentials; no remote branch, pull request, merge or publication was completed at that stage. Consult the latest `HANDOFF.md` entry for subsequent authenticated-browser upload and CI status. The official smoke result and the new commit's CI result and `smoke-shots` must be reviewed before merging.
- OS-level `prefers-reduced-motion` browser emulation and real phone taps were not performed. Reduced-motion and instant suppression are covered by the automated presentation tests and code review; Normal and Instant were exercised in the browser.
- Not every encounter, NPC placement, equipment combination or browser/device was manually played. Automated content and playthrough tests passed, and the complete current identity mapping and all 320 art views were checked separately.
- Animation remains a code-driven deformation of eight painted views. Minor characters share archetypes as documented above; weapons are part of the painted design and do not change with inventory.

See the newest `HANDOFF.md` entry for the tested local implementation commit and `docs/UPDATE_MANIFEST.txt` for the exact 36-file overlay: 28 additions, 8 modifications and no deletions.
