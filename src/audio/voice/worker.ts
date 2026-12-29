/// <reference lib="webworker" />
/**
 * Voice worker: loads the speech engines and turns text into audio off the main thread.
 * Requests are handled one at a time; requests older than a `cancel` are skipped.
 */
import { styleId } from './cast';
import { Piper, Supertonic, type Pcm } from './engines';
import type { VoiceSpec } from './cast';

export type ToWorker =
  | { t: 'load'; engine: 'piper' | 'supertonic' }
  | { t: 'synth'; id: number; text: string; voice: VoiceSpec }
  | { t: 'cancel'; before: number };
export type FromWorker =
  | { t: 'progress'; engine: 'piper' | 'supertonic'; loaded: number; total: number }
  | { t: 'ready'; engine: 'piper' | 'supertonic' }
  | { t: 'error'; engine?: 'piper' | 'supertonic'; id?: number; message: string }
  | { t: 'pcm'; id: number; pcm: Float32Array; sampleRate: number; ms: number };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: FromWorker, transfer: Transferable[] = []) => scope.postMessage(m, transfer);

let piper: Promise<Piper> | null = null;
let supertonic: Promise<Supertonic> | null = null;
let cancelledBefore = 0;
let chain: Promise<void> = Promise.resolve();

function load(engine: 'piper' | 'supertonic'): Promise<Piper | Supertonic> {
  const report = (loaded: number, total: number) => post({ t: 'progress', engine, loaded, total });
  const fail = (e: any) => { if (engine === 'piper') piper = null; else supertonic = null; post({ t: 'error', engine, message: String(e?.message ?? e) }); throw e; };
  if (engine === 'piper') {
    piper ??= Piper.load(report).then((x) => { post({ t: 'ready', engine }); return x; }, fail);
    return piper;
  }
  supertonic ??= Supertonic.load(report).then((x) => { post({ t: 'ready', engine }); return x; }, fail);
  return supertonic;
}

async function synth(id: number, text: string, voice: VoiceSpec): Promise<void> {
  if (id < cancelledBefore) return;
  const started = performance.now();
  let out: Pcm;
  if (voice.engine === 'supertonic') out = await (await load('supertonic') as Supertonic).synth(text, styleId(voice), voice.speed ?? 1);
  else out = await (await load('piper') as Piper).synth(text, voice.speaker, voice.length ?? 1);
  const pcm = out.pcm.slice();
  post({ t: 'pcm', id, pcm, sampleRate: out.sampleRate, ms: performance.now() - started }, [pcm.buffer]);
}

scope.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.t === 'load') { void load(m.engine).catch(() => undefined); return; }
  if (m.t === 'cancel') { cancelledBefore = Math.max(cancelledBefore, m.before); return; }
  chain = chain.then(() => synth(m.id, m.text, m.voice)).catch((err) => post({ t: 'error', id: m.id, message: String(err?.message ?? err) }));
};
