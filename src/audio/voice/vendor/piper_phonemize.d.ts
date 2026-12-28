/** Emscripten factory for the Piper phonemizer (espeak-ng), see piper_phonemize.js. */
export function createPiperPhonemize(module: Record<string, unknown>): Promise<{ callMain(args: string[]): void }>;
