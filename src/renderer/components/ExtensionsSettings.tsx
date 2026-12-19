import { useState, useEffect, type ReactNode } from "react";
import { MessageCircle, Wrench, Plug, Package } from "lucide-react";
import { BotGlyph } from "./BotGlyph";
import { ExtensionData, TunnelStatusData } from "../../shared/types";
import { tr, useI18n } from "../i18n";

type ExtensionType = "channel" | "tool" | "provider" | "integration";
type ExtensionState = "loading" | "loaded" | "registered" | "active" | "error" | "disabled";

export function ExtensionsSettings() {
  const { t } = useI18n();
  const [extensions, setExtensions] = useState<ExtensionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExtension, setSelectedExtension] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tunnel state
  const [tunnelStatus, setTunnelStatus] = useState<TunnelStatusData | null>(null);
  const [tunnelProvider, setTunnelProvider] = useState<"ngrok" | "localtunnel">("ngrok");
  const [tunnelPort, setTunnelPort] = useState(3000);
  const [ngrokAuthToken, setNgrokAuthToken] = useState("");

  useEffect(() => {
    loadExtensions();
    loadTunnelStatus();
  }, []);

  const loadExtensions = async () => {
    try {
      setLoading(true);
      const data = await window.electronAPI.getExtensions();
      setExtensions(data || []);
    } catch (error) {
      console.error("Failed to load extensions:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadTunnelStatus = async () => {
    try {
      const status = await window.electronAPI.getTunnelStatus();
      setTunnelStatus(status);
    } catch (error) {
      console.error("Failed to load tunnel status:", error);
    }
  };

  const handleSelectExtension = (name: string) => {
    setSelectedExtension(selectedExtension === name ? null : name);
  };

  const handleEnableExtension = async (name: string) => {
    try {
      setSaving(true);
      const result = await window.electronAPI.enableExtension(name);
      if (result.success) {
        setMessage({
          type: "success",
          text: tr("zl9.extensions.enabled", 'Extension "{name}" enabled', { name }),
        });
        await loadExtensions();
      } else {
        setMessage({
          type: "error",
          text: result.error || tr("zl9.extensions.enableFailed", "Failed to enable extension"),
        });
      }
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDisableExtension = async (name: string) => {
    try {
      setSaving(true);
      const result = await window.electronAPI.disableExtension(name);
      if (result.success) {
        setMessage({
          type: "success",
          text: tr("zl9.extensions.disabled", 'Extension "{name}" disabled', { name }),
        });
        await loadExtensions();
      } else {
        setMessage({
          type: "error",
          text: result.error || tr("zl9.extensions.disableFailed", "Failed to disable extension"),
        });
      }
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleReloadExtension = async (name: string) => {
    try {
      setSaving(true);
      const result = await window.electronAPI.reloadExtension(name);
      if (result.success) {
        setMessage({
          type: "success",
          text: tr("zl9.extensions.reloaded", 'Extension "{name}" reloaded', { name }),
        });
        await loadExtensions();
      } else {
        setMessage({
          type: "error",
          text: result.error || tr("zl9.extensions.reloadFailed", "Failed to reload extension"),
        });
      }
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscoverExtensions = async () => {
    try {
      setSaving(true);
      await window.electronAPI.discoverExtensions();
      setMessage({
        type: "success",
        text: tr("zl9.extensions.discovered", "Extensions discovered and loaded"),
      });
      await loadExtensions();
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleStartTunnel = async () => {
    try {
      setSaving(true);
      const result = await window.electronAPI.startTunnel({
        provider: tunnelProvider,
        port: tunnelPort,
        ngrokAuthToken: ngrokAuthToken || undefined,
      });
      if (result.success) {
        setMessage({
          type: "success",
          text: tr("zl9.extensions.tunnelStarted", "Tunnel started: {url}", {
            url: result.url ?? "",
          }),
        });
        await loadTunnelStatus();
      } else {
        setMessage({
          type: "error",
          text: result.error || tr("zl9.extensions.tunnelStartFailed", "Failed to start tunnel"),
        });
      }
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleStopTunnel = async () => {
    try {
      setSaving(true);
      const result = await window.electronAPI.stopTunnel();
      if (result.success) {
        setMessage({ type: "success", text: tr("zl9.extensions.tunnelStopped", "Tunnel stopped") });
        await loadTunnelStatus();
      } else {
        setMessage({
          type: "error",
          text: result.error || tr("zl9.extensions.tunnelStopFailed", "Failed to stop tunnel"),
        });
      }
    } catch (error: Any) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const getStateColor = (state: ExtensionState): string => {
    switch (state) {
      case "active":
        return "var(--color-success)";
      case "registered":
      case "loaded":
        return "var(--color-warning)";
      case "error":
        return "var(--color-error)";
      case "disabled":
        return "var(--color-text-secondary)";
      default:
        return "var(--color-text-secondary)";
    }
  };

  const getTypeIcon = (type: ExtensionType): ReactNode => {
    const p = { size: 16, strokeWidth: 1.5 } as const;
    switch (type) {
      case "channel":
        return <MessageCircle {...p} />;
      case "tool":
        return <Wrench {...p} />;
      case "provider":
        return <BotGlyph {...p} />;
      case "integration":
        return <Plug {...p} />;
      default:
        return <Package {...p} />;
    }
  };

  const normalizeAuthor = (author?: string): string | undefined => {
    if (typeof author !== "string") return undefined;
    const trimmed = author.trim();
    if (!trimmed) return undefined;
    return /^cowork-oss$/i.test(trimmed) ? t("zl9.extensions.authorCoWork", "CoWork OS") : trimmed;
  };

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.extensions.loading", "Loading extensions...")}
      </div>
    );
  }

  return (
    <div className="extensions-settings">
      <div className="settings-section">
        <h3>{t("settingsx.extensions.title", "Extensions")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.extensions.desc",
            "Manage installed extensions that add new channels, tools, and integrations.",
          )}
        </p>

        {message && <div className={`settings-callout ${message.type}`}>{message.text}</div>}

        <div className="settings-field">
          <button className="settings-button" onClick={handleDiscoverExtensions} disabled={saving}>
            {saving
              ? t("settingsx.extensions.scanning", "Scanning...")
              : t("settingsx.extensions.scan", "Scan for Extensions")}
          </button>
          <p className="settings-hint">
            {t("zl9.extensions.scanHint", "Scan extension directories for new plugins")}
          </p>
        </div>

        {extensions.length === 0 ? (
          <div className="settings-callout info">
            <strong>{t("zl9.extensions.noneInstalled", "No extensions installed")}</strong>
            <p style={{ marginTop: "8px" }}>
              {t("zl9.extensions.installedIn", "Extensions can be installed in:")}
            </p>
            <ul style={{ margin: "8px 0 0 20px", padding: 0 }}>
              <li>
                <code>~/.cowork/extensions/</code>
              </li>
              <li>
                <code>~/Library/Application Support/cowork-os/extensions/</code>
              </li>
            </ul>
            <p style={{ marginTop: "8px", fontSize: "13px" }}>
              {t("zl9.extensions.manifestA", "Each extension should have a")}{" "}
              <code>cowork.plugin.json</code> {t("zl9.extensions.manifestB", "manifest file.")}
            </p>
          </div>
        ) : (
          <div className="extensions-list">
            {extensions.map((ext) => {
              const normalizedAuthor = normalizeAuthor(ext.author);
              return (
                <div
                  key={ext.name}
                  className={`extension-item ${selectedExtension === ext.name ? "selected" : ""}`}
                  onClick={() => handleSelectExtension(ext.name)}
                >
                  <div className="extension-icon">{getTypeIcon(ext.type)}</div>
                  <div className="extension-info">
                    <div className="extension-name">
                      {ext.displayName || ext.name}
                      <span className="extension-version">v{ext.version}</span>
                    </div>
                    <div className="extension-description">{ext.description}</div>
                    <div className="extension-meta">
                      <span className="extension-state" style={{ color: getStateColor(ext.state) }}>
                        {ext.state}
                      </span>
                      <span className="extension-type">{ext.type}</span>
                      {normalizedAuthor && (
                        <span className="extension-author">
                          {t("zl9.extensions.by", "by {author}", { author: normalizedAuthor })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="extension-actions">
                    {ext.state === "active" || ext.state === "registered" ? (
                      <button
                        className="settings-button small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDisableExtension(ext.name);
                        }}
                        disabled={saving}
                      >
                        {t("zl9.extensions.disable", "Disable")}
                      </button>
                    ) : ext.state === "disabled" ? (
                      <button
                        className="settings-button small primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEnableExtension(ext.name);
                        }}
                        disabled={saving}
                      >
                        {t("zl9.extensions.enable", "Enable")}
                      </button>
                    ) : null}
                    <button
                      className="settings-button small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReloadExtension(ext.name);
                      }}
                      disabled={saving}
                    >
                      {t("zl9.extensions.reload", "Reload")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.extensions.tunnel", "Webhook Tunnel")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.extensions.tunnelDesc",
            "Create a public URL for webhook-based channels (Telegram, Discord, Slack).",
          )}
        </p>

        {tunnelStatus && tunnelStatus.status !== "stopped" && (
          <div className="settings-status">
            <div className="status-row">
              <span className="status-label">{t("zl9.extensions.statusLabel", "Status:")}</span>
              <span className={`status-value status-${tunnelStatus.status}`}>
                {tunnelStatus.status === "running"
                  ? t("zl9.extensions.running", "Running")
                  : tunnelStatus.status === "starting"
                    ? t("zl9.extensions.starting", "Starting...")
                    : tunnelStatus.status === "error"
                      ? t("zl9.extensions.error", "Error")
                      : t("zl9.extensions.stopped", "Stopped")}
              </span>
            </div>
            {tunnelStatus.url && (
              <div className="status-row">
                <span className="status-label">URL:</span>
                <code className="status-value">{tunnelStatus.url}</code>
              </div>
            )}
            {tunnelStatus.provider && (
              <div className="status-row">
                <span className="status-label">
                  {t("zl9.extensions.providerLabel", "Provider:")}
                </span>
                <span className="status-value">{tunnelStatus.provider}</span>
              </div>
            )}
            {tunnelStatus.error && (
              <div className="status-row">
                <span className="status-label">{t("zl9.extensions.errorLabel", "Error:")}</span>
                <span className="status-value error">{tunnelStatus.error}</span>
              </div>
            )}
          </div>
        )}

        {(!tunnelStatus || tunnelStatus.status === "stopped") && (
          <>
            <div className="settings-field">
              <label>{t("zl9.extensions.tunnelProvider", "Tunnel Provider")}</label>
              <select
                className="settings-select"
                value={tunnelProvider}
                onChange={(e) => setTunnelProvider(e.target.value as "ngrok" | "localtunnel")}
              >
                <option value="ngrok">ngrok</option>
                <option value="localtunnel">localtunnel</option>
              </select>
              <p className="settings-hint">
                {t(
                  "zl9.extensions.tunnelHint",
                  "ngrok requires an account for persistent URLs. localtunnel is free but less reliable.",
                )}
              </p>
            </div>

            <div className="settings-field">
              <label>{t("zl9.extensions.localPort", "Local Port")}</label>
              <input
                type="number"
                className="settings-input"
                value={tunnelPort}
                onChange={(e) => setTunnelPort(parseInt(e.target.value) || 3000)}
              />
              <p className="settings-hint">
                {t("zl9.extensions.localPortHint", "The local port to tunnel (default: 3000)")}
              </p>
            </div>

            {tunnelProvider === "ngrok" && (
              <div className="settings-field">
                <label>{t("zl9.extensions.ngrokToken", "ngrok Auth Token (optional)")}</label>
                <input
                  type="password"
                  className="settings-input"
                  value={ngrokAuthToken}
                  onChange={(e) => setNgrokAuthToken(e.target.value)}
                  placeholder={t("zl9.extensions.ngrokTokenPh", "Your ngrok auth token")}
                />
                <p className="settings-hint">
                  {t("zl9.extensions.getToken", "Get your auth token from")}{" "}
                  <a
                    href="https://dashboard.ngrok.com/get-started/your-authtoken"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("zl9.extensions.ngrokDashboard", "ngrok dashboard")}
                  </a>
                </p>
              </div>
            )}
          </>
        )}

        <div className="settings-actions">
          {tunnelStatus?.status === "running" ? (
            <button className="settings-button danger" onClick={handleStopTunnel} disabled={saving}>
              {saving
                ? t("settingsx.extensions.stopping", "Stopping...")
                : t("settingsx.extensions.stop", "Stop Tunnel")}
            </button>
          ) : (
            <button
              className="settings-button primary"
              onClick={handleStartTunnel}
              disabled={saving}
            >
              {saving
                ? t("settingsx.extensions.starting", "Starting...")
                : t("settingsx.extensions.start", "Start Tunnel")}
            </button>
          )}
        </div>
      </div>

      <style>{`
        .extensions-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 16px;
        }

        .extension-item {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 16px;
          background: var(--color-bg-secondary);
          border-radius: 8px;
          cursor: pointer;
          transition: background 0.2s;
        }

        .extension-item:hover {
          background: var(--color-bg-tertiary);
        }

        .extension-item.selected {
          border: 1px solid var(--color-accent);
        }

        .extension-icon {
          font-size: 24px;
          line-height: 1;
        }

        .extension-info {
          flex: 1;
          min-width: 0;
        }

        .extension-name {
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .extension-version {
          font-size: 12px;
          color: var(--color-text-secondary);
          font-weight: normal;
        }

        .extension-description {
          font-size: 13px;
          color: var(--color-text-secondary);
          margin-top: 4px;
        }

        .extension-meta {
          display: flex;
          gap: 12px;
          margin-top: 8px;
          font-size: 12px;
        }

        .extension-state {
          font-weight: 500;
          text-transform: capitalize;
        }

        .extension-type {
          color: var(--color-text-secondary);
          text-transform: capitalize;
        }

        .extension-author {
          color: var(--color-text-secondary);
        }

        .extension-actions {
          display: flex;
          gap: 8px;
          flex-shrink: 0;
        }

        .settings-button.small {
          padding: 4px 12px;
          font-size: 12px;
        }

        .settings-status {
          background: var(--color-bg-secondary);
          border-radius: 8px;
          padding: 16px;
          margin-bottom: 16px;
        }

        .status-row {
          display: flex;
          gap: 12px;
          margin-bottom: 8px;
        }

        .status-row:last-child {
          margin-bottom: 0;
        }

        .status-label {
          color: var(--color-text-secondary);
          min-width: 80px;
        }

        .status-value {
          font-weight: 500;
        }

        .status-value.status-running {
          color: var(--color-success);
        }

        .status-value.status-starting {
          color: var(--color-warning);
        }

        .status-value.status-error {
          color: var(--color-error);
        }

        .status-value.error {
          color: var(--color-error);
        }

        .settings-actions {
          display: flex;
          gap: 12px;
          margin-top: 16px;
        }
      `}</style>
    </div>
  );
}
