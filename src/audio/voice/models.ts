/**
 * Where the voice models come from. They are not part of the game: the browser downloads them from
 * Hugging Face the first time voices are switched on and keeps them in its cache (Cache Storage),
 * so later sessions start straight away. Revisions are pinned so a model update cannot change a voice.
 */

export const SUPERTONIC_BASE = 'https://huggingface.co/Supertone/supertonic-2/resolve/75e6727618a02f323c720cba9478152d4bc16ca4';
export const SUPERTONIC_FILES = {
  config: `${SUPERTONIC_BASE}/onnx/tts.json`,
  indexer: `${SUPERTONIC_BASE}/onnx/unicode_indexer.json`,
  durationPredictor: `${SUPERTONIC_BASE}/onnx/duration_predictor.onnx`,
  textEncoder: `${SUPERTONIC_BASE}/onnx/text_encoder.onnx`,
  vectorEstimator: `${SUPERTONIC_BASE}/onnx/vector_estimator.onnx`,
  vocoder: `${SUPERTONIC_BASE}/onnx/vocoder.onnx`,
  style: (id: string) => `${SUPERTONIC_BASE}/voice_styles/${id}.json`,
};
/** Approximate download sizes in bytes, for progress bars before the server reports a length. */
export const SUPERTONIC_SIZES = { durationPredictor: 1_521_526, textEncoder: 27_431_318, vectorEstimator: 132_471_364, vocoder: 101_405_066, other: 600_000 };

export const PIPER_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/6992629d6fdfcf57cbf19cae34e747a532a390f6';
export const PIPER_VCTK = {
  model: `${PIPER_BASE}/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx`,
  config: `${PIPER_BASE}/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx.json`,
  size: 76_972_979,
};

/**
 * False in builds that cannot reach Hugging Face (the claude.ai artifact, whose pages may not fetch
 * from other hosts): build with VITE_VOICES=off to hide the voice options there.
 */
export const VOICES_AVAILABLE = import.meta.env.VITE_VOICES !== 'off';

/** What each mode downloads the first time, in megabytes (models plus the speech runtime). */
export const DOWNLOAD_MB = { light: 93, full: 360 };

/** Supertonic quality/speed: diffusion steps per sentence. */
export const SUPERTONIC_STEPS = 5;
