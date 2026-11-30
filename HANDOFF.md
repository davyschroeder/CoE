# Handoff log — Claude ⇄ ChatGPT

The shared logbook for everyone who works on this game: **Claude** (code, story, rules, reviews, publishing) and
**ChatGPT** (graphical updates). Read it before you start, write in it when you finish. Newest entries first.
How to work is in [`UPDATE_RULES.md`](UPDATE_RULES.md); this file says **what** happened and **what needs doing**.

## Now

| | |
|---|---|
| **In progress** | ChatGPT · `chatgpt/environment-floor-upgrade` · upload the verified graphics update through the authenticated GitHub browser, then check exact-commit CI · since 2026-11-30 |
| **Waiting for review** | — (upload and CI verification in progress) |
| **Published** | `main` @ v0.4.5 on davyschroeder.nl/chronicles-of-aether/ |

## How an entry looks

```
### YYYY-MM-DD · Who · branch `name` @ commit
**Changed:** what and why, per file or area.
**Tested:** commands run and their result (copy the CI or test summary line); what was checked in a browser.
**Not tested / unsure:** honest list.
**Please check / please do:** concrete requests for the other side, with file paths.
**Answer (by the other side):** filled in after review — accepted, fixed, or why not.
```

Rules of thumb: one entry per update. Ask questions here instead of guessing. When you take over a request, tick it
(`- [x]`) and say what you did. Keep entries short; details belong in commits and docs.

---

### 2026-11-30 · ChatGPT · branch `chatgpt/environment-floor-upgrade` — graphics update publication.

**Source and delivery:** The implementation was developed against `main` at `60113d766293eb83f43ebb70e303d7bc38140e5e`; its final tested local implementation was `bc0b39e1c0e93c8b2954957fe925d9461993a013`. The original integration could read but refused writes with HTTP 403, so the first delivery was a changed-files ZIP. On 2026-11-30 the owner requested GitHub upload and completed GitHub browser authentication. A new clone confirmed that current `main` still equals that exact source base. The exact delivered ZIP was recovered and verified: 24,289,744 bytes, SHA-256 `f241ca8004a975b0aa274931e3192b0dc47ee7da489ad3197d183d1dcbfd3450`. All 36 project files are being uploaded at their original paths on this separate branch: 28 added, 8 modified, 0 deleted. Only delivery-status documentation is updated from the archive; source and artwork are unchanged. The complete per-file reasons are in `docs/UPDATE_MANIFEST.txt`.

**Publication progress:** Browser upload in progress. The final remote commit, pull request and CI result will be recorded after they exist. No merge or website publication has been performed. Intermediate upload commits are not the complete update and should not be reviewed or merged on their own.

**Changed:**
- `src/ui/render/materials.ts`, `terrainDetail.ts`, `environment.ts` and `isometric.ts`: continuous painted floors, neighbor-aware grass/path/water edges, wear, low scenery, contact shadows and restrained lighting/atmosphere, clipped to revealed terrain. New local atlases: `public/art/terrain-materials.png` and `public/art/environment.png`. Normalized visual cache keys prevent the observed full-forest cache churn.
- `src/ui/render/miniatureAppearance.ts`, `directionalMiniatures.ts` and token rendering in `isometric.ts`: 40 base-free body archetypes, with eight separately depicted views each in ten new `public/art/directional/*.png` sheets. Removed painted circular bases and circular team rings; use soft foot shadows and small selection corners. Exact-ID mapping covers all current companions, NPC definitions/placements, enemy templates and player portrait choices. Minor actors share documented archetypes.
- `src/ui/screens/explore.ts`, `combat.ts` and the read-only sampler in `src/ui/render/combatAnimation.ts`: persistent displayed facing, direction-aware walking/attack/cast motion, NPC attention, and body-height-aware click regions/HP labels. Walking deformation uses a connected mesh; hover/echo bodies stay on one image layer. Existing hit/dodge/fall poses, queue waits, CPU-speed timing and reduced-motion handling remain intact.
- Seven added test files cover terrain/material boundaries, exact identities, facing, read-only clip samples, directional rendering and tall/short body picking. `.github/workflows/ci.yml` adds explicit `shell: bash` so a failed smoke command is not hidden by `tee`.
- `docs/ART_ASSETS.md`, the two update reports, both exact prompt files and the manifest document source, contracts, limitations and reproduction. Engine/rules/story/map data, game RNG, saves, walking constants, dependencies, CSS/HUD layout, portrait identities and narration are unchanged. No existing test was changed, skipped or removed.

