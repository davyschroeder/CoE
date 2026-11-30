# Environment and floor graphics update.

This report records the environment stage completed at local commit `c26706b`. The same delivery also contains the later eight-direction, base-free miniature update documented in [DIRECTIONAL_MINIATURES.md](DIRECTIONAL_MINIATURES.md). That report and `HANDOFF.md` contain the final combined verification; the 213-test run below is historical evidence for the environment stage. The exact combined overlay is listed in `docs/UPDATE_MANIFEST.txt`.

## Source and delivery status.

Repository: `davyschroeder/CoE`.

Source base: `60113d766293eb83f43ebb70e303d7bc38140e5e`.

Local working branch: `chatgpt/environment-floor-upgrade`.

This update was developed in a fresh checkout of that base. Earlier ZIP builds and older working copies were not reused. The local `2d5b319a51f7fde960bd628b8e37c4fa7237a8fc` commit records the initial in-progress handoff; it does not change the source base of this patch.

At the initial local delivery, the GitHub write integration returned HTTP 403, so no remote update, pull request, merge or publication was completed through that integration. This is historical delivery status. Consult the latest `HANDOFF.md` entry for subsequent authenticated-browser upload attempts, remote commit/PR identifiers and CI status. A local branch name and passing local checks alone are not evidence of those outcomes.

## Visible changes.

- Painted floor surfaces cover town, forest, inn/interior, cathedral, undercroft, vault, ruins and Dome environments. Each material extends across multiple world tiles, with consistent source sampling at shared tile edges.
- World-anchored wear, moss, leaf litter, small stones and grass detail connect the floor to nearby scenery. Grass/path edges and shorelines follow the actual adjacent terrain; unrevealed neighbors do not invent land banks at the edge of fog.
- Shallow water, deep water and ichor retain distinct visual treatment. Ichor now uses a liquid texture with its green tint and effects.
- Low flowers, ferns, leaves, mushrooms, lily pads and rubble dress the board. Thicket and rubble replacements remain low enough to read as the existing traversable difficult terrain.
- Soft tree and pillar shadows, warm light pools, restrained arcane light, water reflections and small motes give exploration and combat the same environmental treatment. Ground dressing is drawn before movement and target overlays.
- Environment movement respects reduced motion; combat also holds the environment still in instant mode.
- A normalized terrain cache shares only visually equivalent neighbor configurations. It retains bank direction, nearby-tree litter, unknown-neighbor state and shallow/deep water distinctions while avoiding repeated floor allocation in the zoomed-out forest stress case.

The two new local atlases are `public/art/terrain-materials.png` and `public/art/environment.png`. The original wall/roof material atlas remains in use and provides floor fallback until the new floor atlas is ready. No additional runtime service or external image URL is required.

## Preserved behavior.

The update changes presentation. Engine/rules code, authored map grids, collision and movement costs, quest/story data, character statistics, gameplay RNG, save format and autosave logic are unchanged. The existing building-footprint and entrance logic is preserved.

At this environment checkpoint, miniature walking, attacks, casting, reactions, falling, queue sequencing and fallen-body targeting remained in place. The later directional stage adds presentation-only facing and articulation and aligns picking with the new visible body heights. The existing pose helpers, `WALK_MS_PER_TILE`, combat wait lifecycle and gameplay rules remain unchanged. See the directional report for the final screen changes.

Existing portraits, narration, English UI, HUD layout, tooltips and in-game dialogs are preserved. No dependency, package metadata or lockfile change is required. Existing tests have not been removed, skipped or weakened.

## Exact implementation manifest.

The implementation comprises six source files, two image assets, two new test files and one CI file:

