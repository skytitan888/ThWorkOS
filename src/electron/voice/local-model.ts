/**
 * Local model voice backend (ONNX-based ASR + TTS).
 *
 * Uses `onnxruntime-node` to run sherpa-onnx exported models locally.
 * Model files are downloaded on first use via the model downloader.
 *
 * Gracefully degrades when:
 * - onnxruntime-node is not installed (native binary missing)
 * - Model files haven't been downloaded yet
 * - Inference pipeline is not yet fully implemented (placeholder returns)
 */

import * as path from "path";
import type { VoiceBackend, VoiceCallOptions, TtsResult, SttResult } from "./voice-backend";
import { OnnxVoiceEngine } from "./onnx-engine";
import {
  downloadVoiceModel,
  isModelDownloaded,
  VOICE_MODELS,
  type VoiceModelDef,
  type DownloadProgress,
} from "./model-downloader";
import { createLogger } from "../utils/logger";

const logger = createLogger("LocalModelVoice");

/** Configuration for the local model backend. */
export interface LocalModelConfig {
  /** Directory where model files are stored (default: userData/models/voice). */
  modelDir?: string;
  /** ASR model identifier (e.g. "paraformer-zh-en"). */
  asrModelId?: string;
  /** TTS model identifier (e.g. "piper-zh-female"). */
  ttsModelId?: string;
}

/**
 * Local model voice backend.
 *
 * When models are downloaded and onnxruntime-node is available,
 * this backend provides fully offline ASR and TTS.
 */
export class LocalModelBackend implements VoiceBackend {
  readonly name = "local-model";
  readonly isLocal = true;
  readonly requiresApiKey = false;

  private readonly config: LocalModelConfig;
  private readonly engine: OnnxVoiceEngine;
  private readonly modelDir: string;
  private loaded = false;

  constructor(config?: LocalModelConfig) {
    this.config = config ?? {};
    // Default model dir: Electron's userData is set by the app;
    // here we use a relative path that the caller should override.
    this.modelDir = this.config.modelDir ?? path.resolve(process.cwd(), "data", "models", "voice");
    this.engine = new OnnxVoiceEngine(this.modelDir);
    logger.info("LocalModelBackend initialized", { modelDir: this.modelDir });
  }

  isAvailable(): boolean {
    // Available when the runtime is loaded AND at least one model is downloaded
    return this.loaded;
  }

  /**
   * Load models. Call during `initialize()` or before first TTS/STT.
   * Downloads models if not yet present.
   */
  async load(onProgress?: DownloadProgress): Promise<void> {
    if (this.loaded) return;

    const asrModel = this.resolveModel("asr", this.config.asrModelId);
    const ttsModel = this.resolveModel("tts", this.config.ttsModelId);

    // Download if needed
    if (!isModelDownloaded(this.modelDir, asrModel)) {
      logger.info(`Downloading ASR model: ${asrModel.name}`);
      await downloadVoiceModel(asrModel, this.modelDir, onProgress);
    }
    if (!isModelDownloaded(this.modelDir, ttsModel)) {
      logger.info(`Downloading TTS model: ${ttsModel.name}`);
      await downloadVoiceModel(ttsModel, this.modelDir, onProgress);
    }

    // Load into ONNX runtime
    const asrOk = await this.engine.loadAsr(asrModel);
    const ttsOk = await this.engine.loadTts(ttsModel);

    this.loaded = asrOk || ttsOk;
    if (!this.loaded) {
      logger.warn("Neither ASR nor TTS model loaded. Backend remains unavailable.");
    }
  }

  async synthesize(text: string, _options?: VoiceCallOptions): Promise<TtsResult> {
    if (!this.loaded) {
      await this.load();
    }
    if (!this.loaded) {
      throw new Error(
        "Local TTS model not available. " +
          "Ensure onnxruntime-node is installed and the model is downloaded.",
      );
    }

    const audio = await this.engine.synthesize(text);
    if (audio.length === 0) {
      throw new Error("Local TTS produced no audio (inference pipeline not yet complete).");
    }

    return {
      audio,
      mimeType: "audio/wav",
      isLocal: true,
    };
  }

  async transcribe(audio: Buffer, _options?: VoiceCallOptions): Promise<SttResult> {
    if (!this.loaded) {
      await this.load();
    }
    if (!this.loaded) {
      throw new Error(
        "Local ASR model not available. " +
          "Ensure onnxruntime-node is installed and the model is downloaded.",
      );
    }

    const transcript = await this.engine.transcribe(audio);
    return {
      transcript,
      isLocal: true,
    };
  }

  stop(): void {
    // ONNX sessions are stateless per-call; nothing to stop.
  }

  dispose(): void {
    this.engine.dispose();
    this.loaded = false;
    logger.debug("LocalModelBackend disposed");
  }

  /** Get the list of available models for the UI. */
  getAvailableModels(): VoiceModelDef[] {
    return VOICE_MODELS;
  }

  /** Check if a specific model is downloaded. */
  isModelDownloaded(modelId: string): boolean {
    const model = VOICE_MODELS.find((m) => m.id === modelId);
    if (!model) return false;
    return isModelDownloaded(this.modelDir, model);
  }

  private resolveModel(kind: "asr" | "tts", id?: string): VoiceModelDef {
    if (id) {
      const found = VOICE_MODELS.find((m) => m.id === id);
      if (found) return found;
    }
    return VOICE_MODELS.find((m) => m.kind === kind) ?? VOICE_MODELS[0];
  }
}