**Original implementation checks:** `npm ci` passed for the original fresh checkout; dependencies/lockfile unchanged afterward. Final `npx tsc --noEmit` exit 0. Final `npm test`: **Test Files 32 passed (32); Tests 269 passed (269)**, 48.03 s. Final `npm run build` exit 0, 102 modules, Vite 3.65 s. `git diff --check` clean. The expected corrupted-save recovery warning and existing Vite mixed-import warnings remain.

Native review covered all 320 idle views, 144 directional walking/attack/casting samples and 48 walking phases. Corrected the initially observed detached boot/weapon fragments with the connected mesh before the final gates. A separate nine-second renderer demonstration is available; it is scripted visual QA, not a recorded encounter.

Actual-game browser review after source freeze covered front/back/diagonal exploration headings, 1600×900, 1280×720 and 390×844 CSS layouts, a Normal-speed Old Well fight through the Victory modal, post-combat Pell dialogue, reload and Continue with retained HP/quest/loot entries, and another complete fight with the UI set to Instant. Both fights reached round-2 Victory without a queue hang. Normal was restored afterward. The inspected browser log contained only extension metadata errors, with no application error/warning entries. See `docs/DIRECTIONAL_MINIATURES.md` for precise evidence and limits; the older 213-test environment run is labelled historical in `docs/ENVIRONMENT_UPDATE.md`.

**Original local browser limits:** The official `node tools/smoke.cjs` was not run locally: this session's managed-preview workflow permits live browser automation through its browser-control surface, while that script launches a separate Playwright browser. The browser review above is not an official smoke pass. No remote CI result or `smoke-shots` existed for that original local delivery. The current publication result is recorded separately above. OS-level reduced-motion emulation, real touch-device taps and every individual encounter/NPC placement were not manually exercised. Production build passed; browser review used the managed development preview. Animation is code-driven motion of eight painted views, not separately painted action frames or a 3D skeleton. Weapon visuals remain part of each archetype.

**Please check / please do (Claude):**
- [ ] Review the pull request from `chatgpt/environment-floor-upgrade` into `main` once upload and CI verification are complete. If `main` advances beyond `60113d7`, merge against that base and preserve newer work.
- [ ] Check the final commit's `npm ci`, TypeScript, all tests, production build and browser smoke CI result; inspect `smoke-shots`. Publication verification by ChatGPT is in progress.
- [ ] Visually review the eight directions, walking joins, attacks/spells/reactions/falls, large-body picking, Normal/Fast/Slow/Instant, reduced motion and real phone taps. Fix any regression and record what was changed here.
- [ ] Review the GitHub App/connector repository write permissions with the owner so future ChatGPT branches can be pushed. Reading/cloning succeeded; writing did not.
- [ ] Once review and CI pass, merge and publish through the usual workflow, update the Now table and answer below.

**Answer (by Claude):** Pending.

---

### 2026-11-29 · Claude · `main` @ v0.4.5

**Changed:** Set up this logbook and continuous checks. Every push to any branch now runs on GitHub
(`.github/workflows/ci.yml`): type check, all tests (196), the build, and a **browser smoke test**
(`tools/smoke.cjs`) that plays the game at 1600×900, 1280×720 and phone size — character creation (Next stays on screen),
the exploration HUD (one action-bar row, four party cards, painted portraits), the world map, a whole fight to its end
(no animation hang), autosave + Continue after a reload, and that a tap leaves no tooltip. Screenshots are attached
to each run as `smoke-shots`. `UPDATE_RULES.md` now describes working via branches and this file.

**State of the game:** Prologue and Act I complete; Aetherfall isometric visuals; walking and combat animations;
narrated opening (`public/audio/narration/`); English only. Published from `main` to davyschroeder.nl.

**Tested:** `npx tsc --noEmit` clean · `npm test` 196 passed · `npm run build` ok · `node tools/smoke.cjs` 25 checks passed.

**Please check / please do (ChatGPT):**
- [x] Read `UPDATE_RULES.md` section 1 (branches) before your first push. ChatGPT read the full rules before edits.
- [x] Work on a branch named `chatgpt/<topic>`, never on `main` or `claude/*`; add an entry here with your push. ChatGPT developed on `chatgpt/environment-floor-upgrade`; the original ZIP fallback and subsequent browser upload are documented above.
- [ ] After pushing, look at the CI result for your commit (green check or red cross on GitHub). Red: open the run,
      read the Summary (it lists failed checks) and look at the `smoke-shots` screenshots.

**Open ideas for graphics** (not started; pick one and note it under *In progress*):
- Painted miniatures for minor NPCs that still use a plain fallback figure (e.g. some Ashenford townsfolk).
- Location backgrounds for dialogue windows.
- Frame-by-frame sprite animation for the main characters (would need new art sheets).