| File | Change | Purpose |
|---|---|---|
| `src/ui/render/isometric.ts` | Modified | Connects continuous floor sampling, contextual terrain families, deterministic detail, normalized caching and environment props to the existing isometric renderer. |
| `src/ui/render/materials.ts` | Modified | Adds world-tile material sampling, a lazy floor atlas, original-atlas fallback and shared cache-version invalidation. |
| `src/ui/render/environment.ts` | Added | Draws local scenery cutouts, ground shadows, light pools and atmosphere through the revealed-floor mask. |
| `src/ui/render/terrainDetail.ts` | Added | Calculates visual terrain families and cache identity; draws neighbor-aware edges and deterministic surface detail. |
| `src/ui/screens/explore.ts` | Modified | Supplies explored terrain neighbors and culled tiles; places environment passes around the existing floor, scenery, actor and overlay layers. |
| `src/ui/screens/combat.ts` | Modified | Supplies battlefield terrain and fire state to the same environment passes; respects instant and reduced-motion settings. |
| `public/art/environment.png` | Added | Transparent 4 × 4 scenery atlas, 1254 × 1254 pixels. |
| `public/art/terrain-materials.png` | Added | Painted 4 × 4 floor-material atlas, 1254 × 1254 pixels. |
| `tests/terrainDetail.test.ts` | Added | Nine tests for cache distinctions/equivalence, neutral fog neighbors, negative world phases, deterministic output and unchanged gameplay randomness. |
| `tests/terrainMaterials.test.ts` | Added | Eight tests for source/destination geometry, adjacent tile edges, negative-coordinate wrapping, context preservation, validation and asynchronous atlas fallback. |
| `.github/workflows/ci.yml` | Modified | Adds explicit `shell: bash` to the existing browser-smoke pipeline so a failing smoke process is not hidden by a successful `tee`. |

Documentation accompanies those implementation files:

- `docs/ART_ASSETS.md` gains an appended environment/floor-atlas section; its existing content is preserved.
- `docs/ENVIRONMENT_UPDATE.md` is this report.
- `docs/ENVIRONMENT_ART_PROMPTS.txt` is supplied separately with the exact generation prompts.
- `HANDOFF.md` contains branch coordination and must receive the final handoff from the delivery owner.

No existing source or asset file needs deleting. See `docs/UPDATE_MANIFEST.txt` for the final combined archive manifest and the directional report for final verification.

## Applying the changed-files ZIP.

This is an overlay for the source project, not a complete standalone game folder.

1. Start from a clean copy or worktree of source base `60113d766293eb83f43ebb70e303d7bc38140e5e`. Keep a backup of any local work before replacing matching files.
2. If the target contains newer `main` changes, review the diff against the stated base and merge the affected files. Do not blindly overwrite a newer checkout or an older ZIP edition with these whole-file replacements.
3. Extract the update so `src/`, `public/`, `tests/`, `docs/` and `.github/` merge into the existing project root containing `package.json`. Replace only matching update files and add the new files. Keep all other project content and existing art.
4. From that project root, run the commands below. The build creates a new `dist/`; serving an older compiled folder will not show this source update.

```bash
npm ci
npx tsc --noEmit
npm test
npm run build
npm run preview
```

Open the local preview URL printed by Vite. For browser automation, run `node tools/smoke.cjs` after building in an environment with Playwright and its Chromium installed. The existing GitHub workflow installs those browser tools when the branch is eventually pushed.

The changed-files archive should exclude `node_modules/`, `dist/`, `build/`, source maps, unchanged artwork and local QA tooling. No save migration is required. Keep the same browser origin when checking an existing browser save; a different preview origin uses a separate browser storage area.

## Completed environment-stage local checks.

These gates passed at the environment checkpoint, before the subsequent directional-miniature source changes:

| Command | Result |
|---|---|
| `npm ci` | Passed. |
| `npx tsc --noEmit` | Passed, exit code 0. |
| `npm test` | Passed: 27 test files, 213 tests, approximately 47.47 seconds. |
| `npm run build` | Passed, exit code 0, approximately 2.53 seconds. |

