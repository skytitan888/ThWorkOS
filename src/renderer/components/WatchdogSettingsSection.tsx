import { useEffect, useState } from "react";
import type { WatchdogSettings } from "../../shared/types";
import { useI18n } from "../i18n";

/**
 * Settings > Automations > Queue: the watchdog control loop. Each toggle saves at once; the
 * section stays hidden on hosts that do not offer the watchdog settings.
 */
export function WatchdogSettingsSection() {
  const api = window.electronAPI;
  const { t } = useI18n();
  const supported =
    typeof api?.getWatchdogSettings === "function" &&
    typeof api?.saveWatchdogSettings === "function";
  const [settings, setSettings] = useState<WatchdogSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    api
      .getWatchdogSettings()
      .then((loaded) => {
        if (!cancelled) setSettings(loaded);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t("zl7.watchdog.loadError", "Watchdog settings could not be loaded."),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api, supported]);

  if (!supported) return null;

  const save = async (patch: Partial<WatchdogSettings>) => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    try {
      const result = await api.saveWatchdogSettings(patch);
      if (!result?.success)
        throw new Error(
          t("zl7.watchdog.saveUnconfirmed", "The host did not confirm the watchdog settings save."),
        );
      setSettings(result.settings);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("zl7.watchdog.saveError", "Watchdog settings could not be saved."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-section">
      <h3>{t("zl7.watchdog.title", "Progress Watchdog")}</h3>
      <p className="settings-description">
        {t(
          "zl7.watchdog.desc",
          "A separate check that runs every {minutes} minutes. It recovers tasks stalled by infrastructure problems (lost executors, stuck retries, provider outages) and asks your cheapest model whether long-running tasks still make progress. A task that drifts gets a steering note first; if it keeps drifting, it is paused and you are notified. Every decision is written to the task's activity log.",
          { minutes: settings?.intervalMinutes ?? 5 },
        )}
      </p>

      {settings && (
        <>
          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("zl7.watchdog.watchRunning", "Watch running tasks")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  aria-label={t("zl7.watchdog.watchRunning", "Watch running tasks")}
                  checked={settings.enabled}
                  disabled={saving}
                  onChange={(event) => void save({ enabled: event.target.checked })}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "zl7.watchdog.watchHint",
                "Off by default. Checks start {after} minutes into a task; a task silent for {stall} minutes counts as stalled.",
                { after: settings.progressCheckAfterMinutes, stall: settings.stallMinutes },
              )}
            </p>
          </div>

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>
                {t("zl7.watchdog.allowCancel", "Allow cancelling a task that keeps drifting")}
              </span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  aria-label={t(
                    "zl7.watchdog.allowCancel",
                    "Allow cancelling a task that keeps drifting",
                  )}
                  checked={settings.allowCancel}
                  disabled={saving || !settings.enabled}
                  onChange={(event) => void save({ allowCancel: event.target.checked })}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "zl7.watchdog.allowCancelHint",
                "Without this, the watchdog only nudges and pauses. With it, a task that drifts again after being paused once is cancelled.",
              )}
            </p>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="settings-error">
          {error}
        </p>
      )}
    </div>
  );
}
