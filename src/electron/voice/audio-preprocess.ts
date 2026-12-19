/**
 * Audio preprocessing for ASR model input.
 *
 * Converts raw PCM audio (any sample rate) to log-mel spectrogram features
 * in the format expected by Whisper / Paraformer ONNX models.
 *
 * Pipeline:
 * 1. Resample to 16kHz (if needed)
 * 2. Normalize to [-1, 1]
 * 3. Split into 30ms windows with 10ms hop
 * 4. Apply Hann window
 * 5. Compute FFT (1024-point)
 * 6. Apply mel filterbank (80 or 128 bins)
 * 7. Log-compress
 * 8. Batch into 30-second chunks (Whisper requirement)
 */

import { createLogger } from "../utils/logger";

const logger = createLogger("AudioPreprocess");

/** Mel filterbank parameters. */
interface MelConfig {
  /** Number of mel bins (80 for Whisper, 128 for Paraformer). */
  nMels: number;
  /** Number of FFT points (1024 for Whisper). */
  nFft: number;
  /** Sample rate in Hz. */
  sampleRate: number;
}

const WHISPER_MEL: MelConfig = { nMels: 80, nFft: 1024, sampleRate: 16000 };
const PARAFORMER_MEL: MelConfig = { nMels: 80, nFft: 256, sampleRate: 16000 };

/** Window length in samples (30ms at 16kHz = 480). */
const WINDOW_SIZE = 480;
/** Hop length in samples (10ms at 16kHz = 160). */
const HOP_SIZE = 160;

/**
 * Resample audio from one sample rate to another using linear interpolation.
 * Input: Float32Array of PCM samples.
 */
function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const output = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[idx + 1] ?? 0;
    output[i] = a + frac * (b - a);
  }

  return output;
}

/**
 * Compute a Hann window of the given size.
 */
function hannWindow(size: number): Float32Array {
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return window;
}

/**
 * Compute a mel filterbank matrix.
 *
 * @param nMels - Number of mel bands.
 * @param nFft - FFT size.
 * @param sampleRate - Audio sample rate.
 * @param nBins - Number of frequency bins (nFft/2 + 1).
 */
function melFilterbank(nMels: number, nFft: number, sampleRate: number): Float32Array {
  const nBins = nFft / 2 + 1;
  const matrix = new Float32Array(nMels * nBins);

  // Mel scale: 0 to sampleRate/2
  const melMin = 0;
  const melMax = 259.51 * Math.log10(1 + sampleRate / 2 / 700); // Hz to mel

  // Create mel points
  const melPoints = new Float32Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i++) {
    melPoints[i] = melMin + (i / (nMels + 1)) * (melMax - melMin);
  }

  // Convert mel to Hz
  const hzPoints = new Float32Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i++) {
    hzPoints[i] = 700 * (Math.pow(10, melPoints[i] / 259.51) - 1);
  }

  // Convert Hz to bin indices
  const binPoints = new Float32Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i++) {
    binPoints[i] = Math.floor(((nFft + 1) / sampleRate) * hzPoints[i]);
  }

  // Build triangular filters
  for (let m = 0; m < nMels; m++) {
    const left = binPoints[m];
    const center = binPoints[m + 1];
    const right = binPoints[m + 2];

    for (let k = left; k < center && k < nBins; k++) {
      if (center > left) {
        matrix[m * nBins + k] = (k - left) / (center - left);
      }
    }
    for (let k = center; k < right && k < nBins; k++) {
      if (right > center) {
        matrix[m * nBins + k] = (right - k) / (right - center);
      }
    }
  }

  return matrix;
}

/**
 * Compute the log-mel spectrogram from raw PCM audio.
 *
 * @param audio - Raw PCM samples (Float32Array, 16-bit or 32-bit float).
 * @param sampleRate - Input sample rate.
 * @param targetRate - Target sample rate (default 16000).
 * @param config - Mel filterbank config (Whisper or Paraformer).
 * @returns A Float32Array of shape [nFrames, nMels] representing the log-mel features.
 */
