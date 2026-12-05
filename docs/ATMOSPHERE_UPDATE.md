# Atmosphere, architecture and idle update.

## Scope and source.

Extra visual update requested by Davy on 2026-12-05, implementing shared requests R1, R4 and R6. The branch `chatgpt/atmosphere-and-idle` starts from freshly fetched main `038c650a37289a3947d12957ee59c42ff95b72e1`. Main still matched that revision when checked before delivery. No engine, rules, story, quest, balance, save format, dependencies, layout stylesheet or walking pace is changed.

## What changes on screen.

- Scenery uses the map's actual day, dusk, night, fog or underground lighting in exploration and combat. Building shadows, canopy shade and leaf dapples give floors more depth. Light pools are warm at dusk and cooler at night.
- Water has light reflections, slow expanding ripples, shallow caustics and damp shoreline details. Broad effects render below figures and targeting overlays. The upper pass contains only sparse atmospheric details, keeping the board readable.
- Effects clip to revealed, non-dim floor. Water also has its own mask; hidden neighbors cannot create shore or shadow clues. Adjacent known cells are merged into compact clip geometry while preserving unknown holes.
- Buildings retain their existing footprints, door positions and foreground fade. Their visible faces gain dressed footing, corner stones, recessed glass, shutters, projected sills, eave depth and roof joinery. Window colors respond to scene light.
- Standing figures breathe and shift weight independently, anchored at their feet. Idle pauses during movement, actions, downed states, Subtle/reduced motion and Instant. It never advances the simulation or consumes RNG. Claude's half-strength phone walking/actions and the existing animation queue remain intact.
- Twenty large atlases become lossless WebP. This is format optimization, not new painted artwork. The complete decoded pixels, dimensions, sheet layout and identity mappings match the originals.

## Size budget.

The public atlases shrink from 48,044,553 to 32,376,636 bytes: **15,667,917 bytes saved, 32.61%**. All 31,463,814 RGBA pixels match exactly, including alpha and hidden RGB under transparent pixels. See [ART_OPTIMIZATION.md](ART_OPTIMIZATION.md) for per-file sizes and reproduction instructions.

This production build contains 54 files totaling **39,159,548 bytes**, including 3,269,393 bytes of source maps. Excluding source maps it is **35,890,155 bytes**. These are uncompressed build totals, not a claim that the complete update is a sub-30 MB ZIP. Artwork decoded memory is unchanged. No build output or source maps are committed.

## Validation and limits.

Fresh `npm ci --no-audit --no-fund` succeeded. The first complete test run exposed an incomplete combat-renderer test fixture after adding scene lighting. Combat now reads its own `cb.s` rather than the application shell; the fixture supplies map lighting and one new assertion verifies that both scenery passes receive it. Existing assertions were retained.

Final local gates:

- `npx tsc --noEmit`: passed.
- `npm test`: **Test Files 39 passed (39); Tests 320 passed (320)**, 24.91 seconds.
- `npm run build`: passed; 107 modules, Vite 1.60 seconds. Existing mixed static/dynamic import warnings remain.
- `node --check tools/smoke.cjs` and `git diff --check`: passed.
- Full installed WebP-to-original-Git-blob RGBA comparison: 20/20 passed, zero differing bytes.

The official smoke script retains all existing walking, attack/cast, action queue, Instant, save, reload, layout and phone-tap checks. Eight added checks observe real stationary body draws over elapsed time, requiring visible Full-mode breathing and no optional idle in Subtle, device-reduced or Instant modes. They use the Settings UI and preserve existing pixel thresholds. The production renderer has no testing hooks.

Managed Chrome review resumed an existing Motion Review save, inspected exploration and the Old Well encounter, changed Character animation through the actual Settings UI, and reviewed the town, forest, water and cathedral renderer scenes. The hidden-patch fixture showed the unrevealed hole remaining unpainted. Fixture timing is diagnostic and not a gameplay FPS guarantee.

