/**
 * Voice acting: speaks dialogue, narration and companion lines with the cast in cast.ts.
 *
 * Nothing is downloaded until the player chooses a voice mode. The engines then load in a worker
 * (from Hugging Face, cached by the browser). In full mode the Piper voices fill in until
 * Supertonic has finished loading. Only one passage plays at a time: speaking again, or
 * stopSpeech(), cancels what was playing.
 */
import { settings } from '../../core/settings';
import { duckMusic } from '../audio';
import { COMPANION_BY_ID } from '../../data/companions';
import { NPC_BY_ID } from '../../data/npcs';
import { voiceFor, type VoiceMode, type VoiceSpec } from './cast';
import { splitLine, chunkSentences } from './script';
import { clearVoiceCache } from './fetchCache';
import { VOICES_AVAILABLE } from './models';
import type { FromWorker, ToWorker } from './worker';

export interface Line { speaker: string; text: string }
export type EngineName = 'piper' | 'supertonic';
export interface EngineState { state: 'idle' | 'loading' | 'ready' | 'error'; loaded: number; total: number; message?: string }
export type VoiceStatus = Record<EngineName, EngineState>;

const status: VoiceStatus = {
  piper: { state: 'idle', loaded: 0, total: 0 },
  supertonic: { state: 'idle', loaded: 0, total: 0 },
};
const listeners = new Set<(s: VoiceStatus) => void>();
const emit = () => { for (const l of listeners) l(status); };

export function onVoiceStatus(cb: (s: VoiceStatus) => void): () => void { listeners.add(cb); cb(status); return () => listeners.delete(cb); }
export function voiceStatus(): VoiceStatus { return status; }

/** The chosen mode, or null when voices are off or not chosen yet. */
export function voiceMode(): VoiceMode | null {
  if (!VOICES_AVAILABLE) return null;
  const v = settings().voices;
  return v === 'light' || v === 'full' ? v : null;
}

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (p: { pcm: Float32Array; sampleRate: number }) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch { return null; }
  worker.onmessage = (e: MessageEvent<FromWorker>) => {
    const m = e.data;
    if (m.t === 'progress') { status[m.engine] = { state: 'loading', loaded: m.loaded, total: m.total }; emit(); }
    else if (m.t === 'ready') { status[m.engine] = { ...status[m.engine], state: 'ready', loaded: status[m.engine].total }; emit(); }
    else if (m.t === 'error' && m.engine && m.id === undefined) { status[m.engine] = { ...status[m.engine], state: 'error', message: m.message }; emit(); }
    else if (m.t === 'error' && m.id !== undefined) { waiting.get(m.id)?.reject(new Error(m.message)); waiting.delete(m.id); }
    else if (m.t === 'pcm') {
      const log = (globalThis as any).__coeVoiceLog as unknown[] | undefined;
      if (Array.isArray(log)) log.push({ id: m.id, sampleRate: m.sampleRate, ms: m.ms, pcm: m.pcm });
      waiting.get(m.id)?.resolve(m); waiting.delete(m.id);
    }
  };
  worker.onerror = () => {
    for (const e of ['piper', 'supertonic'] as EngineName[]) if (status[e].state === 'loading') status[e] = { ...status[e], state: 'error', message: 'The voice engine stopped.' };
    emit();
  };
  return worker;
}

const send = (m: ToWorker) => getWorker()?.postMessage(m);

function load(engine: EngineName): void {
  if (status[engine].state === 'loading' || status[engine].state === 'ready') return;
  if (!getWorker()) { status[engine] = { state: 'error', loaded: 0, total: 0, message: 'This browser cannot run the voices.' }; emit(); return; }
  status[engine] = { state: 'loading', loaded: 0, total: 0 };
  emit();
  send({ t: 'load', engine });
}

/** Start downloading what the chosen mode needs (Piper first: it is small and voices everyone). */
export function prepareVoices(): void {
  const mode = voiceMode();
  if (!mode) return;
  load('piper');
  if (mode === 'full') load('supertonic');
}

// ───────────────────────────── playback ─────────────────────────────

let audioCtx: AudioContext | null = null;
let gain: GainNode | null = null;
let source: AudioBufferSourceNode | null = null;
let generation = 0;

