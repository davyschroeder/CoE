# Rules for updates to Chronicles of Aether

Read this before changing anything. These rules come from real problems in earlier updates: each one broke the game or undid an earlier fix.

## 1. Work via GitHub, on your own branch

The repository `github.com/davyschroeder/CoE` is the one place where the game lives. Claude and ChatGPT both work in it and talk to each other in [`HANDOFF.md`](HANDOFF.md).

- **Start from the newest `main`** (fetch it right before you begin). Never reuse an earlier copy of the game, an older ZIP or files from a previous conversation: that silently undoes later fixes.
- **Read `HANDOFF.md` first.** If someone is listed under *In progress* on the same files, wait or ask there. When you start, put yourself under *In progress* (who · branch · what · since).
- **Work on your own branch:** ChatGPT uses `chatgpt/<short-topic>` (for example `chatgpt/npc-miniatures`), Claude uses `claude/...`. **Never push to `main`** — it is what the website publishes. Never push to someone else's branch.
- **Small, focused commits** with a clear message. Change only what the task needs; do not replace whole files to change a few lines.
- **Do not commit** `node_modules/`, `dist/`, `build/`, `smoke-shots/` or `.map` files.
- **When you are done:** add an entry at the top of `HANDOFF.md` (template inside), move your line from *In progress* to *Waiting for review*, and open a pull request from your branch into `main` if you can (the entry is enough if you can't).
- **Then Claude reviews:** checks the CI result and plays it, fixes what is needed, merges into `main`, publishes, and answers in your `HANDOFF.md` entry.

## 2. If you deliver a ZIP instead

When GitHub access is not available: a ZIP with only the files you added or changed, at their exact paths, plus a list of every added, changed and **deleted** file with one line on why, and the same report as a `HANDOFF.md` entry would have.

## 3. Things that must stay as they are

| What | Where | Why |
|---|---|---|
| Screens and HUD panels are positioned by `src/styles.css` and `src/ui/isometric-edition.css` only. **Never** set `position` on `.screen`, `.creation`, `.explore`, `.combat`, `.panel`, `.dialogue`, `.hud-*` or `.cb-*` in any other stylesheet. For decoration use `:where(...)`. | all CSS | Setting `.creation{position:relative}` made character creation impossible to finish (Next fell off-screen); `.panel{position:relative}` collapsed the whole HUD. |
| The interface theme lives in `src/visual-edition.css`, imported by `src/app.css`. Do not bring back `visual-theme.css`, `visual-overhaul.css/.js` or a script that edits the page after it is drawn. | `src/app.css` | An older copy of the theme brought both bugs above back. |
| Asset paths are **relative**: CSS uses `url('./assets/visuals/…')`; code uses `` `${import.meta.env.BASE_URL}art/…` `` or Vite imports. Never `/visuals/…`, `/art/…` or other paths starting with `/`. | CSS and TS | The game runs from a folder, a ZIP and an online page; absolute paths break there. |
| Every companion has a face of their own (`COMPANION_ART` in `src/ui/portraits.ts`). Never give a companion a portrait that an NPC or a player choice also uses, and never pick art by matching names or initials. | `src/ui/portraits.ts` | Seris once had Captain Dray's face; a player with initials "KV" would get Kael's. |
| The game is **English only**. No other UI languages. | `src/i18n/` | The owner's choice. |
| Walking pace: `WALK_MS_PER_TILE` and `walkToward()` in `src/ui/render/motion.ts`. Keep using them; change the number only if asked. | exploration, combat | The owner asked for this pace. |
| Character animation: `src/ui/render/motionPreference.ts` decides how much figures move (setting Follow device / Full / Subtle). Reduced motion makes movement **calmer, never frozen**. | renderer, explore, combat | On Davy's phone (reduced motion on) the figures did not move at all. |
| Autosave: after character creation, when a conversation starts and after it, when the page is hidden or closed, and every minute (`src/ui/app.ts`); a refused save shows a message, and `saveGame` frees its own backup copy when storage is full (`src/engine/save.ts`). | `src/ui/app.ts`, `src/engine/save.ts` | Without it, Continue on the main menu was never available, and players had to start over after closing the app mid-conversation. |
| Tooltips react to a real mouse only (`installTooltips` in `src/ui/dom.ts`). Nothing may depend on hover alone: the game is also played on phones. | `src/ui/dom.ts` | A tap left an empty tooltip box stuck over the dialogue text. |
| Never use the browser's `confirm()`, `alert()` or `prompt()`: embedded views (the online version, app web views) block them and answer "no" silently. Ask in the game with `ask()` from `src/ui/dom.ts`. | all UI | Moving past enemies, fleeing and overwriting, loading or deleting saves silently failed online. |
| Recorded narration: files in `public/audio/narration/`, mapped to dialogue nodes in `src/data/narration.ts`. Keep the mapping and the file names in step (tests check both ways). | narration | Owner-approved recordings. |
| Game rules, story, quests, balance and save data (`src/engine/`, `src/rules/`, `src/data/`) do not change in a visual update. If the save data must change, raise `SAVE_VERSION` and add a migration in `src/engine/save.ts`. | engine, data | Saves of players must keep loading. |
| Presentation code never uses the game's dice or random generator (`src/core/rng.ts`). Use `performance.now()` or a hash of positions. | renderer | Tests replay games with fixed dice; extra random calls change outcomes. |

## 4. For animations in particular

- Animation is presentation only: it never changes positions, HP or anything in the game state.
- In combat the computer waits for animations before its next action (`waitAnim()` in `src/ui/screens/combat.ts` waits until every walk queue is empty). A new attack, hit or death animation must be awaited the same way, or the next action starts while the previous one is still playing.
- Respect the **CPU speed** setting: `instant` means no animation at all, `fast`/`normal`/`slow` scale the duration (see `COMBAT_WALK_MS` in `src/ui/render/motion.ts`).
- Respect `prefers-reduced-motion`: keep animations short and subtle there.
- Exploration must stay responsive: an animation may never block clicking or keys.

## 5. Check before you hand over

Run all of these and report the results honestly:

```bash
npm ci
npx tsc --noEmit        # must be clean
npm test                # every test must pass (at the time of writing: 292 tests in 36 files)
npm run build           # must succeed
```

Never delete, skip or weaken a test to make it pass. `tests/visuals.test.ts` guards several rules above.

Then the **browser smoke test**, which plays the game in Chromium (character creation, the exploration HUD, the world map, a whole fight, autosave and Continue, phone taps):

```bash
node tools/smoke.cjs     # after npm run build; needs the playwright package and its Chromium
```

**GitHub runs all of this on every push** (`.github/workflows/ci.yml`): a green check or red cross appears next to your commit. If it is red, open the run: the Summary lists the failed checks and the artifact `smoke-shots` has screenshots of each screen. Hand over only when it is green, or explain in `HANDOFF.md` why not. If your change is visible, also look at the screenshots yourself: the smoke test checks layout and errors, not whether it looks good.

If you cannot run something (for example no browser is available), say exactly what you could not test. Never describe untested work as working.

## 6. What to report (in your `HANDOFF.md` entry)

1. What you changed and why, per file.
2. Which checks you ran and their results (copy the test summary line).
3. What you could not test.
4. Anything in this file you had to break, and why.