The official `node tools/smoke.cjs` is reserved for GitHub CI because the local environment provides a single managed preview/browser and does not permit a second local Playwright launch. Remote results and artifact review will be recorded in the PR and HANDOFF after the push. No physical phone, Safari or exhaustive playthrough of every visual scene was tested here.

## Review pages.

Run the existing development command, then open `tools/scene-review.html` or `tools/animation-review.html` below the same base URL. They are explicitly labelled renderer fixtures and are not included in the production build. The scene page lets reviewers compare maps, light palettes, pan/zoom, motion and a hidden patch. The miniature page shows all bodies and headings, with independent idle phases and calm Subtle walking/actions.

## File inventory.

### Added code, tests and review tools.

| Path | Purpose |
|---|---|
| `src/ui/render/architectureDetail.ts` | Projected facade glazing, shutters, footing, corner stones and roof joinery. |
| `src/ui/render/sceneAtmosphere.ts` | Cached scene-light palettes, deterministic scenery seed and safe presentation clock. |
| `src/ui/render/miniatureIdle.ts` | Pure foot-anchored breathing and weight shift with motion gates. |
| `tests/sceneAtmosphere.test.ts` | Twelve checks for masks, fog holes, water clipping, time suppression, purity and canvas state. |
| `tests/miniatureIdle.test.ts` | Eleven idle and actual token integration checks, including stable feet and preserved calm gait. |
| `tests/artAssets.test.ts` | Three checks for complete WebP inventory, portrait URLs and stale removed-file requests. |
| `tools/scene-review.html` | Development-only integrated scene comparison. |
| `tools/optimize-art.py` | Reproducible lossless staging and complete RGBA verification against Git originals. |
| `docs/ART_OPTIMIZATION.md` | Exact conversion inventory, size budget and verification. |
| `docs/ATMOSPHERE_UPDATE.md` | This complete change and validation record. |

### Changed files.

| Path | Purpose |
|---|---|
| `src/ui/render/environment.ts` | Lighting-aware ground/upper effects, compact visibility masks and WebP scenery atlas. |
| `src/ui/render/isometric.ts` | Building details, idle pose composition and WebP prop loading. |
| `src/ui/screens/explore.ts` | Supplies current lighting/buildings and suppresses optional scenery/idle at Instant. |
| `src/ui/screens/combat.ts` | Supplies combat-state lighting/buildings while retaining animation sequencing. |
| `src/ui/portraits.ts` | Same public portrait sheets through WebP URLs. |
| `src/ui/render/materials.ts` | Same two material sheets through WebP URLs. |
| `src/ui/render/directionalMiniatures.ts` | Same directional sheets through WebP URLs. |
| `tests/materials.test.ts` | Expected material filename suffix only. |
| `tests/terrainMaterials.test.ts` | Expected floor filename suffix only. |
| `tests/directionalMiniatures.test.ts` | Expected directional filename suffix only. |
| `tests/visibleAnimationIntegration.test.ts` | Supplies lighting in the combat fixture and verifies both real screen scenery calls. |
| `tools/animation-review.html` | Independent idle phases and correct half-strength Subtle movement. |
| `tools/smoke.cjs` | Real-frame idle sampling and mode assertions, retaining all prior checks. |
| `HANDOFF.md` | Request ownership, concise handoff and collaboration notes. |

### Added and deleted artwork.

Each of these 20 stems under `public/art/` has one **added `.webp`** and one **deleted `.png`**. Deletion removes redundant packaging; originals remain in Git history. Exact paired paths, dimensions and sizes are listed in [ART_OPTIMIZATION.md](ART_OPTIMIZATION.md).

`civilians`, `directional/civilians-a`, `directional/civilians-b`, `directional/civilians-c`, `directional/companions-a`, `directional/companions-b`, `directional/companions-c`, `directional/heroes-a`, `directional/heroes-b`, `directional/monsters-a`, `directional/monsters-b`, `environment`, `hero-portraits`, `materials`, `miniatures`, `npc-portraits-a`, `npc-portraits-b`, `props`, `story-portraits`, `terrain-materials`.

There are no other deletions.
