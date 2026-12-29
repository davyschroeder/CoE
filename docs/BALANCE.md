# Balance and progression (v0.4.11)

Fights are tuned to the level a party normally has when it reaches them, on Adventurer, with the AI
playing both sides. `tests/progression.test.ts` guards this; `tests/balance.report.test.ts` prints the
full picture (it is skipped in the normal run):

```
BALANCE=1 npx vitest run tests/balance.report.test.ts                      # every fight, levels 1–3
BALANCE=1 LEVELS=2,3 ENC=enc_bellwarden npx vitest run tests/balance.report.test.ts
BALANCE=1 HEAL=1 LEVELS=2 SEQ=enc_mill,enc_well,enc_shop ENC=none npx vitest run tests/balance.report.test.ts
BALANCE=1 npx vitest run tests/prologue.e2e.test.ts                         # level and XP at each fight
```

## What was wrong (Davy found the first fights too hard)

| | Before | After |
|---|---|---|
| Fog-night rescues (mill, well, shop) in a row | level 1, 10–23% got through all three | level 2 and a breather after each: 97% |
| Bellwarden | reached at level 2: 17% | reached at level 3, 8d10+16 HP: 79% (Storyteller 100%) |
| The Seeker right after | level 2–3, two wardens: 6–61%, a loss ended the game | level 3, one warden: 96%; a loss is not game over |

## Changes

- **XP:** the bell at midnight is a milestone of 300 XP (`mq_bell` stage `midnight`), so every party is
  level 2 for the fog night; the route then reaches the Bellwarden at level 3.
- **Level-ups:** companions level up by themselves (Settings → Gameplay → "Companion level-ups" for by
  hand); the player is asked once per level as soon as they are back in the world. Before, all four had to
  be levelled by hand on the Character sheet, after a 5-second toast.
- **Breathers:** after each fog-night rescue fight and after the Bellwarden, the party recovers half its
  health (`heal half`), told in the story.
- **The Seeker:** one Conclave warden instead of two; `nonlethal`, and a defeat continues the story as
  "escaped" (the Heart will not leave the bearer's hand).

The AI plays the player's character too and knows every trick (echoes take half damage from weapons,
double from radiant; the Bellwarden's pillars), so a person usually finds a fight harder than measured.
