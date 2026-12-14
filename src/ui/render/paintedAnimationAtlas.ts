import {
  fullPaintedMotion, hasPaintedAnimation, PAINTED_ANIMATION_LAYOUT, samplePaintedAnimation,
  type PaintedAnimationBody, type PaintedAnimationInput, type PaintedAnimationSample,
} from './paintedAnimation';
import { measurePaintedGutters } from './paintedAnimationGutters';

export interface PaintedAtlasFrame {
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  /** Source-pixel foot origin, independent of how wide/tall the surrounding gutter is. */
  readonly originX: number; readonly originY: number;
  readonly valid: boolean;
}
export interface PaintedAtlasMetrics {
  readonly frames: readonly PaintedAtlasFrame[];
  /** One source-pixel scale for all 48 poses, including weapon follow-through. */
  readonly bodyPixels: number;
  /** Diagnostic fraction of the nominal cell height; never a per-frame scale. */
  readonly bodyFraction: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly rowBaselines: readonly number[];
}
interface Atlas {
  readonly body: PaintedAnimationBody;
  readonly image: HTMLImageElement;
  metrics?: PaintedAtlasMetrics;
  ready: boolean;
  touched: number;
}

export const MAX_PAINTED_ANIMATION_ATLASES = 8;
const HOT_ATLAS_MS = 1500;
const atlases = new Map<PaintedAnimationBody, Atlas>();
// Only the eighteen manifest IDs can enter this set. A failed network/decode is
// not retried on every draw; the connected rig remains available for the session.
const failed = new Set<PaintedAnimationBody>();
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const median = (values: number[], fallback: number): number => {
  if (!values.length) return fallback;
  values.sort((a, b) => a - b);
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
};
const cacheTime = (): number => typeof performance !== 'undefined' ? performance.now() : 0;

/**
 * Load-time sprite metadata only. Real transparent gutters may differ from the
 * nominal equal grid, so each crop uses the measured boundaries. All crops keep
 * the same source-pixel scale and horizontal foot origin. One measured baseline
 * per authored row removes sheet padding without stretching a crouch or swing.
 */
export function measurePaintedAtlas(width: number, height: number, pixels?: Uint8ClampedArray): PaintedAtlasMetrics | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 128 || height < 96) return null;
  if (pixels && pixels.length !== width * height * 4) return null;
  const { columns, rows, anchorX, anchorY } = PAINTED_ANIMATION_LAYOUT;
  const cellW = width / columns, cellH = height / rows;
  const gutters = pixels ? measurePaintedGutters(width, height, pixels) : null;
  if (pixels && !gutters) return null;
  const crops: Omit<PaintedAtlasFrame, 'originX' | 'originY'>[] = [], heights: number[] = [], centers: number[] = [];
  const baselines = Array.from({ length: rows }, () => [] as number[]);
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const left = gutters?.columns[row][col] ?? col * cellW;
    const right = gutters?.columns[row][col + 1] ?? (col + 1) * cellW;
    const upper = gutters?.rows[row] ?? row * cellH, lower = gutters?.rows[row + 1] ?? (row + 1) * cellH;
    // Both sides of an internal crop edge lie in the same transparent gutter.
    const x = left + .5, y = upper + .5, w = right - left - 1, h = lower - upper - 1;
    let top = Math.ceil(y + h), bottom = Math.floor(y), count = 0;
    if (pixels) for (let py = Math.ceil(y); py < y + h; py++) for (let px = Math.ceil(x); px < x + w; px++) {
      if (pixels[(py * width + px) * 4 + 3] > 48) { top = Math.min(top, py); bottom = Math.max(bottom, py); count++; }
    }
    const valid = !pixels || (count > 12 && bottom > top && count < w * h * .94);
    crops.push({ x, y, w, h, valid });
    if (pixels && valid) baselines[row].push(bottom + 1);
    // Walking contacts set the shared standing height. Raised weapons/hands in
    // attack/cast rows may extend further without shrinking the whole character.
    if (pixels && valid && row < 2) {
      heights.push(bottom - top + 1);
      let total = 0, weightedX = 0;
      const band = top + (bottom - top) * .82;
      const nominalX = col * cellW + .5, nominalW = cellW - 1;
      // The *nominal* centre band is stable when a weapon makes a crop wider.
      // Disregard a long staff beside the body when locating its foot origin.
      for (let py = Math.ceil(band); py <= bottom; py++) for (let px = Math.ceil(nominalX + nominalW * .23); px < nominalX + nominalW * .77; px++) {
        const alpha = pixels[(py * width + px) * 4 + 3];
        if (alpha > 96) { total += alpha; weightedX += (px + .5 - nominalX) * alpha; }
      }
      if (total) centers.push(clamp(weightedX / total / nominalW, .30, .70));
    }
  }
  if (!crops.some(frame => frame.valid)) return null;
  const bodyPixels = median(heights, .74 * (cellH - 1)), footX = median(centers, anchorX);
  const rowBaselines = baselines.map((values, row) => median(values, row * cellH + .5 + anchorY * (cellH - 1)));
  const frames = crops.map((frame, i) => Object.freeze({ ...frame,
    originX: i % columns * cellW + .5 + footX * (cellW - 1), originY: rowBaselines[Math.floor(i / columns)],
  }));
  return Object.freeze({ frames: Object.freeze(frames), bodyPixels, bodyFraction: bodyPixels / (cellH - 1),
    anchorX: footX, anchorY: median(rowBaselines.slice(0, 2).map((value, row) => (value - row * cellH - .5) / (cellH - 1)), anchorY),
    rowBaselines: Object.freeze(rowBaselines) });
}

