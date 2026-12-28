/**
 * Turns dialogue text into spoken parts. Pure logic, no browser APIs.
 *
 * A character's line is usually quoted speech with stage directions around it:
 *   “Names. Business.” The sergeant doesn't look up. “Weapons I can see.”
 * The quoted parts are spoken by the character, the rest by the Dungeon Master, like an audiobook.
 * A line without quotes is the character speaking, unless it opens with their own name
 * ("Ilyra goes to her…"), which makes it a stage direction for the Dungeon Master.
 */

export interface SpokenPart { role: string; text: string }

/** Remove markup and symbols that should not be read aloud, and tidy the spacing. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/\{[a-z0-9_]+\}/gi, '')
    .replace(/[*_~`#|<>[\]]/g, '')
    .replace(/[“”"]/g, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/…|\.\.\./g, '... ')
    .replace(/&/g, ' and ')
    .replace(/,\s*([,.!?;:])/g, '$1')
    .replace(/^\s*,\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPOKEN = /[A-Za-z0-9]/;

/**
 * Split one line into parts for the speaker and for the narrating role.
 * `names` are the words that start a stage direction about this speaker (their first name, etc.).
 */
export function splitLine(speaker: string, text: string, narratorRole = 'dm', names: string[] = []): SpokenPart[] {
  if (speaker === narratorRole || speaker === 'dm' || speaker === 'narrator') return part(speaker, text);
  const quoted = findQuotes(text);
  if (!quoted.length) {
    const first = text.trim().split(/\s+/)[0]?.replace(/[^A-Za-z'-]/g, '') ?? '';
    const isDirection = names.some((n) => n && n.toLowerCase() === first.toLowerCase());
    return part(isDirection ? narratorRole : speaker, text);
  }
  const out: SpokenPart[] = [];
  let at = 0;
  for (const [a, b] of quoted) {
    out.push(...part(narratorRole, text.slice(at, a)));
    out.push(...part(speaker, text.slice(a + 1, b)));
    at = b + 1;
  }
  out.push(...part(narratorRole, text.slice(at)));
  return merge(out);
}

function part(role: string, raw: string): SpokenPart[] {
  const text = cleanForSpeech(raw);
  return SPOKEN.test(text) ? [{ role, text }] : [];
}

function merge(parts: SpokenPart[]): SpokenPart[] {
  const out: SpokenPart[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.role === p.role) last.text = `${last.text} ${p.text}`;
    else out.push({ ...p });
  }
  return out;
}

/** Index pairs [open, close] of double-quoted passages (curly or straight quotes). */
export function findQuotes(text: string): [number, number][] {
  const out: [number, number][] = [];
  let open = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (open < 0 && (c === '“' || c === '"')) open = i;
    else if (open >= 0 && (c === '”' || (c === '"' && text[open] === '"') || (c === '"' && text[open] === '“'))) { out.push([open, i]); open = -1; }
  }
  if (open >= 0) out.push([open, text.length]); // an unclosed quote runs to the end
  return out;
}

/**
 * Cut text into pieces of at most `max` characters at sentence ends (or commas when a sentence is
 * very long), so synthesis can start early and the next piece is made while the first plays.
 */
export function chunkSentences(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+["'”’)]*|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const pieces: string[] = [];
  for (const s of sentences) {
    if (s.length <= max) { pieces.push(s); continue; }
    let cur = '';
    for (const w of s.split(/(?<=[,;:])\s+/)) {
      if (cur && cur.length + w.length + 1 > max) { pieces.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) pieces.push(cur);
  }
  const out: string[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + p.length + 1 <= max && out.length > 0 && last.length < 60) out[out.length - 1] = `${last} ${p}`;
    else out.push(p);
  }
  // Always start with a short piece, so the first words come quickly.
  return out.flatMap((p, i) => (i === 0 && p.length > 120 ? splitFirst(p) : [p]));
}

function splitFirst(p: string): string[] {
  const m = p.slice(40, 120).search(/[,;:]\s/);
  if (m < 0) return [p];
  const at = 40 + m + 1;
  return [p.slice(0, at).trim(), p.slice(at).trim()].filter(Boolean);
}

/** Supertonic's own text normalisation (from its reference implementation), trimmed to what the game needs. */
export function supertonicText(t: string): string {
  let s = t.normalize('NFKD')
    .replace(/[–‑—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’´`]/g, "'")
    .replace(/[[\]|/#→←_¯]/g, ' ').replace(/[♥☆♡©\\]/g, '')
    .replace(/[\u0302-\u0308\u030A-\u030C\u0327-\u032F]/g, '')
    .replace(/@/g, ' at ').replace(/&/g, ' and ')
    .replace(/ ([,.!?;:'])/g, '$1')
    .replace(/""+/g, '"').replace(/''+/g, "'")
    .replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…]$/.test(s)) s += '.';
  return s;
}