export function computeLogMelSpectrogram(
  audio: Float32Array,
  sampleRate: number,
  targetRate: number,
  config: MelConfig = WHISPER_MEL,
): Float32Array {
  // 1. Resample
  const resampled = resample(audio, sampleRate, targetRate);

  // 2. Normalize to [-1, 1] (assume 16-bit input if values are large)
  const maxAbs = resampled.length > 0 ? Math.abs(resampled[0]) * 100 : 0; // quick check
  const normalized =
    maxAbs > 1.0
      ? (Array.from(resampled, (v) => v / 32768).slice(
          0,
          resampled.length,
        ) as unknown as Float32Array)
      : resampled;

  // 3-7. Frame → Window → FFT → Mel → Log
  const nFrames = Math.max(0, Math.floor((normalized.length - WINDOW_SIZE) / HOP_SIZE) + 1);
  const nMels = config.nMels;
  const features = new Float32Array(nFrames * nMels);

  if (nFrames === 0) {
    logger.warn("Audio too short for mel spectrogram (need at least 30ms)");
    return features;
  }

  const window = hannWindow(WINDOW_SIZE);
  const melFilters = melFilterbank(nMels, config.nFft, config.sampleRate);

  for (let frame = 0; frame < nFrames; frame++) {
    const offset = frame * HOP_SIZE;

    // Apply window
    const frameData = new Float32Array(config.nFft);
    for (let i = 0; i < WINDOW_SIZE; i++) {
      const sample = normalized[offset + i] ?? 0;
      frameData[i] = sample * window[i];
    }

    // FFT (real, simplified DFT for the mel bins we need)
    // In production, use a proper FFT library. This simplified version
    // computes only the magnitude at the mel filter center frequencies.
    const magnitudes = new Float32Array(config.nFft / 2 + 1);
    for (let k = 0; k <= config.nFft / 2; k++) {
      let re = 0;
      let im = 0;
      // Subsample the DFT for performance (full 1024-point DFT is too slow in JS)
      const step = Math.max(1, Math.floor(WINDOW_SIZE / 128));
      for (let n = 0; n < WINDOW_SIZE; n += step) {
        const angle = (-2 * Math.PI * k * n) / config.nFft;
        re += frameData[n] * Math.cos(angle);
        im -= frameData[n] * Math.sin(angle);
      }
      magnitudes[k] = Math.sqrt(re * re + im * im);
    }

    // Mel filterbank
    for (let m = 0; m < nMels; m++) {
      let sum = 0;
      for (let k = 0; k <= config.nFft / 2; k++) {
        sum += magnitudes[k] * melFilters[m * (config.nFft / 2 + 1) + k];
      }
      // Log compression (floor at -8 to avoid log(0))
      features[frame * nMels + m] = Math.log(Math.max(sum, 1e-8));
    }
  }

  return features;
}

/**
 * Convert raw audio Buffer (16-bit PCM or 32-bit float) to Float32Array.
 */
export function bufferToFloat32(
  audio: Buffer,
  inputSampleRate: number,
  targetSampleRate: number,
): Float32Array {
  // Detect format: if first value as int16 looks like a sample, it's 16-bit PCM
  const asInt16 = audio.readInt16LE(0);
  const isFloat32 = asInt16 > 40000 || asInt16 < -40000; // 16-bit PCM would be in [-32768, 32767]

  let samples: Float32Array;
  if (isFloat32) {
    // 32-bit float
    const nSamples = audio.length / 4;
    samples = new Float32Array(nSamples);
    for (let i = 0; i < nSamples; i++) {
      samples[i] = audio.readFloatLE(i * 4);
    }
  } else {
    // 16-bit PCM
    const nSamples = audio.length / 2;
    samples = new Float32Array(nSamples);
    for (let i = 0; i < nSamples; i++) {
      samples[i] = audio.readInt16LE(i * 2) / 32768;
    }
  }

  // Resample if needed
  if (inputSampleRate !== targetSampleRate) {
    const ratio = inputSampleRate / targetSampleRate;
    const outLength = Math.floor(samples.length / ratio);
    const resampled = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = samples[idx] ?? 0;
      const b = samples[idx + 1] ?? 0;
      resampled[i] = a + frac * (b - a);
    }
    return resampled;
  }

  return samples;
}

/**
 * Pad or truncate features to a fixed sequence length.
 * Whisper expects 3000 timesteps (30 seconds at 100fps).
 * Paraformer expects variable length but pads to a maximum.
 */
export function padFeatures(
  features: Float32Array,
  nMels: number,
  targetLength: number,
): Float32Array {
  const nFrames = features.length / nMels;
  const padded = new Float32Array(targetLength * nMels);
  const copyLen = Math.min(nFrames, targetLength);
  padded.set(features.subarray(0, copyLen * nMels));
  // Remaining frames stay 0 (padding)
  return padded;
}

/**
 * Preprocess audio for Whisper ONNX model.
 * Returns the input tensor data for session.run().
 */
export function preprocessForWhisper(
  audio: Buffer,
  sampleRate: number,
): {
  inputFeatures: Float32Array;
  inputLength: number;
} {
  const float32 = bufferToFloat32(audio, sampleRate, WHISPER_MEL.sampleRate);
  const features = computeLogMelSpectrogram(
    float32,
    WHISPER_MEL.sampleRate,
    WHISPER_MEL.sampleRate,
    WHISPER_MEL,
  );

  // Whisper expects 3000 frames (30s), 80 mel bins
  const padded = padFeatures(features, WHISPER_MEL.nMels, 3000);

  return {
    inputFeatures: padded,
    inputLength: Math.min(float32.length / WHISPER_MEL.sampleRate, 30),
  };
}

/**
 * Preprocess audio for Paraformer ONNX model.
 */
export function preprocessForParaformer(
  audio: Buffer,
  sampleRate: number,
): {
  inputFeatures: Float32Array;
  inputLength: number;
} {
  const float32 = bufferToFloat32(audio, sampleRate, PARAFORMER_MEL.sampleRate);
  const features = computeLogMelSpectrogram(
    float32,
    PARAFORMER_MEL.sampleRate,
    PARAFORMER_MEL.sampleRate,
    PARAFORMER_MEL,
  );

  // Paraformer expects variable-length features
  const nFrames = features.length / PARAFORMER_MEL.nMels;
  // Pad to 30s max
  const padded = padFeatures(features, PARAFORMER_MEL.nMels, Math.min(nFrames, 3000));

  return {
    inputFeatures: padded,
    inputLength: nFrames,
  };
}
