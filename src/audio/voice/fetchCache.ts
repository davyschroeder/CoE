/** Downloads with progress, kept in the browser's Cache Storage so they happen only once. */

export const VOICE_CACHE = 'coe-voices-v1';

export type Progress = (loaded: number, total: number) => void;

async function openCache(): Promise<Cache | null> {
  try { return typeof caches !== 'undefined' ? await caches.open(VOICE_CACHE) : null; } catch { return null; }
}

/**
 * Fetch a file as bytes, from the cache when it is there. `expected` is used when no length is sent.
 * Large models are read into one preallocated buffer while the same stream is written to the cache,
 * so the file is held in memory only once.
 */
export async function fetchBytes(url: string, onProgress?: Progress, expected = 0): Promise<Uint8Array> {
  const cache = await openCache();
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    const buf = new Uint8Array(await hit.arrayBuffer());
    onProgress?.(buf.byteLength, buf.byteLength);
    return buf;
  }
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error(`download failed (${res.status}) for ${url.split('/').pop()}`);
  const length = Number(res.headers.get('Content-Length')) || 0;
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    onProgress?.(buf.byteLength, buf.byteLength);
    return buf;
  }
  let body = res.body;
  let stored: Promise<void> = Promise.resolve();
  if (cache) {
    const [forCache, forUs] = body.tee();
    body = forUs;
    stored = cache.put(url, new Response(forCache, { headers: { 'Content-Type': 'application/octet-stream', ...(length ? { 'Content-Length': String(length) } : {}) } })).catch(() => undefined);
  }
  const reader = body.getReader();
  let buf = new Uint8Array(length || expected || 1 << 20);
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.length > buf.length) { const bigger = new Uint8Array(Math.max(buf.length * 2, loaded + value.length)); bigger.set(buf.subarray(0, loaded)); buf = bigger; }
    buf.set(value, loaded);
    loaded += value.length;
    onProgress?.(loaded, Math.max(length || expected, loaded));
  }
  await stored;
  return loaded === buf.length ? buf : buf.slice(0, loaded);
}

export async function fetchJson<T>(url: string, onProgress?: Progress): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await fetchBytes(url, onProgress))) as T;
}

/** Remove every downloaded voice file. */
export async function clearVoiceCache(): Promise<void> {
  try { if (typeof caches !== 'undefined') await caches.delete(VOICE_CACHE); } catch { /* ignore */ }
}

/** Roughly how much this site stores (voices included), in bytes; 0 when the browser does not say. */
export async function storedBytes(): Promise<number> {
  try { return (await navigator.storage?.estimate?.())?.usage ?? 0; } catch { return 0; }
}
