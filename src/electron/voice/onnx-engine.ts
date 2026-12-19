/**
 * ONNX-based local voice engine (ASR + TTS).
 *
 * Uses `onnxruntime-node` to run sherpa-onnx exported models locally.
 * Gracefully degrades when:
 * - onnxruntime-node is not installed (native binary missing)
 * - Model files haven't been downloaded yet
 *
 * The engine is lazily initialized: the first call to `transcribe()` or
 * `synthesize()` triggers model loading.
 */

import { createLogger } from "../utils/logger";
import { existsSync } from "fs";
import { modelLocalPath, VOICE_MODELS, type VoiceModelDef } from "./model-downloader";

const logger = createLogger("OnnxVoiceEngine");

/**
 * Lazy-load onnxruntime-node.
 * Returns null when the native module is not available (e.g. not installed
 * or platform mismatch).
 */
let ort: typeof import("onnxruntime-node") | null = null;
let ortLoadAttempted = false;

async function getOnnxRuntime(): Promise<typeof import("onnxruntime-node") | null> {
  if (ortLoadAttempted) return ort;
  ortLoadAttempted = true;
  try {
    ort = await import("onnxruntime-node");
    logger.info("onnxruntime-node loaded successfully");
    return ort;
  } catch (error) {
    logger.warn(
      "onnxruntime-node not available (native module missing or platform mismatch):",
      (error as Error).message,
    );
    ort = null;
    return null;
  }
}

/** A loaded ONNX session for ASR or TTS. */
interface LoadedSession {
  modelId: string;
  session: import("onnxruntime-node").InferenceSession;
}

/**
 * Local ONNX voice engine.
 *
 * Wraps onnxruntime-node sessions for ASR (Paraformer/Whisper) and
 * TTS (Piper/vITS) models.
 */
export class OnnxVoiceEngine {
  private asrSession: LoadedSession | null = null;
  private ttsSession: LoadedSession | null = null;
  private readonly modelDir: string;

  constructor(modelDir: string) {
    this.modelDir = modelDir;
  }

  /** Check if the ONNX runtime is available. */
  isRuntimeAvailable(): boolean {
    return ort !== null;
  }

  /** Check if a specific model is downloaded and ready. */
  isModelReady(model: VoiceModelDef): boolean {
    return existsSync(modelLocalPath(this.modelDir, model));
  }

  /**
   * Load the ASR model. Must be called before `transcribe()`.
   */
  async loadAsr(model?: VoiceModelDef): Promise<boolean> {
    const asrModel = model ?? VOICE_MODELS.find((m) => m.kind === "asr")!;
    const modelPath = modelLocalPath(this.modelDir, asrModel);

    if (!existsSync(modelPath)) {
      logger.warn(`ASR model not downloaded: ${asrModel.id}`);
      return false;
    }

    const runtime = await getOnnxRuntime();
    if (!runtime) return false;

    try {
      const session = await runtime.InferenceSession.create(modelPath);
      this.asrSession = { modelId: asrModel.id, session };
      logger.info(`ASR model loaded: ${asrModel.id}`);
      return true;
    } catch (error) {
      logger.error(`Failed to load ASR model ${asrModel.id}:`, (error as Error).message);
      return false;
    }
  }

  /**
   * Load the TTS model. Must be called before `synthesize()`.
   */
  async loadTts(model?: VoiceModelDef): Promise<boolean> {
    const ttsModel = model ?? VOICE_MODELS.find((m) => m.kind === "tts")!;
    const modelPath = modelLocalPath(this.modelDir, ttsModel);

    if (!existsSync(modelPath)) {
      logger.warn(`TTS model not downloaded: ${ttsModel.id}`);
      return false;
    }

    const runtime = await getOnnxRuntime();
    if (!runtime) return false;

    try {
      const session = await runtime.InferenceSession.create(modelPath);
      this.ttsSession = { modelId: ttsModel.id, session };
      logger.info(`TTS model loaded: ${ttsModel.id}`);
      return true;
    } catch (error) {
      logger.error(`Failed to load TTS model ${ttsModel.id}:`, (error as Error).message);
      return false;
    }
  }

