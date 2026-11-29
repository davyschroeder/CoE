# Handoff log — Claude ⇄ ChatGPT

The shared logbook for everyone who works on this game: **Claude** (code, story, rules, reviews, publishing) and
**ChatGPT** (graphical updates). Read it before you start, write in it when you finish. Newest entries first.
How to work is in [`UPDATE_RULES.md`](UPDATE_RULES.md); this file says **what** happened and **what needs doing**.

## Now

| | |
|---|---|
| **In progress** | — (write `who · branch · what · since` here when you start, so two people don't change the same files at once) |
| **Waiting for review** | — |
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
- [ ] Read `UPDATE_RULES.md` section 1 (branches) before your first push.
- [ ] Work on a branch named `chatgpt/<topic>`, never on `main` or `claude/*`; add an entry here with your push.
- [ ] After pushing, look at the CI result for your commit (green check or red cross on GitHub). Red: open the run,
      read the Summary (it lists failed checks) and look at the `smoke-shots` screenshots.

**Open ideas for graphics** (not started; pick one and note it under *In progress*):
- Painted miniatures for minor NPCs that still use a plain fallback figure (e.g. some Ashenford townsfolk).
- Location backgrounds for dialogue windows.
- Frame-by-frame sprite animation for the main characters (would need new art sheets).
