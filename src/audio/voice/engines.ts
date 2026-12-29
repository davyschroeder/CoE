/**
 * The two speech engines, run inside the voice worker (see worker.ts) so the game never stutters
 * while a sentence is being made. Both use ONNX Runtime Web on the CPU (WebAssembly).
 */
import * as ort from 'onnxruntime-web/wasm';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import phonemizerWasmUrl from './vendor/piper_phonemize.wasm?url';
import phonemizerDataUrl from './vendor/piper_phonemize.data?url';
import { createPiperPhonemize } from './vendor/piper_phonemize.js';
import { fetchBytes, fetchJson, type Progress } from './fetchCache';
import { PIPER_VCTK, SUPERTONIC_FILES, SUPERTONIC_SIZES, SUPERTONIC_STEPS } from './models';
import { supertonicText } from './script';

export interface Pcm { pcm: Float32Array; sampleRate: number }

const ORT_WASM_SIZE = 14_848_852;
let ortReady: Promise<void> | null = null;
/** Load the ONNX Runtime WebAssembly once (through the voice cache) and configure it. */
function setupOrt(onProgress?: Progress): Promise<void> {
  ortReady ??= fetchBytes(ortWasmUrl, onProgress, ORT_WASM_SIZE).then((bytes) => {
    ort.env.wasm.wasmBinary = bytes;
    ort.env.wasm.wasmPaths = { wasm: ortWasmUrl };
    const isolated = (globalThis as any).crossOriginIsolated === true;
    ort.env.wasm.numThreads = isolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    ort.env.logLevel = 'error';
  });
  return ortReady;
}

const SESSION_OPTS: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };

async function session(url: string, onProgress?: Progress, expected = 0): Promise<ort.InferenceSession> {
  const bytes = await fetchBytes(url, onProgress, expected);
  return ort.InferenceSession.create(bytes, SESSION_OPTS);
}

/** Adds up the progress of several downloads into one fraction. */
export class ProgressSum {
  private parts = new Map<string, [number, number]>();
  constructor(private report: (loaded: number, total: number) => void, expected: Record<string, number>) {
    for (const [k, v] of Object.entries(expected)) this.parts.set(k, [0, v]);
  }
  for(key: string): Progress {
    return (loaded, total) => {
      this.parts.set(key, [loaded, Math.max(total, this.parts.get(key)?.[1] ?? 0)]);
      let l = 0; let t = 0;
      for (const [a, b] of this.parts.values()) { l += a; t += b; }
      this.report(l, t);
    };
  }
}

// ───────────────────────────── Supertonic 2 ─────────────────────────────

interface StyleJson { style_ttl: { data: unknown; dims: number[] }; style_dp: { data: unknown; dims: number[] } }
interface SupertonicCfg { ae: { sample_rate: number; base_chunk_size: number }; ttl: { latent_dim: number; chunk_compress_factor: number } }

export class Supertonic {
  private styles = new Map<string, { ttl: ort.Tensor; dp: ort.Tensor }>();
  private constructor(
    private cfg: SupertonicCfg, private indexer: number[],
    private dp: ort.InferenceSession, private enc: ort.InferenceSession,
    private est: ort.InferenceSession, private voc: ort.InferenceSession,
  ) {}

  static async load(report: (loaded: number, total: number) => void): Promise<Supertonic> {
    const p = new ProgressSum(report, { ...SUPERTONIC_SIZES, runtime: ORT_WASM_SIZE });
    await setupOrt(p.for('runtime'));
    const cfg = await fetchJson<SupertonicCfg>(SUPERTONIC_FILES.config);
    const indexer = await fetchJson<number[]>(SUPERTONIC_FILES.indexer, p.for('other'));
    // One at a time keeps the memory peak down on phones.
    const dp = await session(SUPERTONIC_FILES.durationPredictor, p.for('durationPredictor'), SUPERTONIC_SIZES.durationPredictor);
    const enc = await session(SUPERTONIC_FILES.textEncoder, p.for('textEncoder'), SUPERTONIC_SIZES.textEncoder);
    const est = await session(SUPERTONIC_FILES.vectorEstimator, p.for('vectorEstimator'), SUPERTONIC_SIZES.vectorEstimator);
    const voc = await session(SUPERTONIC_FILES.vocoder, p.for('vocoder'), SUPERTONIC_SIZES.vocoder);
    return new Supertonic(cfg, indexer, dp, enc, est, voc);
  }

  /** `id` is a voice ("M2") or a blend of two ("M2+M5@0.5": half way from M2 to M5). */
  private async style(id: string): Promise<{ ttl: ort.Tensor; dp: ort.Tensor }> {
    const have = this.styles.get(id);
    if (have) return have;
    const blend = /^(\w+)\+(\w+)@([\d.]+)$/.exec(id);
    if (blend) {
      const [a, b] = await Promise.all([this.style(blend[1]), this.style(blend[2])]);
      const w = Number(blend[3]);
      const mix = (x: ort.Tensor, y: ort.Tensor) => {
        const p = x.data as Float32Array, q = y.data as Float32Array, out = new Float32Array(p.length);
        for (let i = 0; i < p.length; i++) out[i] = p[i] * (1 - w) + q[i] * w;
        return new ort.Tensor('float32', out, x.dims);
      };
      const s = { ttl: mix(a.ttl, b.ttl), dp: mix(a.dp, b.dp) };
      this.styles.set(id, s);
      return s;
    }
    const j = await fetchJson<StyleJson>(SUPERTONIC_FILES.style(id));
    const flat = (d: unknown) => Float32Array.from((d as number[]).flat(Infinity as 1) as number[]);
    const s = { ttl: new ort.Tensor('float32', flat(j.style_ttl.data), j.style_ttl.dims), dp: new ort.Tensor('float32', flat(j.style_dp.data), j.style_dp.dims) };
    this.styles.set(id, s);
    return s;
  }

