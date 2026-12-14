export interface PaintedAtlasGutters {
  /** Seven boundaries describe the six authored pose rows, in their original order. */
  readonly rows: readonly number[];
  /** Each original row has its own nine boundaries for the eight compass views. */
  readonly columns: readonly (readonly number[])[];
}

const ALPHA_THRESHOLD = 48;
const SEARCH_FRACTION = .20;

/** Choose an actually empty band near a nominal boundary, with a pixel on either side. */
function emptyBoundary(profile: Uint32Array, nominal: number, cell: number): number | null {
  const first = Math.max(1, Math.ceil(nominal - cell * SEARCH_FRACTION));
  const last = Math.min(profile.length - 2, Math.floor(nominal + cell * SEARCH_FRACTION));
  let start = -1, selected: number | null = null, bestDistance = Infinity, bestWidth = 0;
  for (let pixel = first; pixel <= last + 1; pixel++) {
    if (pixel <= last && profile[pixel] === 0) { if (start < 0) start = pixel; continue; }
    if (start < 0) continue;
    const width = pixel - start;
    if (width >= 3) {
      const cut = Math.round(Math.max(start + 1, Math.min(pixel - 1, nominal)));
      const distance = Math.abs(cut - nominal);
      if (distance < bestDistance || (distance === bestDistance && width > bestWidth)) {
        selected = cut; bestDistance = distance; bestWidth = width;
      }
    }
    start = -1;
  }
  return selected;
}

/**
 * Read original alpha only. Generated drawings keep their authored row/column
 * order, but a boot or weapon may cross the nominal equal-cell line into empty
 * space. Search no farther than 20% of one cell for a completely clear alpha>48
 * gutter, first between rows and then between views in each row. The resulting
 * rectangles partition the original atlas; pixels are never moved or rewritten.
 *
 * A missing clear gutter or clipped outer edge is ambiguous artwork. Return null
 * so the renderer retains its connected rig rather than cutting a figure in two.
 */
export function measurePaintedGutters(width: number, height: number, pixels: Uint8ClampedArray): PaintedAtlasGutters | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 128 || height < 96 || pixels.length !== width * height * 4) return null;
  const rowProfile = new Uint32Array(height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (pixels[(y * width + x) * 4 + 3] <= ALPHA_THRESHOLD) continue;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return null;
    rowProfile[y]++;
  }
  const rows = [0];
  for (let row = 1; row < 6; row++) {
    const cut = emptyBoundary(rowProfile, row * height / 6, height / 6);
    if (cut === null) return null;
    rows.push(cut);
  }
  rows.push(height);
  const columns: (readonly number[])[] = [];
  for (let row = 0; row < 6; row++) {
    const profile = new Uint32Array(width);
    for (let y = rows[row]; y < rows[row + 1]; y++) for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > ALPHA_THRESHOLD) profile[x]++;
    }
    const cuts = [0];
    for (let col = 1; col < 8; col++) {
      const cut = emptyBoundary(profile, col * width / 8, width / 8);
      if (cut === null) return null;
      cuts.push(cut);
    }
    cuts.push(width); columns.push(Object.freeze(cuts));
  }
  return Object.freeze({ rows: Object.freeze(rows), columns: Object.freeze(columns) });
}