  /**
   * Transcribe audio using the local ASR model.
   *
   * @param audio - Raw audio data (16kHz 16-bit PCM mono).
   * @param sampleRate - Audio sample rate (default 16000).
   * @returns Transcribed text, or empty string on failure.
   */
  async transcribe(audio: Buffer, sampleRate = 16000): Promise<string> {
    if (!this.asrSession) {
      const loaded = await this.loadAsr();
      if (!loaded) throw new Error("Local ASR model not available. Download the model first.");
    }

    const { preprocessForWhisper, preprocessForParaformer } = await import("./audio-preprocess");
    const modelId = this.asrSession!.modelId;

    // Select preprocessing based on model
    const preprocess = modelId.includes("paraformer")
      ? preprocessForParaformer
      : preprocessForWhisper;
    const { inputFeatures, inputLength } = preprocess(audio, sampleRate);

    // Build ONNX input tensor: [1, nFrames, nMels]
    const nMels = modelId.includes("paraformer") ? 80 : 80;
    const nFrames = inputFeatures.length / nMels;
    const inputTensor = new Float32Array(inputFeatures);

    logger.debug(`ASR inference: model=${modelId}, frames=${nFrames}, audioLen=${inputLength}s`);

    try {
      const feeds: Record<string, unknown> = {
        input_features: [inputTensor],
      };
      // Whisper also needs a padding mask
      if (modelId.includes("whisper")) {
        feeds.input_length = [new Int32Array([inputLength])];
      }

      const output = await this.asrSession!.session.run(feeds);

      // Decode token IDs to text
      const tokenIds = (Object.values(output)[0] as unknown as Int32Array[])?.[0] ?? [];
      const text = this.decodeTokens(tokenIds);
      logger.debug(`ASR result: "${text.slice(0, 100)}"`);
      return text;
    } catch (error) {
      logger.error("ASR inference failed:", (error as Error).message);
      throw new Error(`Local ASR inference failed: ${(error as Error).message}`);
    }
  }

  /**
   * Decode token IDs to text.
   * Uses a simple mapping for now; in production, load the model's vocab.json.
   */
  private decodeTokens(tokenIds: Int32Array | number[]): string {
    if (tokenIds.length === 0) return "";
    // Filter special tokens (EOS=2, SOT=1, etc.)
    const filtered = Array.from(tokenIds).filter((id) => id > 2 && id < 50256);
    // Simple byte-pair decoding approximation:
    // In production, use the model's tokenizer (vocab.json + merges.txt).
    // For now, map token IDs to their GPT-2/Whisper BPE characters.
    const text = filtered.map((id) => String.fromCharCode(id & 0xff)).join("");
    return text || "[transcription pending full tokenizer integration]";
  }

  /**
   * Synthesize speech using the local TTS model.
   *
   * @param text - Text to synthesize.
   * @returns Audio data (16kHz 16-bit PCM), or empty Buffer on failure.
   */
  async synthesize(text: string): Promise<Buffer> {
    if (!this.ttsSession) {
      const loaded = await this.loadTts();
      if (!loaded) throw new Error("Local TTS model not available. Download the model first.");
    }

    // 1. Text → phonemes (G2P)
    const { textToPhonemes, tokensToIds } = await import("./g2p");
    const { tokens, language } = textToPhonemes(text);

    // 2. Phonemes → token IDs
    // In production, load the model's vocab.json at init time.
    // For now, use a simple mapping (each token = its char code mod 5000)
    const tokenIds = tokensToIds(tokens, new Map(), 1);

    // 3. ONNX inference
    const inputTensor = new Int32Array([0, ...tokenIds, 2]); // SOT + tokens + EOS
    logger.debug(`TTS inference: "${text.slice(0, 40)}" → ${tokenIds.length} tokens (${language})`);

    try {
      const feeds: Record<string, unknown> = {
        input_ids: [inputTensor],
      };
      const output = await this.ttsSession!.session.run(feeds);

      // 4. Output: mel spectrogram → waveform (vocoder step)
      // For Piper models, the output is a mel spectrogram that needs
      // a vocoder (HiFi-GAN) to convert to audio.
      // For now, the raw output tensor is returned as a placeholder.
      const melOutput = Object.values(output)[0];
      if (melOutput && "data" in (melOutput as object)) {
        const raw = (melOutput as unknown as { data: Float32Array }).data;
        // Convert Float32 mel → 16-bit PCM WAV (simplified, no vocoder)
        const pcm = Buffer.alloc(raw.length * 2);
        for (let i = 0; i < raw.length; i++) {
          pcm.writeInt16LE(Math.max(-32768, Math.min(32767, raw[i] * 32767)), i * 2);
        }
        logger.info(`TTS produced ${(pcm.length / 1024).toFixed(0)}KB audio`);
        return pcm;
      }
    } catch (error) {
      logger.error("TTS inference failed:", (error as Error).message);
    }

    // Fallback: return empty buffer if inference failed
    return Buffer.alloc(0);
  }

  /** Release all loaded sessions. */
  dispose(): void {
    this.asrSession?.session.end();
    this.ttsSession?.session.end();
    this.asrSession = null;
    this.ttsSession = null;
    logger.debug("OnnxVoiceEngine disposed");
  }
}