  async synth(text: string, styleId: string, speed = 1, steps = SUPERTONIC_STEPS): Promise<Pcm> {
    const style = await this.style(styleId);
    const prepared = `<en>${supertonicText(text)}</en>`;
    const chars = Array.from(prepared);
    const ids = new BigInt64Array(chars.length);
    chars.forEach((c, i) => { const v = this.indexer[c.codePointAt(0)!]; ids[i] = BigInt(v === undefined || v < 0 ? 0 : v); });
    const n = chars.length;
    const textIds = new ort.Tensor('int64', ids, [1, n]);
    const textMask = new ort.Tensor('float32', new Float32Array(n).fill(1), [1, 1, n]);

    const dpOut = await this.dp.run({ text_ids: textIds, style_dp: style.dp, text_mask: textMask });
    const duration = (dpOut.duration.data as Float32Array)[0] / (1.05 * speed);
    const encOut = await this.enc.run({ text_ids: textIds, style_ttl: style.ttl, text_mask: textMask });

    const sr = this.cfg.ae.sample_rate;
    const chunk = this.cfg.ae.base_chunk_size * this.cfg.ttl.chunk_compress_factor;
    const dim = this.cfg.ttl.latent_dim * this.cfg.ttl.chunk_compress_factor;
    const wavLen = Math.floor(duration * sr);
    const len = Math.max(1, Math.ceil(wavLen / chunk));
    let latent: Float32Array = new Float32Array(dim * len);
    for (let i = 0; i < latent.length; i++) latent[i] = gaussian();
    const latentMask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]);
    const total = new ort.Tensor('float32', new Float32Array([steps]), [1]);
    for (let step = 0; step < steps; step++) {
      const out = await this.est.run({
        noisy_latent: new ort.Tensor('float32', latent, [1, dim, len]), text_emb: encOut.text_emb, style_ttl: style.ttl,
        text_mask: textMask, latent_mask: latentMask, total_step: total, current_step: new ort.Tensor('float32', new Float32Array([step]), [1]),
      });
      latent = out.denoised_latent.data as Float32Array;
    }
    const voc = await this.voc.run({ latent: new ort.Tensor('float32', latent, [1, dim, len]) });
    const wav = voc.wav_tts.data as Float32Array;
    return { pcm: wav.slice(0, Math.min(wav.length, wavLen)), sampleRate: sr };
  }
}

function gaussian(): number {
  const u = Math.random() || 1e-9;
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

// ───────────────────────────── Piper (VCTK) ─────────────────────────────

interface PiperCfg { espeak: { voice: string }; inference: { noise_scale: number; length_scale: number; noise_w: number }; speaker_id_map: Record<string, number>; audio: { sample_rate: number } }

export class Piper {
  private constructor(private cfg: PiperCfg, private model: ort.InferenceSession, private wasm: Uint8Array, private data: Uint8Array) {}

  static async load(report: (loaded: number, total: number) => void): Promise<Piper> {
    const p = new ProgressSum(report, { runtime: ORT_WASM_SIZE, phon: 1_547_148, model: PIPER_VCTK.size });
    await setupOrt(p.for('runtime'));
    const wasm = await fetchBytes(phonemizerWasmUrl, p.for('phon'));
    const data = await fetchBytes(phonemizerDataUrl);
    const cfg = await fetchJson<PiperCfg>(PIPER_VCTK.config);
    const model = await session(PIPER_VCTK.model, p.for('model'), PIPER_VCTK.size);
    return new Piper(cfg, model, wasm, data);
  }

  speakers(): string[] { return Object.keys(this.cfg.speaker_id_map); }

  /** espeak-ng phonemes → Piper phoneme ids (a fresh tiny WebAssembly instance per call; it exits after main()). */
  private phonemeIds(text: string): Promise<number[]> {
    return new Promise((resolve, reject) => {
      let done = false;
      createPiperPhonemize({
        print: (line: string) => { if (done) return; try { done = true; resolve(JSON.parse(line).phoneme_ids); } catch (e) { reject(e); } },
        printErr: (msg: string) => { if (!done && /error/i.test(msg)) { done = true; reject(new Error(msg)); } },
        wasmBinary: this.wasm,
        getPreloadedPackage: () => this.data.buffer,
        locateFile: (f: string) => f,
      }).then((mod: any) => {
        try { mod.callMain(['-l', this.cfg.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']); } catch { /* exit() after main */ }
        if (!done) { done = true; reject(new Error('Phonemizer gave no output')); }
      }, reject);
    });
  }

  async synth(text: string, speaker: string, length = 1): Promise<Pcm> {
    const ids = await this.phonemeIds(text.trim());
    const sid = this.cfg.speaker_id_map[speaker] ?? 0;
    const inf = this.cfg.inference;
    const out = await this.model.run({
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale * length, inf.noise_w]), [3]),
      sid: new ort.Tensor('int64', BigInt64Array.from([BigInt(sid)]), [1]),
    });
    return { pcm: out.output.data as Float32Array, sampleRate: this.cfg.audio.sample_rate };
  }
}
