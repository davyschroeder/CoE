# Voice acting (v0.4.9)

The Dungeon Master, the story narrator and every character speak, in English, with two open
text-to-speech engines that run **in the player's browser**. The voice models are not part of the game
or the website: the browser downloads them from Hugging Face the first time voices are switched on and
keeps them in Cache Storage (`coe-voices-v1`), so later sessions start straight away.

| Mode | Engines | First download |
|---|---|---|
| **Full** (★ on laptops) | Supertonic 2 for the Dungeon Master, nine companions and every NPC; Piper for the narrator and Korr | about 360 MB |
| **Light** (★ on phones) | Piper for everyone | about 93 MB |
| Off | — | nothing |

The first dialogue asks once (Full / Light / No voices); Settings → Audio changes it, tests it, sets
the volume and deletes the downloaded voices. In Full mode Piper speaks until Supertonic has loaded.

## Cast (`src/audio/voice/cast.ts`)

- **Dungeon Master:** Supertonic M5 "Daniel" (warm storyteller); Light: Piper VCTK p254.
- **Story narrator** (arrival in a new place, epilogues): Piper VCTK p225, calm Southern English.
- **Companions**, Supertonic: Vaelis M2 (deep, composed), Kael M1 (lively), Varek M3 (polished),
  Orren M4 (soft, friendly), Brakka F1 (low, steady), Nima F2 (bright, playful), Tessa F3 (clear),
  Seris F4 (crisp, confident), Ilyra F5 (kind, gentle). Korr: Piper p237 (Fife), pitched down.
  Light mode gives each companion their own VCTK speaker of the same gender.
- **NPCs, Full mode:** each one has their own blend of two Supertonic voices of their gender
  (`NPC_FULL`; e.g. Old Hob is half M2 "deep", half M5 "warm", slowed and a little lower). A style
  between two voices is a new voice that sounds just as natural; no blend is used twice.
- **NPCs, Light mode:** each one has their own VCTK speaker (British, Irish, Scottish, Welsh and other
  English accents), chosen by gender, age and character.
- Children are pitched up; the wyrm, the sentinel and the Bellwarden are pitched down and slowed.
- The game never uses the browser's own speech: every line is Supertonic or Piper.

Who says what (`src/audio/voice/script.ts`): in a character's line, the quoted words are spoken by the
character and the stage directions around them by the Dungeon Master, like an audiobook. Companion
interjections, opinions, votes and refusals are voiced too; combat openings by the Dungeon Master.

## How it runs

- `src/audio/voice/index.ts` cuts text into sentences, asks the worker for audio two sentences ahead and
  plays it with Web Audio (music is ducked). Moving on in a dialogue cancels what was playing.
- `src/audio/voice/worker.ts` + `engines.ts`: ONNX Runtime Web (WebAssembly, CPU) in a worker, so the game
  does not stutter. Supertonic: duration predictor, text encoder, 5 flow-matching steps, vocoder.
  Piper: espeak-ng phonemes (`vendor/piper_phonemize.*`, English data only, 1.5 MB, rebuilt with
  `tools/voice/slim-phonemizer.py`) and the VCTK model.
- Model revisions are pinned in `src/audio/voice/models.ts`.
- Measured in headless Chromium (one CPU thread): Piper 0.7 s for 3 s of speech, Supertonic 1.4 s for
  3.9 s; the first sentence arrives about 5 s after switching voices on (models already cached locally).
  Whisper transcribed the browser output: Supertonic word for word, Piper with one word misheard ("lines" for "lanterns").

## Licences

Supertonic 2 by Supertone, OpenRAIL-M. Piper by Rhasspy, MIT; VCTK voice CC BY 4.0 (CSTR, University of
Edinburgh). ONNX Runtime Web, MIT. Piper phonemizer WebAssembly from `@diffusionstudio/piper-wasm`, MIT
(it contains espeak-ng, GPL-3.0, shipped as its own WebAssembly file; source at github.com/espeak-ng/espeak-ng). Credits are shown under Settings → Audio.

## The ElevenLabs intro (parked)

The recorded intro (`prologue-arrival.mp3`, voice Darren) is parked in `assets-archive/narration/`.
To bring it back: move it to `public/audio/narration/` and restore its line in `src/data/narration.ts`
(the line is in the comment there). A node with a recording is not also read by the voice acting.
