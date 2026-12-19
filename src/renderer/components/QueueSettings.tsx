import { useState, useEffect } from "react";
import {
  QueueSettings as QueueSettingsType,
  DEFAULT_QUEUE_SETTINGS,
  MAX_QUEUE_TASK_TIMEOUT_MINUTES,
} from "../../shared/types";
import { WatchdogSettingsSection } from "./WatchdogSettingsSection";
import { useI18n } from "../i18n";

export function QueueSettings() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<QueueSettingsType | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const loaded = await window.electronAPI.getQueueSettings();
      setSettings(loaded);
    } catch (error) {
      console.error("Failed to load queue settings:", error);
      setSettings(null);
      setLoadError(
        error instanceof Error
          ? error.message
          : t("zl16.queue.loadFailed", "Queue settings could not be loaded."),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!settings) return;
    try {
      setSaving(true);
      setSaveError(null);
      setSaved(false);
      const result = await window.electronAPI.saveQueueSettings(settings);
      if (!result?.success)
        throw new Error(
          t("zl16.queue.hostNotConfirmed", "The host did not confirm the queue settings save."),
        );
      const confirmed = await window.electronAPI.getQueueSettings();
      if (
        confirmed.maxConcurrentTasks !== settings.maxConcurrentTasks ||
        confirmed.taskTimeoutMinutes !== settings.taskTimeoutMinutes
      ) {
        throw new Error(
          t(
            "zl16.queue.mismatch",
            "The saved queue settings did not match the values you entered.",
          ),
        );
      }
      setSettings(confirmed);
      setSaved(true);
    } catch (error) {
      console.error("Failed to save queue settings:", error);
      setSaveError(
        error instanceof Error
          ? error.message
          : t("zl16.queue.saveFailed", "Queue settings could not be saved."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSettings({ ...DEFAULT_QUEUE_SETTINGS });
    setSaveError(null);
    setSaved(false);
  };

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.queue.loading", "Loading queue settings...")}
      </div>
    );
  }

  if (!settings) {
    return (
      <QueueSettingsLoadFailure
        message={loadError || t("zl16.queue.loadFailed", "Queue settings could not be loaded.")}
        onRetry={() => void loadSettings()}
      />
    );
  }

  const timeoutHours = Math.max(1, Math.round(settings.taskTimeoutMinutes / 60));

  return (
    <>
      {/* Parallel Execution Section */}
      <div className="settings-section">
        <h3>{t("settingsx.queue.parallel", "Parallel Task Execution")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.queue.parallelDesc",
            "Control how many tasks can run simultaneously. Higher values allow more parallel work but use more system resources.",
          )}
        </p>

        <div className="settings-slider-group">
          <label>{t("zl16.queue.maxConcurrent", "Maximum concurrent tasks:")}</label>
          <div className="slider-with-value">
            <input
              type="range"
              className="settings-slider"
              min={1}
              max={20}
              value={settings.maxConcurrentTasks}
              disabled={saving}
              onChange={(e) => {
                setSaved(false);
                setSaveError(null);
                setSettings({ ...settings, maxConcurrentTasks: parseInt(e.target.value) });
              }}
            />
            <span className="slider-value">{settings.maxConcurrentTasks}</span>
          </div>
        </div>

        <p className="settings-hint">
          {t(
            "zl16.queue.maxConcurrentHint",
            "Default: 8. Tasks beyond this limit will be queued and start automatically when a slot becomes available.",
          )}
        </p>
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.queue.watchdog", "Task Session Watchdog")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.queue.watchdogDesc",
            "This timeout is a last-resort watchdog for genuinely stuck task sessions. It is not a per-step or per-message limit.",
          )}
        </p>

        <div className="settings-slider-group">
          <label>{t("zl16.queue.watchdogTimeout", "Watchdog timeout:")}</label>
          <div className="slider-with-value">
            <input
              type="range"
              className="settings-slider"
              min={1}
              max={24}
              value={timeoutHours}
              disabled={saving}
              onChange={(e) => {
                setSaved(false);
                setSaveError(null);
                setSettings({
                  ...settings,
                  taskTimeoutMinutes: Math.min(
                    MAX_QUEUE_TASK_TIMEOUT_MINUTES,
                    parseInt(e.target.value) * 60,
                  ),
                });
              }}
            />
            <span className="slider-value">
              {timeoutHours}{" "}
              {timeoutHours === 1 ? t("zl16.queue.hour", "hour") : t("zl16.queue.hours", "hours")}
            </span>
          </div>
        </div>

        <p className="settings-hint">
          {t(
            "zl16.queue.watchdogHint",
            "Default: 24 hours. Long-running interactive tasks can continue across multiple follow-ups without being cut off by the old 60-minute timeout.",
          )}
        </p>
      </div>

      <WatchdogSettingsSection />

      {/* Queue Behavior Info Section */}
      <div className="settings-section">
        <h3>{t("settingsx.queue.behavior", "Queue Behavior")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.queue.behaviorDesc",
            "When you create more tasks than the concurrency limit allows, extra tasks are placed in a queue.",
          )}
        </p>

        <ul className="settings-info-list">
          <li>
            <strong>{t("zl16.queue.fifoOrder", "FIFO Order:")}</strong>{" "}
            {t(
              "zl16.queue.fifoDesc",
              "Tasks are processed in the order they were created (first-in, first-out).",
            )}
          </li>
          <li>
            <strong>{t("zl16.queue.autoStart", "Auto-Start:")}</strong>{" "}
            {t(
              "zl16.queue.autoStartDesc",
              "Queued tasks automatically start when a running task completes.",
            )}
          </li>
          <li>
            <strong>{t("zl16.queue.persistence", "Persistence:")}</strong>{" "}
            {t(
              "zl16.queue.persistenceDesc",
              "Queued tasks are saved and will resume after app restart.",
            )}
          </li>
          <li>
            <strong>{t("zl16.queue.cancelAnytime", "Cancel Anytime:")}</strong>{" "}
            {t(
              "zl16.queue.cancelAnytimeDesc",
              "You can cancel queued tasks from the queue panel before they start.",
            )}
          </li>
          <li>
            <strong>{t("zl16.queue.stuckRecovery", "Stuck-Task Recovery:")}</strong>{" "}
            {t(
              "zl16.queue.stuckRecoveryDesc",
              "The session watchdog only exists to clean up runs that hang for an unusually long time.",
            )}
          </li>
        </ul>
      </div>

      {/* Actions */}
      <div className="settings-actions">
        <button className="button-secondary" onClick={handleReset} disabled={saving}>
          {t("settingsx.queue.reset", "Reset to Default")}
        </button>
        <button className="button-primary" onClick={handleSave} disabled={saving}>
          {saving
            ? t("settingsx.queue.saving", "Saving...")
            : t("settingsx.queue.save", "Save Settings")}
        </button>
      </div>
      {(saveError || saved) && <QueueSettingsSaveFeedback error={saveError} saved={saved} />}
    </>
  );
}

export function QueueSettingsLoadFailure({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="settings-section" role="alert">
      <p className="settings-error">
        {t("zl16.queue.couldNotLoad", "Could not load queue settings: {message}", { message })}
      </p>
      <button className="button-secondary" onClick={onRetry}>
        {t("settingsx.queue.retry", "Retry")}
      </button>
    </div>
  );
}

export function QueueSettingsSaveFeedback({
  error,
  saved,
}: {
  error: string | null;
  saved: boolean;
}) {
  const { t } = useI18n();
  if (error)
    return (
      <p role="alert" className="settings-error">
        {error}
      </p>
    );
  if (saved)
    return (
      <p role="status" className="settings-description">
        {t("settingsx.queue.saved", "Queue settings saved.")}
      </p>
    );
  return null;
}
