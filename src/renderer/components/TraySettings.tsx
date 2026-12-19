import { useState, useEffect } from "react";
import { DictationSetupChecklist } from "./DictationSetupChecklist";
import { useI18n } from "../i18n";
import {
  NOTIFICATION_SOUND_NAMES,
  type CompletionNotificationMode,
  type NotificationSound,
  TraySettings as TraySettingsType,
} from "../../shared/types";

const COMPLETION_MODE_LABELS: Array<[CompletionNotificationMode, string, string]> = [
  ["never", "tray.completionNever", "Never"],
  ["unfocused", "tray.completionUnfocused", "When CoWork is in the background"],
  ["always", "tray.completionAlways", "Always"],
];

interface TraySettingsProps {
  onStatusChange?: (enabled: boolean) => void;
}

function detectPlatform(): string {
  if (window.electronAPI?.getPlatform) {
    return window.electronAPI.getPlatform();
  }
  if (typeof navigator === "undefined") {
    return "unknown";
  }
  const platform = navigator.platform.toLowerCase();
  if (platform.includes("win")) return "win32";
  if (platform.includes("mac")) return "darwin";
  return "linux";
}

export function TraySettings({ onStatusChange }: TraySettingsProps) {
  const [settings, setSettings] = useState<TraySettingsType | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { t } = useI18n();

  const [platform, setPlatform] = useState<string>(() => detectPlatform());
  const isMacOS = platform === "darwin";
  const supportsTraySettings = platform === "darwin" || platform === "win32";

  useEffect(() => {
    const detectedPlatform = detectPlatform();
    setPlatform(detectedPlatform);
    if (detectedPlatform === "darwin" || detectedPlatform === "win32") {
      void loadSettings();
    } else {
      setLoading(false);
    }
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const traySettings = await window.electronAPI.getTraySettings();
      setSettings(traySettings);
      onStatusChange?.(traySettings.enabled);
    } catch {
      setSettings(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (patch: Partial<TraySettingsType>) => {
    try {
      setSaving(true);
      const result = await window.electronAPI.saveTraySettings(patch);
      if (result.settings) {
        setSettings(result.settings);
        onStatusChange?.(result.settings.enabled);
      }
    } catch {
      await loadSettings();
    } finally {
      setSaving(false);
    }
  };

  const trayHeading = isMacOS
    ? t("tray.headingMenu", "Menu Bar")
    : t("tray.headingTray", "System Tray");
  const trayLabel = isMacOS ? t("tray.labelMenu", "menu bar") : t("tray.labelTray", "system tray");
  const trayIconOn = settings?.enabled ?? false;
  const alertsOn = settings?.showNotifications ?? true;

  if (!supportsTraySettings) {
    return (
      <div className="tray-settings">
        <div className="settings-section">
          <h3>{t("tray.heading", "Tray")}</h3>
          <div className="settings-warning">
            {t("tray.unavailable", "Tray settings are not available on this platform yet.")}
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="settings-loading">
        {t("tray.loadingSettings", "Loading {label} settings…", { label: trayLabel })}
      </div>
    );
  }

  return (
    <div className="tray-settings">
      <div className="settings-section">
        <h3>{trayHeading}</h3>
        <p className="settings-description">
          {isMacOS
            ? t(
                "tray.descMac",
                "Control where CoWork appears when it runs: the menu bar icon, the Dock, and banner alerts. Changes apply immediately.",
              )
            : t(
                "tray.descWin",
                "Control the system tray icon and banner notifications for task updates. Changes apply immediately.",
              )}
        </p>

        <div className="tray-settings-options">
          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {isMacOS
                    ? t("tray.showIconMenu", "Show menu bar icon")
                    : t("tray.showIconTray", "Show system tray icon")}
                </span>
                <p className="tray-settings-option-desc">
                  {isMacOS
                    ? t(
                        "tray.showIconDescMac",
                        "Adds the CoWork leopard to the menu bar for quick access. Off by default; the app still runs from the Dock, and Quick Task stays on ⇧⌘Space.",
                      )
                    : t(
                        "tray.showIconDescWin",
                        "Adds the CoWork leopard to the notification area for quick access. Off by default; Quick Task stays on Ctrl+Shift+Space.",
                      )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={trayIconOn}
                  onChange={(e) => void handleSave({ enabled: e.target.checked })}
                  disabled={saving}
                  aria-label={
                    isMacOS
                      ? t("tray.showIconMenu", "Show menu bar icon")
                      : t("tray.showIconTray", "Show system tray icon")
                  }
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          {isMacOS && (
            <div className="settings-form-group tray-settings-option">
              <div className="tray-settings-option-inner">
                <div className="tray-settings-option-text">
                  <span className="tray-settings-option-title">
                    {t("tray.showDockIcon", "Show Dock icon")}
                  </span>
                  <p className="tray-settings-option-desc">
                    {trayIconOn
                      ? t(
                          "tray.dockDescOn",
                          "While CoWork is open, show its icon in the Dock. Turn off if you prefer to work from the menu bar only (the Dock icon can still appear briefly when you focus the app).",
                        )
                      : t(
                          "tray.dockDescOff",
                          "The Dock icon stays while the menu bar icon is off, so CoWork can always be reopened.",
                        )}
                  </p>
                </div>
                <label className="settings-toggle tray-settings-toggle">
                  <input
                    type="checkbox"
                    checked={trayIconOn ? (settings?.showDockIcon ?? true) : true}
                    onChange={(e) => void handleSave({ showDockIcon: e.target.checked })}
                    disabled={saving || !trayIconOn}
                    aria-label={t("tray.showDockIcon", "Show Dock icon")}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            </div>
          )}

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.startMinimized", "Start with window closed")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.startMinimizedDesc",
                    "On launch, keep the main window hidden until you open it from the {label} menu or elsewhere.",
                    { label: trayLabel },
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={settings?.startMinimized ?? false}
                  onChange={(e) => void handleSave({ startMinimized: e.target.checked })}
                  disabled={saving}
                  aria-label={t("tray.startMinimizedAria", "Start with main window hidden")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.closeHides", "Close button hides, does not quit")}
                </span>
                <p className="tray-settings-option-desc">
                  {isMacOS || trayIconOn
                    ? t(
                        "tray.closeHidesDescOn",
                        "When you close the main window, CoWork keeps running in the background. Turn off to make the close button quit the app.",
                      )
                    : t(
                        "tray.closeHidesDescOff",
                        "Needs the system tray icon, which is how you reopen a hidden window. Without it, the close button quits CoWork.",
                      )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={isMacOS || trayIconOn ? (settings?.closeToTray ?? true) : false}
                  onChange={(e) => void handleSave({ closeToTray: e.target.checked })}
                  disabled={saving || (!isMacOS && !trayIconOn)}
                  aria-label={t(
                    "tray.closeHidesAria",
                    "Close window hides app instead of quitting",
                  )}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          {isMacOS && (
            <div className="settings-form-group tray-settings-option">
              <div className="tray-settings-option-inner">
                <div className="tray-settings-option-text">
                  <span className="tray-settings-option-title">
                    {t("tray.captureShortcut", "Capture the window in front with ⌘⇧2")}
                  </span>
                  <p className="tray-settings-option-desc">
                    {t(
                      "tray.captureDesc",
                      "From any app, ⌘⇧2 attaches a picture of the window in front, its title and page address to your message, and brings CoWork forward. Nothing is sent until you send the message. Needs Screen Recording permission.",
                    )}
                  </p>
                </div>
                <label className="settings-toggle tray-settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings?.windowCaptureShortcut ?? true}
                    onChange={(e) => void handleSave({ windowCaptureShortcut: e.target.checked })}
                    disabled={saving}
                    aria-label={t(
                      "tray.captureAria",
                      "Capture the window in front with Shift Command 2",
                    )}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            </div>
          )}

          {isMacOS && (
            <div className="settings-form-group tray-settings-option">
              <div className="tray-settings-option-inner">
                <div className="tray-settings-option-text">
                  <span className="tray-settings-option-title">
                    {t("tray.dictationTitle", "Dictate into any app with ⌃⇧Space")}
                  </span>
                  <p className="tray-settings-option-desc">
                    {t(
                      "tray.dictationDesc",
                      "In any text field, press ⌃⇧Space, speak, and press it again. CoWork writes down what you said and pastes it where your cursor is; Esc cancels. Your speech goes to the speech-to-text provider from Settings > Voice, even when voice mode is off. Needs Microphone and Accessibility permission; without Accessibility the text is copied for you to paste.",
                    )}
                  </p>
                </div>
                <label className="settings-toggle tray-settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings?.dictationShortcut ?? false}
                    onChange={(e) => void handleSave({ dictationShortcut: e.target.checked })}
                    disabled={saving}
                    aria-label={t(
                      "tray.dictationAria",
                      "Dictate into any app with Control Shift Space",
                    )}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
              {settings?.dictationShortcut && <DictationSetupChecklist enabled />}
            </div>
          )}

          {isMacOS && (
            <div className="settings-form-group tray-settings-option">
              <div className="tray-settings-option-inner">
                <div className="tray-settings-option-text">
                  <span className="tray-settings-option-title">
                    {t("tray.voiceTaskTitle", "Start or steer a session by voice with ⌃⇧Return")}
                  </span>
                  <p className="tray-settings-option-desc">
                    {t(
                      "tray.voiceTaskDesc",
                      "From any app, press ⌃⇧Return, say what you want done, and press it again. The pill shows what it heard for 3 seconds (Esc cancels), then CoWork starts a new session in the background, in your most recent workspace. While a session of yours is working, click the pill's “To:” chip to send your words to it instead. Spoken requests can't change CoWork's own settings or personality; type those. Speech goes to the speech-to-text provider from Settings > Voice. Needs Microphone permission.",
                    )}
                  </p>
                </div>
                <label className="settings-toggle tray-settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings?.voiceTaskShortcut ?? false}
                    onChange={(e) => void handleSave({ voiceTaskShortcut: e.target.checked })}
                    disabled={saving}
                    aria-label={t(
                      "tray.voiceTaskAria",
                      "Start or steer a session by voice with Control Shift Return",
                    )}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
              {settings?.voiceTaskShortcut && <DictationSetupChecklist enabled kind="voice_task" />}
            </div>
          )}

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.confirmQuit", "Ask before quitting while tasks run")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.confirmQuitDesc",
                    "Quitting stops any task that is still running. With this on, CoWork asks first.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={settings?.confirmQuitWhileRunning ?? true}
                  onChange={(e) => void handleSave({ confirmQuitWhileRunning: e.target.checked })}
                  disabled={saving}
                  aria-label={t("tray.confirmQuit", "Ask before quitting while tasks run")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.keepAwake", "Keep the computer awake while tasks run")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.keepAwakeDesc",
                    "Stops the computer from going to sleep on its own while a task is running. The display can still sleep, and closing the lid still puts it to sleep.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={settings?.preventSleepWhileRunning ?? true}
                  onChange={(e) => void handleSave({ preventSleepWhileRunning: e.target.checked })}
                  disabled={saving}
                  aria-label={t("tray.keepAwake", "Keep the computer awake while tasks run")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.bannerNotifications", "Banner notifications")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.bannerDesc",
                    "Show short alerts for task updates, completions, and items that need your attention.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={settings?.showNotifications ?? true}
                  onChange={(e) => void handleSave({ showNotifications: e.target.checked })}
                  disabled={saving}
                  aria-label={t("tray.bannerAria", "Show banner notifications")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.whenTaskFinishes", "When a task finishes")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.whenTaskFinishesDesc",
                    "Alert you when a task you started finishes or fails. Scheduled tasks and bots follow their own notification settings.",
                  )}
                </p>
              </div>
              <select
                className="settings-select tray-settings-select"
                value={settings?.completionNotifications ?? "unfocused"}
                onChange={(e) =>
                  void handleSave({
                    completionNotifications: e.target.value as CompletionNotificationMode,
                  })
                }
                disabled={saving || !alertsOn}
                aria-label={t("tray.whenTaskFinishes", "When a task finishes")}
              >
                {COMPLETION_MODE_LABELS.map(([value, key, fallback]) => (
                  <option key={value} value={value}>
                    {t(key, fallback)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.approvalAlerts", "Approval alerts")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.approvalAlertsDesc",
                    "Alert you when a task is waiting for your approval. The request stays in your inbox either way.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={alertsOn && (settings?.showApprovalNotifications ?? true)}
                  onChange={(e) => void handleSave({ showApprovalNotifications: e.target.checked })}
                  disabled={saving || !alertsOn}
                  aria-label={t("tray.approvalAlertsAria", "Show approval alerts")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.questionAlerts", "Question alerts")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.questionAlertsDesc",
                    "Alert you when a task asks a question or pauses for your input. The question stays in your inbox either way.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={alertsOn && (settings?.showQuestionNotifications ?? true)}
                  onChange={(e) => void handleSave({ showQuestionNotifications: e.target.checked })}
                  disabled={saving || !alertsOn}
                  aria-label={t("tray.questionAlertsAria", "Show question alerts")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.alertSound", "Alert sound")}
                </span>
                <p className="tray-settings-option-desc">
                  {isMacOS
                    ? t(
                        "tray.alertSoundDescMac",
                        "The sound an alert plays. System default follows your macOS notification settings.",
                      )
                    : t(
                        "tray.alertSoundDescWin",
                        "Whether an alert plays the system notification sound.",
                      )}
                </p>
              </div>
              <select
                className="settings-select tray-settings-select"
                value={settings?.notificationSound ?? "default"}
                onChange={(e) =>
                  void handleSave({ notificationSound: e.target.value as NotificationSound })
                }
                disabled={saving || !alertsOn}
                aria-label={t("tray.alertSound", "Alert sound")}
              >
                <option value="default">{t("tray.soundDefault", "System default")}</option>
                <option value="none">{t("tray.soundNone", "None")}</option>
                {isMacOS &&
                  NOTIFICATION_SOUND_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="settings-form-group tray-settings-option">
            <div className="tray-settings-option-inner">
              <div className="tray-settings-option-text">
                <span className="tray-settings-option-title">
                  {t("tray.approvalSaved", "Approval saved notifications")}
                </span>
                <p className="tray-settings-option-desc">
                  {t(
                    "tray.approvalSavedDesc",
                    "Show a banner when an approval decision is saved for reuse, such as after using allow once or approve all. Off by default.",
                  )}
                </p>
              </div>
              <label className="settings-toggle tray-settings-toggle">
                <input
                  type="checkbox"
                  checked={settings?.showApprovalSavedNotifications ?? false}
                  onChange={(e) =>
                    void handleSave({ showApprovalSavedNotifications: e.target.checked })
                  }
                  disabled={saving}
                  aria-label={t("tray.approvalSavedAria", "Show approval saved notifications")}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="settings-section tray-settings-features">
        <h4>
          {t("tray.featuresTitle", "What you get from the {label} icon", { label: trayHeading })}
        </h4>
        <div className="settings-callout info">
          <ul style={{ margin: "8px 0 0 0", paddingLeft: "20px" }}>
            <li>
              <strong>{t("tray.featureOpenMenu", "Open the menu:")}</strong>{" "}
              {t(
                "tray.featureOpenMenuDesc",
                "click the CoWork icon in the {label} to open the menu (channels, workspaces, quick task, window show/hide, settings, quit).",
                { label: trayLabel },
              )}
            </li>
            <li>
              <strong>{t("tray.featureShowHide", "Show or hide the window:")}</strong>{" "}
              {t(
                "tray.featureShowHideDesc",
                "choose “Show Window” or “Hide Window” from that menu.",
              )}
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
