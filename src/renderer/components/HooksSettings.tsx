import { useState, useEffect } from "react";
import type {
  HooksSettingsData,
  HooksStatus,
  GmailHooksSettingsData,
  ResendHooksSettingsData,
} from "../../shared/types";
import { hookMappingRevision } from "./automation-library";
import { useI18n } from "../i18n";

export function HooksSettings({ focusHookId }: { focusHookId?: string }) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<HooksSettingsData | null>(null);
  const [status, setStatus] = useState<HooksStatus | null>(null);
  const [gmailStatus, setGmailStatus] = useState<{
    configured: boolean;
    running: boolean;
    account?: string;
    topic?: string;
    gogAvailable: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Gmail configuration state
  const [gmailAccount, setGmailAccount] = useState("");
  const [gmailTopic, setGmailTopic] = useState("");
  const [resendWebhookSecret, setResendWebhookSecret] = useState("");
  const [resendAllowUnsafe, setResendAllowUnsafe] = useState(false);

  useEffect(() => {
    loadSettings();
    loadStatus();
    loadGmailStatus();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await window.electronAPI.getHooksSettings();
      setSettings(data);
      if (data.gmail) {
        setGmailAccount(data.gmail.account || "");
        setGmailTopic(data.gmail.topic || "");
      }
      if (data.resend) {
        setResendWebhookSecret(data.resend.webhookSecret || "");
        setResendAllowUnsafe(Boolean(data.resend.allowUnsafeExternalContent));
      }
    } catch (err) {
      console.error("Failed to load hooks settings:", err);
      setError(t("zl9.hooks.loadFailed", "Failed to load hooks settings"));
    } finally {
      setLoading(false);
    }
  };

  const loadStatus = async () => {
    try {
      const data = await window.electronAPI.getHooksStatus();
      setStatus(data);
    } catch (err) {
      console.error("Failed to load hooks status:", err);
    }
  };

  const loadGmailStatus = async () => {
    try {
      const data = await window.electronAPI.getGmailHooksStatus();
      setGmailStatus(data);
    } catch (err) {
      console.error("Failed to load Gmail status:", err);
    }
  };

  const handleEnableHooks = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await window.electronAPI.enableHooks();
      if (result.gmailWatcherError) {
        setSuccess(
          t(
            "zl9.hooks.enabledButGmailFailed",
            "Webhooks enabled, but Gmail watcher failed: {error}",
            { error: result.gmailWatcherError },
          ),
        );
      } else {
        setSuccess(t("zl9.hooks.enabledSuccess", "Webhooks enabled successfully"));
      }
      await loadSettings();
      await loadStatus();
    } catch (err: Any) {
      setError(err.message || t("zl9.hooks.enableFailed", "Failed to enable webhooks"));
    } finally {
      setSaving(false);
    }
  };

  const handleDisableHooks = async () => {
    setSaving(true);
    setError(null);
    try {
      await window.electronAPI.disableHooks();
      setSuccess(t("zl9.hooks.disabled", "Webhooks disabled"));
      await loadSettings();
      await loadStatus();
      await loadGmailStatus();
    } catch (err: Any) {
      setError(err.message || t("zl9.hooks.disableFailed", "Failed to disable webhooks"));
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateToken = async () => {
    if (
      !confirm(
        t(
          "zl9.hooks.confirmRegenerate",
          "This will invalidate all existing webhook clients. Continue?",
        ),
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await window.electronAPI.regenerateHookToken();
      // Show the new token in an alert so user can copy it (it won't be visible after refresh)
      alert(
        t(
          "zl9.hooks.newTokenAlert",
          "New token generated:\n\n{token}\n\nCopy this token now - it won't be shown again.",
          { token: result.token },
        ),
      );
      setSuccess(t("zl9.hooks.tokenRegenerated", "Token regenerated successfully."));
      await loadSettings();
    } catch (err: Any) {
      setError(err.message || t("zl9.hooks.regenerateFailed", "Failed to regenerate token"));
    } finally {
      setSaving(false);
    }
  };

  const handleConfigureGmail = async () => {
    if (!gmailAccount.trim()) {
      setError(t("zl9.hooks.accountRequired", "Gmail account is required"));
      return;
    }
    if (!gmailTopic.trim()) {
      setError(t("zl9.hooks.topicRequired", "Pub/Sub topic is required"));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const config: GmailHooksSettingsData = {
        account: gmailAccount.trim(),
        topic: gmailTopic.trim(),
      };
      await window.electronAPI.configureGmailHooks(config);
      setSuccess(t("zl9.hooks.gmailConfigured", "Gmail hooks configured"));
      await loadSettings();
      await loadGmailStatus();
    } catch (err: Any) {
      setError(
        err.message || t("zl9.hooks.configureGmailFailed", "Failed to configure Gmail hooks"),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfigureResend = async () => {
    if (!settings?.enabled) {
      setError(t("zl9.hooks.enableFirst", "Enable webhooks first"));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const resendConfig: ResendHooksSettingsData = {
        allowUnsafeExternalContent: resendAllowUnsafe,
      };

      const secret = resendWebhookSecret.trim();
      if (secret !== "***configured***") {
        resendConfig.webhookSecret = secret;
      }

      const presetSet = new Set(settings.presets || []);
      presetSet.add("resend");

      await window.electronAPI.saveHooksSettings({
        presets: Array.from(presetSet),
        resend: resendConfig,
      });

      setSuccess(t("zl9.hooks.resendConfigured", "Resend inbound webhook preset configured"));
      await loadSettings();
      await loadStatus();
    } catch (err: Any) {
      setError(
        err.message ||
          t("zl9.hooks.configureResendFailed", "Failed to configure Resend webhook preset"),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartGmailWatcher = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await window.electronAPI.startGmailWatcher();
      if (result.ok) {
        setSuccess(t("zl9.hooks.watcherStarted", "Gmail watcher started"));
      } else {
        setError(
          result.error || t("zl9.hooks.startWatcherFailed", "Failed to start Gmail watcher"),
        );
      }
      await loadGmailStatus();
    } catch (err: Any) {
      setError(err.message || t("zl9.hooks.startWatcherFailed", "Failed to start Gmail watcher"));
    } finally {
      setSaving(false);
    }
  };

  const handleStopGmailWatcher = async () => {
    setSaving(true);
    setError(null);
    try {
      await window.electronAPI.stopGmailWatcher();
      setSuccess(t("zl9.hooks.watcherStopped", "Gmail watcher stopped"));
      await loadGmailStatus();
    } catch (err: Any) {
      setError(err.message || t("zl9.hooks.stopWatcherFailed", "Failed to stop Gmail watcher"));
    } finally {
      setSaving(false);
    }
  };

  // Clear success/error messages after delay
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.hooks.loading", "Loading hooks settings...")}
      </div>
    );
  }

  const isEnabled = settings?.enabled && status?.serverRunning;
  const focusParts = focusHookId ? /^legacy:([^:]+):(\d+)$/.exec(focusHookId) : null;
  const hookMappings = settings?.mappings || [];
  const isCurrentLegacyReference =
    Boolean(focusParts && settings) && hookMappingRevision(hookMappings) === focusParts?.[1];
  const focusedHook =
    hookMappings.find((mapping) => mapping.id === focusHookId) ||
    (isCurrentLegacyReference && focusParts
      ? hookMappings[Number(focusParts[2])]?.id
        ? undefined
        : hookMappings[Number(focusParts[2])]
      : undefined);

  return (
    <div className="settings-subsection">
      {focusHookId && (
        <div className="settings-message" role="status">
          {focusedHook ? (
            <>
              {t("zl9.hooks.selectedRule", "Selected webhook rule:")}{" "}
              <strong>{focusedHook.name || focusHookId}</strong>
              {focusedHook.match?.path
                ? t("zl9.hooks.rulePath", " · {path}", { path: focusedHook.match.path })
                : ""}
              .{" "}
              {t(
                "zl9.hooks.selectedRuleNote",
                "This page manages the shared webhook receiver; it does not edit individual rules.",
              )}
            </>
          ) : (
            <>
              {t(
                "zl9.hooks.ruleUnavailable",
                "Webhook rule {id} is no longer available at the selected configuration revision.",
                { id: focusHookId },
              )}
            </>
          )}
        </div>
      )}
      {/* Status Messages */}
      {success && (
        <div className="settings-message success">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          {success}
        </div>
      )}
      {error && (
        <div className="settings-message error">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      {/* Webhooks Section */}
      <div className="settings-section">
        <h3>{t("settingsx.hooks.title", "Webhooks")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.hooks.desc",
            "Enable webhook endpoints to trigger tasks from external services. The webhook server listens for HTTP requests and can create tasks based on incoming data.",
          )}
        </p>

        {/* Status Indicator */}
        <div className="hooks-status">
          <div className="status-indicator">
            <span className={`status-dot ${isEnabled ? "connected" : "disconnected"}`} />
            <span>
              {isEnabled
                ? t("zl9.hooks.serverRunning", "Server Running")
                : t("zl9.hooks.serverStopped", "Server Stopped")}
            </span>
          </div>
          {status?.serverAddress && (
            <span className="status-address">
              http://{status.serverAddress.host}:{status.serverAddress.port}
            </span>
          )}
        </div>

        {/* Enable/Disable Button */}
        <div className="settings-row">
          <button
            className={`settings-button ${isEnabled ? "danger" : "primary"}`}
            onClick={isEnabled ? handleDisableHooks : handleEnableHooks}
            disabled={saving}
          >
            {saving
              ? t("settingsx.hooks.processing", "Processing...")
              : isEnabled
                ? t("settingsx.hooks.disable", "Disable Webhooks")
                : t("settingsx.hooks.enable", "Enable Webhooks")}
          </button>
        </div>

        {/* Token Configuration */}
        {settings?.enabled && (
          <div className="hooks-token-section">
            <div className="settings-row">
              <label>{t("zl9.hooks.authToken", "Authentication Token")}</label>
              <div className="token-display">
                <code>{settings.token || t("zl9.hooks.notConfigured", "(not configured)")}</code>
                <button
                  className="settings-button small"
                  onClick={handleRegenerateToken}
                  disabled={saving}
                >
                  {t("settingsx.hooks.regenerate", "Regenerate")}
                </button>
              </div>
            </div>
            <p className="settings-hint">
              {t("zl9.hooks.tokenHint1", "Include this token in webhook requests via")}{" "}
              <code>Authorization: Bearer &lt;token&gt;</code>{" "}
              {t("zl9.hooks.tokenHint2", "header or")} <code>X-CoWork-Token</code>{" "}
              {t("zl9.hooks.tokenHint3", "header.")}
            </p>
          </div>
        )}
      </div>

      {/* Webhook Endpoints */}
      {settings?.enabled && (
        <div className="settings-section">
          <h3>{t("settingsx.hooks.endpoints", "Available Endpoints")}</h3>
          <div className="endpoints-list">
            <div className="endpoint-item">
              <code>POST /hooks/wake</code>
              <span className="endpoint-desc">
                {t("zl9.hooks.endpointWake", "Enqueue a system event")}
              </span>
            </div>
            <div className="endpoint-item">
              <code>POST /hooks/agent</code>
              <span className="endpoint-desc">
                {t("zl9.hooks.endpointAgent", "Run an isolated agent task")}
              </span>
            </div>
            {settings.presets.includes("gmail") && (
              <div className="endpoint-item">
                <code>POST /hooks/gmail</code>
                <span className="endpoint-desc">
                  {t("zl9.hooks.endpointGmail", "Gmail Pub/Sub notifications (preset)")}
                </span>
              </div>
            )}
            {settings.presets.includes("resend") && (
              <div className="endpoint-item">
                <code>POST /hooks/resend</code>
                <span className="endpoint-desc">
                  {t("zl9.hooks.endpointResend", "Inbound email events via Resend webhook preset")}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Gmail Pub/Sub Section */}
      <div className="settings-section">
        <h3>{t("zl9.hooks.gmailPubSub", "Gmail Pub/Sub")}</h3>
        <p className="settings-description">
          {t(
            "zl9.hooks.gmailDesc1",
            "Receive notifications when emails arrive in your Gmail inbox. Requires",
          )}{" "}
          <a href="https://gogcli.sh/" target="_blank" rel="noopener noreferrer">
            gog (gogcli)
          </a>{" "}
          {t("zl9.hooks.gmailDesc2", "to be installed and configured.")}
        </p>

        {/* gog availability status */}
        <div className="hooks-status">
          <div className="status-indicator">
            <span className={`status-dot ${gmailStatus?.gogAvailable ? "connected" : "error"}`} />
            <span>
              {gmailStatus?.gogAvailable
                ? t("zl9.hooks.gogAvailable", "gog CLI available")
                : t("zl9.hooks.gogNotFound", "gog CLI not found (install from gogcli.sh)")}
            </span>
          </div>
        </div>

        {/* Gmail Watcher Status */}
        {gmailStatus?.running && (
          <div className="hooks-status">
            <div className="status-indicator">
              <span className="status-dot connected" />
              <span>
                {t("zl9.hooks.watcherRunning", "Gmail watcher running for {account}", {
                  account: gmailStatus.account ?? "",
                })}
              </span>
            </div>
          </div>
        )}

        {/* Gmail Configuration */}
        <div className="settings-row">
          <label>{t("zl9.hooks.gmailAccountLabel", "Gmail Account")}</label>
          <input
            type="email"
            value={gmailAccount}
            onChange={(e) => setGmailAccount(e.target.value)}
            placeholder="your-email@gmail.com"
            disabled={saving || !settings?.enabled}
          />
        </div>

        <div className="settings-row">
          <label>{t("zl9.hooks.pubSubTopic", "Pub/Sub Topic")}</label>
          <input
            type="text"
            value={gmailTopic}
            onChange={(e) => setGmailTopic(e.target.value)}
            placeholder="projects/your-project/topics/gmail-watch"
            disabled={saving || !settings?.enabled}
          />
          <p className="settings-hint">
            {t("zl9.hooks.topicHint", "Full topic path from your GCP project.")}
          </p>
        </div>

        {/* Gmail Actions */}
        <div className="settings-row button-row">
          <button
            className="settings-button"
            onClick={handleConfigureGmail}
            disabled={saving || !settings?.enabled || !gmailAccount.trim() || !gmailTopic.trim()}
          >
            {saving
              ? t("settingsx.hooks.saving", "Saving...")
              : t("settingsx.hooks.saveGmail", "Save Gmail Configuration")}
          </button>

          {gmailStatus?.configured && (
            <>
              {gmailStatus.running ? (
                <button
                  className="settings-button danger"
                  onClick={handleStopGmailWatcher}
                  disabled={saving}
                >
                  {t("settingsx.hooks.stopWatcher", "Stop Watcher")}
                </button>
              ) : (
                <button
                  className="settings-button primary"
                  onClick={handleStartGmailWatcher}
                  disabled={saving || !settings?.enabled || !gmailStatus.gogAvailable}
                >
                  {t("settingsx.hooks.startWatcher", "Start Watcher")}
                </button>
              )}
            </>
          )}
        </div>

        {!settings?.enabled && (
          <p className="settings-hint warning">
            {t("zl9.hooks.enableFirstGmail", "Enable webhooks first to configure Gmail Pub/Sub.")}
          </p>
        )}
      </div>

      {/* Resend Inbound Section */}
      <div className="settings-section">
        <h3>{t("settingsx.hooks.resend", "Resend Inbound Webhook")}</h3>
        <p className="settings-description">
          {t(
            "zl9.hooks.resendDesc",
            "Configure a preset mapping for inbound email webhooks. Use this endpoint when creating a webhook:",
          )}
        </p>
        <div className="hooks-status">
          <div className="status-indicator">
            <span
              className={`status-dot ${settings?.presets.includes("resend") ? "connected" : "disconnected"}`}
            />
            <span>
              {settings?.presets.includes("resend")
                ? t("zl9.hooks.presetEnabled", "Preset enabled")
                : t("zl9.hooks.presetDisabled", "Preset not enabled")}
            </span>
          </div>
          <span className="status-address">POST /hooks/resend</span>
        </div>

        <p className="settings-hint">
          {t(
            "zl9.hooks.providerSetup",
            "For provider setup, append your hooks token in the URL query:",
          )}
          <br />
          <code>https://YOUR_HOST/hooks/resend?token=YOUR_TOKEN</code>
        </p>

        <div className="settings-row">
          <label>{t("zl9.hooks.signingSecret", "Webhook Signing Secret (optional)")}</label>
          <input
            type="password"
            value={resendWebhookSecret}
            onChange={(e) => setResendWebhookSecret(e.target.value)}
            placeholder="whsec_..."
            disabled={saving || !settings?.enabled}
          />
          <p className="settings-hint">
            {t(
              "zl9.hooks.svixHint",
              "If provided, CoWork verifies Svix signature headers before processing webhook events.",
            )}
          </p>
        </div>

        <div className="settings-row">
          <label className="registry-verified-checkbox">
            <input
              type="checkbox"
              checked={resendAllowUnsafe}
              onChange={(e) => setResendAllowUnsafe(e.target.checked)}
              disabled={saving || !settings?.enabled}
            />
            {t("zl9.hooks.allowUnsafe", "Allow unsafe external content in mapped tasks")}
          </label>
        </div>

        <div className="settings-row button-row">
          <button
            className="settings-button"
            onClick={handleConfigureResend}
            disabled={saving || !settings?.enabled}
          >
            {saving
              ? t("settingsx.hooks.saving2", "Saving...")
              : t("settingsx.hooks.saveResend", "Save Resend Configuration")}
          </button>
        </div>

        {!settings?.enabled && (
          <p className="settings-hint warning">
            {t(
              "zl9.hooks.enableFirstResend",
              "Enable webhooks first to configure the Resend preset.",
            )}
          </p>
        )}
      </div>

      {/* Usage Examples */}
      <div className="settings-section">
        <h3>{t("settingsx.hooks.examples", "Usage Examples")}</h3>
        <div className="code-example">
          <p className="example-title">{t("zl9.hooks.exampleAgent", "Trigger an agent task:")}</p>
          <pre>
            {`curl -X POST http://127.0.0.1:${settings?.port || 9877}/hooks/agent \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -H 'Content-Type: application/json' \\
  -d '{"message": "Summarize my inbox", "name": "Email"}'`}
          </pre>
        </div>

        <div className="code-example">
          <p className="example-title">{t("zl9.hooks.exampleWake", "Wake the agent:")}</p>
          <pre>
            {`curl -X POST http://127.0.0.1:${settings?.port || 9877}/hooks/wake \\
  -H 'X-CoWork-Token: YOUR_TOKEN' \\
  -H 'Content-Type: application/json' \\
  -d '{"text": "New event received", "mode": "now"}'`}
          </pre>
        </div>

        <div className="code-example">
          <p className="example-title">
            {t("zl9.hooks.exampleResend", "Inbound email webhook (Resend preset):")}
          </p>
          <pre>
            {`curl -X POST "http://127.0.0.1:${settings?.port || 9877}/hooks/resend?token=YOUR_TOKEN" \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"email.received","data":{"from":"sender@example.com","to":"inbox@example.com","subject":"Hello","email_id":"abc123","text":"Hi there"}}'`}
          </pre>
        </div>
      </div>

      <style>{`
        .hooks-status {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 16px;
          padding: 8px 12px;
          background: var(--color-bg-secondary);
          border-radius: 6px;
        }

        .status-indicator {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }

        .status-dot.connected {
          background: #10b981;
        }

        .status-dot.disconnected {
          background: #6b7280;
        }

        .status-dot.error {
          background: #ef4444;
        }

        .status-address {
          font-family: var(--font-mono);
          font-size: 12px;
          color: var(--color-text-secondary);
        }

        .hooks-token-section {
          margin-top: 16px;
          padding: 12px;
          background: var(--color-bg-secondary);
          border-radius: 6px;
        }

        .token-display {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .token-display code {
          flex: 1;
          padding: 6px 10px;
          background: var(--color-bg-primary);
          border-radius: 4px;
          font-size: 12px;
          word-break: break-all;
        }

        .endpoints-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .endpoint-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 12px;
          background: var(--color-bg-secondary);
          border-radius: 6px;
        }

        .endpoint-item code {
          font-family: var(--font-mono);
          font-size: 13px;
          color: var(--color-accent);
        }

        .endpoint-desc {
          font-size: 13px;
          color: var(--color-text-secondary);
        }

        .button-row {
          display: flex;
          gap: 12px;
        }

        .settings-button.small {
          padding: 4px 12px;
          font-size: 12px;
        }

        .settings-button.danger {
          background: #ef4444;
          color: white;
        }

        .settings-button.danger:hover {
          background: #dc2626;
        }

        .settings-hint.warning {
          color: #f59e0b;
        }

        .code-example {
          margin-bottom: 16px;
          padding: 12px;
          background: var(--color-bg-secondary);
          border-radius: 6px;
        }

        .example-title {
          margin-bottom: 8px;
          font-size: 13px;
          color: var(--color-text-secondary);
        }

        .code-example pre {
          margin: 0;
          padding: 10px;
          background: var(--color-bg-primary);
          border-radius: 4px;
          font-size: 12px;
          overflow-x: auto;
          white-space: pre-wrap;
          word-break: break-all;
        }

        .settings-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 12px;
          margin-bottom: 16px;
          border-radius: 6px;
          font-size: 13px;
        }

        .settings-message.success {
          background: rgba(16, 185, 129, 0.1);
          color: #10b981;
        }

        .settings-message.error {
          background: rgba(239, 68, 68, 0.1);
          color: #ef4444;
        }
      `}</style>
    </div>
  );
}