function ctx(): AudioContext | null {
  if (!audioCtx) {
    const AC = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC() as AudioContext;
    gain = audioCtx.createGain();
    gain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  applySpeechVolume();
  return audioCtx;
}

export function applySpeechVolume(): void {
  if (gain) gain.gain.value = Math.max(0, Math.min(1, settings().voiceVolume)) * 1.1;
  if (settings().voiceVolume <= 0) stopSpeech();
}

function play(pcm: Float32Array, sampleRate: number, rate: number, gen: number): Promise<void> {
  return new Promise((resolve) => {
    const c = ctx();
    if (!c || !gain || gen !== generation) { resolve(); return; }
    const buf = c.createBuffer(1, pcm.length, sampleRate);
    buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.connect(gain);
    src.onended = () => { if (source === src) source = null; resolve(); };
    source = src;
    src.start();
  });
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Words that open a stage direction about a speaker: their names, minus titles and filler words. */
const NOT_NAMES = new Set(['the', 'a', 'an', 'old', 'other', 'voice', 'echo', 'young', 'woman', 'with', 'lantern', 'of', 'high']);
function namesOf(speaker: string): string[] {
  const name = speaker.startsWith('comp:') ? COMPANION_BY_ID[speaker.slice(5)]?.name : NPC_BY_ID[speaker]?.name;
  return (name ?? '').split(/[\s-]+/).filter((w) => w && !NOT_NAMES.has(w.toLowerCase()));
}

interface Piece { voice: VoiceSpec; text: string; role: string }

/** The spoken pieces of some lines, with a voice each. Exported for tests. */
export function piecesFor(lines: Line[], mode: VoiceMode, supertonicReady: boolean): Piece[] {
  const out: Piece[] = [];
  for (const line of lines) {
    for (const part of splitLine(line.speaker, line.text, 'dm', namesOf(line.speaker))) {
      let voice = voiceFor(part.role, mode);
      if (voice.engine === 'supertonic' && !supertonicReady) voice = voiceFor(part.role, 'light');
      for (const text of chunkSentences(part.text)) out.push({ voice, text, role: part.role });
    }
  }
  return out;
}

/** Speak these lines in order, replacing whatever was being spoken. */
export function speak(lines: Line[]): void {
  stopSpeech();
  const mode = voiceMode();
  if (!mode || settings().voiceVolume <= 0) return;
  const pieces = piecesFor(lines.filter((l) => l.text.trim()), mode, status.supertonic.state === 'ready');
  if (!pieces.length) return;
  prepareVoices();
  if (!getWorker() || !ctx()) return;
  const gen = generation;
  void run(pieces, gen);
}

function request(p: Piece): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    send({ t: 'synth', id, text: p.text, voice: p.voice });
  });
}

async function run(pieces: Piece[], gen: number): Promise<void> {
  duckMusic(true);
  try {
    // Ask for two pieces ahead, so the next sentence is ready when the current one ends.
    const made = pieces.map(() => null as Promise<{ pcm: Float32Array; sampleRate: number }> | null);
    const ask = (i: number) => { if (i < pieces.length && !made[i]) { made[i] = request(pieces[i]); made[i]!.catch(() => undefined); } };
    ask(0); ask(1);
    for (let i = 0; i < pieces.length; i++) {
      ask(i + 1); ask(i + 2);
      let out: { pcm: Float32Array; sampleRate: number };
      try { out = await made[i]!; } catch { continue; }
      if (gen !== generation) return;
      await play(out.pcm, out.sampleRate, pieces[i].voice.rate ?? 1, gen);
      if (gen !== generation) return;
      const next = pieces[i + 1];
      if (next) await pause(next.role !== pieces[i].role ? 260 : 90);
    }
  } finally {
    if (gen === generation) duckMusic(false);
  }
}

export function stopSpeech(): void {
  generation++;
  if (source) { try { source.onended = null; source.stop(); } catch { /* already stopped */ } source = null; }
  if (worker) send({ t: 'cancel', before: nextId });
  for (const [id, w] of waiting) { w.reject(new Error('cancelled')); waiting.delete(id); }
  duckMusic(false);
}

/** Delete the downloaded voices; they download again the next time they are needed. */
export async function forgetVoices(): Promise<void> {
  stopSpeech();
  worker?.terminate(); worker = null;
  status.piper = { state: 'idle', loaded: 0, total: 0 };
  status.supertonic = { state: 'idle', loaded: 0, total: 0 };
  emit();
  await clearVoiceCache();
}
