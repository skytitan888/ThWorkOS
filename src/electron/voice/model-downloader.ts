/**
 * Voice model downloader.
 *
 * Downloads ONNX model files from HuggingFace on first use and stores them
 * in the user data directory. Supports progress callbacks for the UI.
 *
 * Models are downloaded once; subsequent launches load from disk.
 */

import { existsSync, mkdirSync, readdirSync, statSync } from "fs";
import * as path from "path";
import { createLogger } from "../utils/logger";

const logger = createLogger("VoiceModelDownloader");

/** A single model to download. */
export interface VoiceModelDef {
  /** Unique identifier, e.g. "whisper-tiny-zh-en". */
  id: string;
  /** Display name shown in the UI. */
  name: string;
  /** HuggingFace URL for the ONNX model file(s). */
  url: string;
  /** File size in bytes (for progress calculation). */
  sizeBytes: number;
  /** Model type. */
  kind: "asr" | "tts";
  /** Required features / notes. */
  description?: string;
}

/**
 * Recommended local models.
 *
 * ASR: sherpa-onnx Paraformer or Whisper-tiny in ONNX format.
 * TTS: Piper zh_CN or vITS Chinese models.
 */
export const VOICE_MODELS: VoiceModelDef[] = [
  {
    id: "paraformer-zh-en",
    name: "Paraformer (中英 ASR, 217MB)",
    url: "https://huggingface.co/csukuangfz/sherpa-onnx-paraformer-zh-en-2024-08-25/resolve/main/decoder.onnx",
    sizeBytes: 217 * 1024 * 1024,
    kind: "asr",
    description: "高精度中英混合语音识别",
  },
  {
    id: "whisper-tiny",
    name: "Whisper Tiny (多语言 ASR, 75MB)",
    url: "https://huggingface.co/csukuangfz/sherpa-onnx-whisper-tiny/resolve/main/tiny.onnx",
    sizeBytes: 75 * 1024 * 1024,
    kind: "asr",
    description: "轻量多语言识别，速度快",
  },
  {
    id: "piper-zh-female",
    name: "Piper 中文女声 (TTS, 48MB)",
    url: "https://huggingface.co/ohf-voice/piper-zh-female-medium/resolve/main/medium.onnx",
    sizeBytes: 48 * 1024 * 1024,
    kind: "tts",
    description: "自然中文女声合成",
  },
];

/** Progress callback type. */
export type DownloadProgress = (received: number, total: number) => void;

/**
 * Check if a model file already exists on disk.
 */
export function isModelDownloaded(modelDir: string, model: VoiceModelDef): boolean {
  const filePath = path.join(modelDir, `${model.id}.onnx`);
  return existsSync(filePath);
}

/**
 * Get the local path for a downloaded model.
 */
export function modelLocalPath(modelDir: string, model: VoiceModelDef): string {
  return path.join(modelDir, `${model.id}.onnx`);
}

/**
 * Download a voice model from HuggingFace.
 *
 * @param model - The model definition to download.
 * @param modelDir - Directory to store the model file.
 * @param onProgress - Optional progress callback (received, total bytes).
 * @returns The local file path of the downloaded model.
 * @throws If the download fails or the response is not OK.
 */
export async function downloadVoiceModel(
  model: VoiceModelDef,
  modelDir: string,
  onProgress?: DownloadProgress,
): Promise<string> {
  const dest = modelLocalPath(modelDir, model);

  // Already downloaded
  if (existsSync(dest)) {
    const size = statSync(dest).size;
    if (size > 0) {
      logger.info(`Model already exists: ${model.id} (${(size / 1024 / 1024).toFixed(1)}MB)`);
      return dest;
    }
  }

  // Ensure directory exists
  mkdirSync(modelDir, { recursive: true });

  logger.info(
    `Downloading ${model.id} (${(model.sizeBytes / 1024 / 1024).toFixed(1)}MB) from ${model.url}`,
  );

  const response = await fetch(model.url, { redirect: "follow" });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Model download failed (${response.status}): ${text.slice(0, 200)}`);
  }

  // Stream to file with progress
  const total = model.sizeBytes || Number(response.headers.get("content-length") || 0);
  let received = 0;

  const { createWriteStream } = await import("fs");
  const { pipeline } = await import("stream");
  const { Readable } = await import("stream");

  const nodeStream = Readable.from(
    (async function* () {
      if (!response.body) return;
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.length;
          if (onProgress && total > 0) {
            onProgress(received, total);
          }
          yield value;
        }
      }
    })(),
  );

  await new Promise<void>((resolve, reject) => {
    pipeline(nodeStream, createWriteStream(dest), (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

  logger.info(`Downloaded ${model.id} (${(received / 1024 / 1024).toFixed(1)}MB) to ${dest}`);
  return dest;
}

/**
 * List all downloaded models in the model directory.
 */
export function listDownloadedModels(modelDir: string): string[] {
  if (!existsSync(modelDir)) return [];
  return readdirSync(modelDir)
    .filter((f) => f.endsWith(".onnx"))
    .map((f) => f.replace(".onnx", ""));
}
