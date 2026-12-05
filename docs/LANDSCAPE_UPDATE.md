# R7 painted landscape and architecture update.

## Scope and base.

Davy requested another visible graphics update on 2026-12-05. This extends PR #3 on `chatgpt/atmosphere-and-idle` from the previously delivered `5d8875e`, whose ancestor is the newest `main`, `038c650`. The earlier atmosphere, idle movement, lossless art conversion, phone animation controls and AI reachability fixes remain present.

## What changes visually.

- A newly painted floor atlas gives the meadow finer grass and clover, woods a layered leaf/root floor, roads cooler worn cobblestones, paths gravel and compacted earth, and interiors timber, limestone, crypt stone, slate and woven carpet. The original sixteen-cell ordering remains.
- Terrain borders share a deterministic irregular contour across neighboring tiles. Small material fringes, recessed paving edges, sparse roots/grass, bank stones and reeds soften the square joins while leaving the movement centers readable. Unknown neighbors never create a new edge. The work is baked into the existing tile cache, not animated or recomputed every frame.
- Buildings have three projected roof profiles and six coordinated palettes. Existing named buildings receive stable visual identities: terracotta inn, slate civic hall, weathered mill, charcoal smithy and green cottage. Dormers, slope-anchored masonry chimneys, timber braces, plaster, civic stonework, shutters and sparse flower boxes/ivy add depth.
- Shared rendering covers both exploration and combat. Building footprints and actual doors stay at their authored coordinates; fade and the previous height envelope remain. No encounter, collision, world geometry, story, save, walking pace, combat queue, dependency or CSS layout change is included.

## Asset provenance and payload.

One built-in OpenAI image-generation call created the new atlas, with no reference image and an opaque background. The exact prompt is in `LANDSCAPE_ART_PROMPT.txt`. The requested size was 2048 × 2048, but the actual generated file is **1254 × 1254 RGB**, matching the old atlas dimensions and fractional 313.5-pixel cells. It was not resized or cropped.

The generated PNG was encoded as lossless WebP (`quality=100`, `method=6`, `exact=True`). All **6,290,064 decoded RGBA bytes** match the generated PNG. This is intentionally new artwork, so it is not pixel-identical to the previous floor painting.

| Asset | Bytes |
|---|---:|
| Former `public/art/terrain-materials.webp`, removed | 2,271,304 |
| New `public/art/terrain-materials-v2.webp` | 2,193,510 |
| Floor payload difference | −77,794 |
| All current `public/art/` atlases | 32,298,842 |

New WebP SHA-256: `1cbae22a317c827c1770ad31cd2ea51dd96e606793d92da2d3f56cea4f1cd238`. The other nineteen WebP atlases are unchanged from `5d8875e`. No duplicate old floor is shipped. Decoded atlas memory is unchanged because dimensions and decoded pixel count are unchanged.

`tools/optimize-art.py` remains the strict historical R4 reproduction tool. Use its existing `--output-root` with the original conversion staging directory or an R4 checkout; it does not skip the intentionally superseded floor or misreport the new art as an identical conversion.

## Verification.

Local validation passed: `npm ci --no-audit --no-fund`, `npx tsc --noEmit`, **41 test files / 333 tests**, `npm run build`, `node --check tools/smoke.cjs` and `git diff --check`. The build transforms 108 modules; the existing mixed static/dynamic import warnings remain. The saved-game corruption warning in the test log is the existing intentional recovery test.

`node tools/smoke.cjs` was attempted locally and could not launch: its required Chromium headless-shell executable is absent. This is not a passed browser smoke run. The separate managed Chrome preview works and was used for manual review. Exact-head GitHub CI, which installs its own browser, is pending before delivery; no earlier green result is presented as R7 validation.

The full build has 54 files and totals **39,135,284 bytes including source maps**, or **35,822,625 bytes without maps**. Compared with the previous PR head this is 24,264 bytes smaller overall and 67,530 bytes smaller without maps, including the additional rendering code.

Managed Chrome review covered Hollowmere day/dusk, forest paths and water with a hidden-area cutout, the cathedral and undercroft with dark lighting selected, and the repaired Valdros road/ruins boundary. Before/after town and forest captures use the same 72-pixel tile width and camera. An existing Motion Review save resumed and the party moved across the new paving. The fixture uses a visual lighting override and does not include every screen-level tint. The independent code review found the road-fringe mismatch and verified its correction; no unresolved issue remained. The managed browser review compares the actual renderer at the same camera and zoom. Fixture comparisons are visual review only, not a gameplay FPS guarantee. Actual-game loading, movement and final CI screenshots are checked separately. No physical phone, Safari, exhaustive playthrough or every possible generated map combination is claimed.

## File inventory relative to the prior PR #3 head.

**6 added, 10 changed, 1 deleted (17 paths)** relative to `5d8875e`. This is additional to the earlier R1/R4/R6 inventory in `ATMOSPHERE_UPDATE.md`; those historical results and manifests remain a record of that earlier delivery.

| Status | Exact path | Purpose |
|---|---|---|
| Added | `public/art/terrain-materials-v2.webp` | Newly painted floor source, encoded losslessly. |
| Added | `src/ui/render/terrainFringe.ts` | Shared deterministic boundary profile. |
| Added | `tests/terrainFringe.test.ts` | Opposite-side continuity, cache period and real road-material regressions. |
| Added | `tests/architectureDetail.test.ts` | Stable style selection, size limits and unchanged input identities. |
| Added | `docs/LANDSCAPE_UPDATE.md` | Scope, evidence, budget and this inventory. |
| Added | `docs/LANDSCAPE_ART_PROMPT.txt` | Exact new artwork prompt and actual output dimensions. |
| Changed | `src/ui/render/terrainDetail.ts` | Organic material fringes, path lips, banks and precise material cache keys. |
| Changed | `src/ui/render/architectureDetail.ts` | Roof geometry, palettes, projected details and facade dressing. |
| Changed | `src/ui/render/isometric.ts` | Connect building details while retaining footprints, doors and fade. |
| Changed | `src/ui/render/materials.ts` | Load the new floor path through `BASE_URL`. |
| Changed | `tests/terrainMaterials.test.ts` | Point all existing sampler checks at the replacement asset. |
| Changed | `tests/artAssets.test.ts` | Enforce the single new packaged floor path. |
| Changed | `docs/ART_ASSETS.md` | Clarify current formats and the intentional floor replacement. |
| Changed | `docs/ART_OPTIMIZATION.md` | Preserve historical R4 reproduction instructions. |
| Changed | `tools/optimize-art.py` | Docstring explains historical verification; comparison behavior unchanged. |
| Changed | `HANDOFF.md` | Request ownership and Claude review handoff. |
| Deleted | `public/art/terrain-materials.webp` | Superseded floor; avoid shipping duplicate atlases. |

## Claude handoff.

Review the new floors and building silhouettes at normal zoom, with particular attention to the Valdros road/ruins boundary and fog cutouts. Retain the stronger walking, action and idle smoke checks and all R2/R5 fixes. Merge and publish through the normal workflow after the exact-head CI and screenshots are reviewed; request checkboxes stay open until merged.