function readMetrics(image: HTMLImageElement): PaintedAtlasMetrics | null {
  let pixels: Uint8ClampedArray | undefined;
  try {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) { ctx.drawImage(image, 0, 0); pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data; }
      canvas.width = canvas.height = 0;
      if (!pixels) return null;
    }
  } catch { return null; /* Keep the rig if this host cannot establish safe source boundaries. */ }
  return measurePaintedAtlas(image.naturalWidth, image.naturalHeight, pixels);
}

function atlasFor(body: PaintedAnimationBody): Atlas | null {
  if (failed.has(body) || typeof Image === 'undefined') return null;
  const now = cacheTime();
  let atlas = atlases.get(body);
  if (!atlas) {
    if (atlases.size >= MAX_PAINTED_ANIMATION_ATLASES) {
      let oldest: Atlas | undefined;
      for (const candidate of atlases.values()) {
        // Never evict a pending load or a body still on screen. If nine distinct
        // active bodies compete, the ninth uses its rig instead of thrashing all
        // eight loaded sheets between painted and fallback art every frame.
        if (candidate.ready && now - candidate.touched > HOT_ATLAS_MS && (!oldest || candidate.touched < oldest.touched)) oldest = candidate;
      }
      if (!oldest) return null;
      oldest.image.onload = oldest.image.onerror = null;
      atlases.delete(oldest.body);
    }
    const image = new Image();
    atlas = { body, image, ready: false, touched: now }; atlases.set(body, atlas);
    const entry = atlas;
    image.decoding = 'async';
    const reject = (): void => {
      if (atlases.get(body) !== entry) return;
      failed.add(body); atlases.delete(body); image.onload = image.onerror = null;
    };
    const accept = (): void => {
      if (atlases.get(body) !== entry || entry.ready) return;
      const metrics = readMetrics(image);
      if (!metrics) { reject(); return; }
      entry.metrics = metrics; entry.ready = true;
    };
    image.onload = accept; image.onerror = reject;
    if (image.dataset) {
      image.dataset.coaPaintedBody = body;
      image.dataset.coaPaintedLayout = '8x6';
    }
    image.src = `${import.meta.env.BASE_URL}art/animation/${body}.webp`;
    if (image.complete && image.naturalWidth > 0) accept();
  }
  atlas.touched = now;
  return atlas.ready ? atlas : null;
}

/** Review metadata only: querying it does not fetch, retain or advance anything. */
export function paintedAnimationStatus(body: string): 'unsupported' | 'idle' | 'loading' | 'ready' | 'failed' {
  if (!hasPaintedAnimation(body)) return 'unsupported';
  if (failed.has(body)) return 'failed';
  const atlas = atlases.get(body);
  return atlas ? atlas.ready ? 'ready' : 'loading' : 'idle';
}

/** Warm only a body that the renderer is actually drawing; never preload the roster. */
export function preparePaintedAnimation(body: string, motion?: boolean | number): void {
  if (fullPaintedMotion(motion) && hasPaintedAnimation(body)) atlasFor(body);
}

function frameMetadata(source: HTMLImageElement, body: PaintedAnimationBody, direction: number, sample: PaintedAnimationSample): void {
  if (!source.dataset) return;
  // The smoke/review probe can inspect the *actual drawImage source*. These
  // attributes do not claim a painted frame when the fallback rig was rendered.
  source.dataset.coaPaintedBody = body;
  source.dataset.coaPaintedLayout = '8x6';
  source.dataset.coaPaintedDirection = String(direction);
  source.dataset.coaPaintedAction = sample.kind;
  source.dataset.coaPaintedFrames = sample.frames.map(frame => frame.row).join(',');
  source.dataset.coaPaintedWeights = sample.frames.map(frame => frame.weight.toFixed(5)).join(',');
  source.dataset.coaPaintedNeutral = sample.neutral.toFixed(5);
}

function drawFrame(ctx: CanvasRenderingContext2D, atlas: Atlas, frame: PaintedAtlasFrame, height: number): void {
  // Crop dimensions only expose more/less transparent padding. They never enter
  // the scale: a wide extended weapon cannot shrink the body beneath it.
  const scale = height / atlas.metrics!.bodyPixels;
  ctx.drawImage(atlas.image, frame.x, frame.y, frame.w, frame.h,
    (frame.x - frame.originX) * scale, (frame.y - frame.originY) * scale, frame.w * scale, frame.h * scale);
}

/**
 * One crisp source drawing at the actor's foot origin. Continuous placement is
 * already provided by the unchanged screen pose; full silhouettes never alpha
 * crossfade. The existing body-only smoke capture sees the real image and crop.
 * Returns false for unavailable art/settings; callers keep their connected rig.
 */
export function drawPaintedAnimation(
  ctx: CanvasRenderingContext2D, height: number, body: string, direction: number, input: PaintedAnimationInput,
  drawNeutral: (ctx: CanvasRenderingContext2D, height: number) => void,
): boolean {
  if (!Number.isFinite(height) || height <= 0 || !Number.isInteger(direction) || direction < 0 || direction >= 8 || !hasPaintedAnimation(body)) return false;
  if (!fullPaintedMotion(input.motion)) return false;
  const atlas = atlasFor(body);
  const sample = samplePaintedAnimation(input);
  if (!sample) return false;
  if (!atlas) return false;
  const selected = sample.frames[0];
  if (!selected) { drawNeutral(ctx, height); return true; }
  const frame = atlas.metrics!.frames[selected.row * 8 + direction];
  if (!frame?.valid) return false;
  frameMetadata(atlas.image, body, direction, sample);
  drawFrame(ctx, atlas, frame, height);
  return true;
}