The test run includes the expected corrupted-save recovery warning from its recovery test. The build retains the existing Vite mixed static/dynamic import warnings for `src/engine/effects.ts` and `src/ui/dom.ts`.

The focused material and terrain tests also passed during development. They check sampled image rectangles and projected boundaries or compare equivalent drawing output; they do not assert a particular brush-stroke count.

## Focused native Canvas QA.

The native QA harness used this checkout and an exact-base comparison extracted with `git show` from `60113d766293eb83f43ebb70e303d7bc38140e5e`. Its findings were recorded in local `qa-report.json`, `QA-NOTES.txt` and before/after forest benchmark reports. Those temporary QA tools and raw captures are not project update files and are excluded from the overlay; the findings are transcribed below.

- All eight tilesets were rendered at DPR 1 and DPR 2, using fractional camera positions and tile widths of 49.37 and 68.65 pixels. Additional scenes covered shallow/deep water, ichor, burning ground, and visible/remembered/unknown fog boundaries.
- All 16 tileset/DPR cases passed the sampled floor-coverage check: zero holes or background contamination across 5,989,648 sampled interior floor pixels.
- The environment/atmosphere mask check found zero pixels outside the revealed-floor mask, allowing 0.03 tile for antialiasing.
- The new environment atlas has an alpha range of 0–255, 67.9% fully transparent pixels, and no painted pixels touching any of its 16 cell borders.
- A fully revealed, zoomed-out artificial forest view contained 2,079 tiles. The initial raw-neighbor cache produced 1,419 unique floor keys and recreated 1,419 floor canvases in each static warm frame. Normalization reduced this to 664 keys and zero new offscreen canvases in three consecutive warm frames.

Recorded warm-frame times in that native stress case changed from approximately 2,807/2,758/2,930 ms to 798/856/840 ms. Those figures include CPU rasterization of the artificial view. They are native harness measurements, not browser frame-rate claims.

The native gallery uses illustrative actor positions and does not exercise the complete game UI or combat driver. Browser inspection remains the evidence for screen integration and play behavior.

## Completed environment-stage browser review.

The delivery owner completed these checks through the managed browser preview of the actual game:

- Viewports of 1600 × 900, 1280 × 720 and 390 × 844 CSS pixels were reviewed. The four party cards, action controls and game canvas remained visible.
- Character creation, the opening dialogue, the world map and movement by clicking the board passed their browser checks.
- Hollowmere, the Whispering Woods and flooded Valdros were visually inspected. The Lantern & Lamb wood floor and the Anchor Vault were also inspected in the 1280 × 720 preview iframe.
- The actual Old Well encounter reached Victory after approximately 33 seconds, in round 4, at the default CPU speed. Companion attacks and spells, unconsciousness, revival and deaths were observed without an animation-queue hang.
- Continue closed the result, and the post-combat Pell dialogue completed. After reloading the actual game, the main-menu Continue action restored the party at the same HP values: 9/12, 1/8, 11/13 and 8/10. The victory and quest log were also retained.
- No application errors were observed. Metadata errors seen during inspection originated from the browser extension.

At this environment checkpoint, the official `node tools/smoke.cjs` command was not run and the branch was not pushed to run GitHub CI. These historical checks do not claim an official smoke or remote CI pass; subsequent upload and CI status belongs in the latest `HANDOFF.md` entry. The 390 × 844 review verifies the narrow layout; it is not a touch-device test. OS-level reduced-motion browser emulation was not performed. Reduced/instant behavior is covered by the preserved automated animation tests and the environment integration review, not by such device emulation.

## Delivery record.

The environment source was checkpointed locally at `c26706b`. The final combined source also includes the subsequent directional-miniature work. Use the newest `HANDOFF.md` entry, `docs/DIRECTIONAL_MINIATURES.md` and `docs/UPDATE_MANIFEST.txt` for that final delivery's results and scope. No remote push, successful CI run, merge or publication is implied by a local source checkpoint.
