/**
 * The painted artwork (atlases and portrait sheets in public/art/). Every renderer takes its image from
 * here, so one download and one decoded copy serves all of them, and the game can wait until all of
 * it is ready: the simple drawn stand-ins in the renderers are never shown while art is still loading.
 */
export const ART_FILES = [
  'materials.webp', 'terrain-materials-v2.webp', 'environment.webp', 'props.webp', 'miniatures.webp', 'civilians.webp',
  'directional/heroes-a.webp', 'directional/heroes-b.webp', 'directional/companions-a.webp', 'directional/companions-b.webp',
  'directional/companions-c.webp', 'directional/civilians-a.webp', 'directional/civilians-b.webp', 'directional/civilians-c.webp',
  'directional/monsters-a.webp', 'directional/monsters-b.webp',
  'hero-portraits.webp', 'npc-portraits-a.webp', 'npc-portraits-b.webp', 'story-portraits.webp',
] as const;

const images = new Map<string, HTMLImageElement>();

export const artUrl = (file: string): string => `${import.meta.env.BASE_URL}art/${file}`;

/** The one shared image for a file under art/ (created and requested on first use). */
export function artImage(file: string): HTMLImageElement {
  let im = images.get(file);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = artUrl(file); images.set(file, im); }
  return im;
}

const loaded = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;

function settle(im: HTMLImageElement): Promise<boolean> {
  if (loaded(im)) return im.decode().then(() => true, () => true);
  if (im.complete) return Promise.resolve(false);
  return new Promise((done) => {
    im.addEventListener('load', () => { im.decode().then(() => done(true), () => done(true)); }, { once: true });
    im.addEventListener('error', () => done(false), { once: true });
  });
}

let pending: Promise<boolean> | null = null;

/** Load and decode all artwork. Resolves false if a file failed (calling again retries those). */
export function preloadArt(onProgress?: (done: number, total: number) => void): Promise<boolean> {
  if (pending) return pending;
  if (typeof Image === 'undefined') return Promise.resolve(true);
  let done = 0;
  const total = ART_FILES.length;
  onProgress?.(0, total);
  pending = Promise.all(ART_FILES.map((f) => {
    let im = artImage(f);
    if (im.complete && !loaded(im)) { images.delete(f); im = artImage(f); } // retry a failed file
    return settle(im).then((ok) => { onProgress?.(++done, total); return ok; });
  })).then((all) => all.every(Boolean)).finally(() => { pending = null; });
  return pending;
}

export function artReady(): boolean {
  return ART_FILES.every((f) => { const im = images.get(f); return !!im && loaded(im); });
}
