import { useCallback, useEffect, useState } from "react";
import type { AndroidPhoneStatus } from "../../shared/android-phone";
import { hasHostMethods } from "../host/browser-capabilities";
import { useI18n } from "../i18n";

export function AndroidPhoneSettings() {
  const [status, setStatus] = useState<AndroidPhoneStatus>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useI18n();
  const refresh = useCallback(async () => {
    try {
      setStatus(await window.electronAPI.getAndroidPhoneStatus());
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }, []);
  useEffect(() => {
    if (hasHostMethods("getAndroidPhoneStatus")) void refresh();
  }, [refresh]);
  if (!hasHostMethods("getAndroidPhoneStatus")) return null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="settings-section"
      aria-label={t("zl7.android.sectionAria", "Android phone control")}
    >
      <h3>{t("zl7.android.title", "Android phone")}</h3>
      <p className="settings-description">
        {t(
          "zl7.android.desc1",
          "Control a selected Android phone or emulator through phone-harness. Screen access and each input ask for approval; input approval also covers its readback. Screenshots and visible text are shared with the task\u2019s model. Passwords, PINs and verification codes require your input.",
        )}
      </p>
      <p className="settings-description">
        {t(
          "zl7.android.desc2",
          "Connect by USB, enable USB debugging and approve this computer on the phone. An offline or unauthorized device cannot be controlled. Select a device below; CoWork never substitutes another phone.",
        )}
      </p>
      {(error || status?.error) && (
        <div className="settings-error" role="alert">
          {error || status?.error}
        </div>
      )}
      <div className="settings-field">
        <label htmlFor="android-phone-device">
          {t("zl7.android.selectedLabel", "Selected device")}
        </label>
        <select
          id="android-phone-device"
          disabled={busy || !status}
          value={status?.settings.deviceId ?? ""}
          onChange={(e) =>
            void run(() =>
              window.electronAPI.saveAndroidPhoneSettings({
                enabled: false,
                ...(e.target.value ? { deviceId: e.target.value } : {}),
              }),
            )
          }
        >
          <option value="">{t("zl7.android.chooseDevice", "Choose an Android device")}</option>
          {status?.settings.deviceId &&
            !status.devices.some((d) => d.id === status.settings.deviceId) && (
              <option value={status.settings.deviceId}>
                {t("zl7.android.disconnected", "{device} \u2014 disconnected", {
                  device: status.settings.deviceId,
                })}
              </option>
            )}
          {status?.devices.map((d) => (
            <option key={d.id} value={d.id}>
              {t("zl7.android.deviceOption", "{model} \u00b7 {id} \u2014 {state}", {
                model: d.model,
                id: d.id,
                state: d.state,
              })}
            </option>
          ))}
        </select>
      </div>
      <label className="settings-description">
        <input
          type="checkbox"
          checked={status?.settings.enabled ?? false}
          disabled={busy || !status?.settings.deviceId || !status.runtimeInstalled}
          onChange={(e) =>
            void run(() =>
              window.electronAPI.saveAndroidPhoneSettings({
                ...status!.settings,
                enabled: e.target.checked,
              }),
            )
          }
        />{" "}
        {t("zl7.android.enableLabel", "Enable control of this device")}
      </label>
      <p className="settings-description">
        {t(
          "zl7.android.runtimeLine",
          "Runtime: {status}. Installation uses uv and Python 3.12. Telemetry is disabled. No phone app is installed.",
          {
            status: status?.runtimeInstalled
              ? t("zl7.android.runtimeInstalled", "phone-harness 0.3.2 installed")
              : t("zl7.android.runtimeNotInstalled", "Not installed"),
          },
        )}
      </p>
      <div className="computer-use-active-actions">
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={() => void run(() => window.electronAPI.installAndroidPhoneRuntime())}
        >
          {busy
            ? t("zl7.android.working", "Working\u2026")
            : t("zl7.android.installRepair", "Install / repair runtime")}
        </button>
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          {t("zl7.android.refreshDevices", "Refresh devices")}
        </button>
        <button
          type="button"
          className="button-secondary"
          onClick={() => void run(() => window.electronAPI.stopAndroidPhone())}
        >
          {t("zl7.android.stopActivity", "Stop phone activity")}
        </button>
      </div>
      <p className="settings-description">
        {t(
          "zl7.android.stopNote",
          "Stop disables phone control and interrupts local work; an action may already have reached the phone. CoWork keeps uncertain actions for reconciliation and does not repeat them. Enable control again to continue.",
        )}
      </p>
    </section>
  );
}
