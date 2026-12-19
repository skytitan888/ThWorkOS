/**
 * IPC handlers for voice model management (download, list, status).
 */
import { ipcMain, app } from "electron";
import { existsSync, unlinkSync } from "fs";
import * as path from "path";
import { createLogger } from "../utils/logger";
import {
  VOICE_MODELS,
  isModelDownloaded,
  downloadVoiceModel,
  listDownloadedModels,
} from "../voice/model-downloader";

const logger = createLogger("VoiceModelIPC");

function getModelDir(): string {
  return path.join(app.getPath("userData"), "models", "voice");
}

/** Channel names for voice model management. */
const CHANNELS = {
  LIST_MODELS: "voice-model:list",
  DOWNLOAD_MODEL: "voice-model:download",
  IS_DOWNLOADED: "voice-model:is-downloaded",
  DELETE_MODEL: "voice-model:delete",
};

export function setupVoiceModelHandlers(): void {
  // List all available models and their download status
  ipcMain.handle(CHANNELS.LIST_MODELS, async () => {
    const modelDir = getModelDir();
    const downloaded = listDownloadedModels(modelDir);
    return VOICE_MODELS.map((m) => ({
      id: m.id,
      name: m.name,
      kind: m.kind,
      sizeBytes: m.sizeBytes,
      description: m.description,
      isDownloaded: downloaded.includes(m.id),
    }));
  });

  // Download a specific model
  ipcMain.handle(
    CHANNELS.DOWNLOAD_MODEL,
    async (_event, modelId: string, _onProgress?: (received: number, total: number) => void) => {
      const model = VOICE_MODELS.find((m) => m.id === modelId);
      if (!model) {
        return { success: false, error: `Unknown model: ${modelId}` };
      }

      const modelDir = getModelDir();
      logger.info(`Starting download: ${model.id}`);

      try {
        const filePath = await downloadVoiceModel(model, modelDir, (received, total) => {
          // Emit progress to renderer via webContents.send
          const progress = total > 0 ? Math.round((received / total) * 100) : 0;
          logger.debug(`Download ${model.id}: ${progress}%`);
        });
        return { success: true, filePath };
      } catch (error) {
        logger.error(`Download failed: ${model.id}`, (error as Error).message);
        return { success: false, error: (error as Error).message };
      }
    },
  );

  // Check if a specific model is downloaded
  ipcMain.handle(CHANNELS.IS_DOWNLOADED, async (_event, modelId: string) => {
    const model = VOICE_MODELS.find((m) => m.id === modelId);
    if (!model) return false;
    return isModelDownloaded(getModelDir(), model);
  });

  // Delete a downloaded model
  ipcMain.handle(CHANNELS.DELETE_MODEL, async (_event, modelId: string) => {
    const model = VOICE_MODELS.find((m) => m.id === modelId);
    if (!model) return { success: false, error: "Unknown model" };

    const filePath = path.join(getModelDir(), `${modelId}.onnx`);
    if (existsSync(filePath)) {
      unlinkSync(filePath);
      logger.info(`Deleted model: ${modelId}`);
      return { success: true };
    }
    return { success: false, error: "Model file not found" };
  });
}
