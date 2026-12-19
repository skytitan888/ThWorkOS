import { useEffect, useState } from "react";
import { NotionSettingsData } from "../../shared/types";
import { useI18n } from "../i18n";

export function NotionSettings() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<NotionSettingsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    error?: string;
    name?: string;
    userId?: string;
  } | null>(null);
  const [status, setStatus] = useState<{
    configured: boolean;
    connected: boolean;
    name?: string;
    error?: string;
  } | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  useEffect(() => {
    loadSettings();
    refreshStatus();
  }, []);

  const loadSettings = async () => {
    try {
      const loaded = await window.electronAPI.getNotionSettings();
      setSettings(loaded);
    } catch (error) {
      console.error("Failed to load Notion settings:", error);
    }
  };

  const updateSettings = (updates: Partial<NotionSettingsData>) => {
    if (!settings) return;
    setSettings({ ...settings, ...updates });
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setTestResult(null);
    try {
      const payload: NotionSettingsData = { ...settings };
      await window.electronAPI.saveNotionSettings(payload);
      setSettings(payload);
      await refreshStatus();
    } catch (error) {
      console.error("Failed to save Notion settings:", error);
    } finally {
      setSaving(false);
    }
  };

  const refreshStatus = async () => {
    try {
      setStatusLoading(true);
      const result = await window.electronAPI.getNotionStatus();
      setStatus(result);
    } catch (error) {
      console.error("Failed to load Notion status:", error);
    } finally {
      setStatusLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await window.electronAPI.testNotionConnection();
      setTestResult(result);
      await refreshStatus();
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message || "Failed to test connection" });
    } finally {
      setTesting(false);
    }
  };

  if (!settings) {
    return (
      <div className="settings-loading">
        {t("intg.notion.loading", "Loading Notion settings...")}
      </div>
    );
  }

  const statusLabel = !status?.configured
    ? t("intg.notion.st.missing", "Missing Key")
    : status.connected
      ? t("intg.notion.st.connected", "Connected")
      : t("intg.notion.st.configured", "Configured");

  const statusClass = !status?.configured
    ? "missing"
    : status.connected
      ? "connected"
      : "configured";

  return (
    <div className="notion-settings">
      <div className="settings-section">
        <div className="settings-section-header">
          <div className="settings-title-with-badge">
            <h3>{t("intg.notion.connectTitle", "Connect Notion")}</h3>
            {status && (
              <span
                className={`notion-status-badge ${statusClass}`}
                title={
                  !status.configured
                    ? t("intg.notion.tip.missing", "API key not configured")
                    : status.connected
                      ? t("intg.notion.tip.connected", "Connected to Notion")
                      : t("intg.notion.tip.configured", "Configured")
                }
              >
                {statusLabel}
              </span>
            )}
            {statusLoading && !status && (
              <span className="notion-status-badge configured">Checking…</span>
            )}
          </div>
          <button className="btn-secondary btn-sm" onClick={refreshStatus} disabled={statusLoading}>
            {statusLoading
              ? t("intg.notion.checking", "Checking...")
              : t("intg.notion.refreshStatus", "Refresh Status")}
          </button>
        </div>
        <p className="settings-description">
          Connect the agent to Notion using an integration API key, then use the built-in
          `notion_action` tool to search, read, and update pages or data sources.
        </p>
        {status?.error && <p className="settings-hint">Status check: {status.error}</p>}
        <div className="settings-actions">
          <button
            className="btn-secondary btn-sm"
            onClick={() => window.electronAPI.openExternal("https://notion.so/my-integrations")}
          >
            {t("intg.notion.openIntegrations", "Open Integrations")}
          </button>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-field">
          <label>{t("intg.notion.enableLabel", "Enable Integration")}</label>
          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => updateSettings({ enabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="settings-field">
          <label>{t("intg.notion.lblApiKey", "API Key")}</label>
          <input
            type="password"
            className="settings-input"
            placeholder="ntn_..."
            value={settings.apiKey || ""}
            onChange={(e) => updateSettings({ apiKey: e.target.value || undefined })}
          />
          <p className="settings-hint">
            Create an integration and copy the key that starts with <code>ntn_</code> or{" "}
            <code>secret_</code>.
          </p>
        </div>

        <div className="settings-field">
          <label>{t("intg.notion.lblVersion", "Notion Version")}</label>
          <input
            type="text"
            className="settings-input"
            placeholder="2025-09-03"
            value={settings.notionVersion || ""}
            onChange={(e) => updateSettings({ notionVersion: e.target.value || undefined })}
          />
          <p className="settings-hint">Use the latest API version unless support requests a pin.</p>
        </div>

        <div className="settings-field">
          <label>{t("intg.notion.lblTimeout", "Timeout (ms)")}</label>
          <input
            type="number"
            className="settings-input"
            min={1000}
            max={120000}
            value={settings.timeoutMs ?? 20000}
            onChange={(e) => updateSettings({ timeoutMs: Number(e.target.value) })}
          />
        </div>

        <div className="settings-actions">
          <button
            className="btn-secondary btn-sm"
            onClick={handleTestConnection}
            disabled={testing}
          >
            {testing
              ? t("intg.notion.testing", "Testing...")
              : t("intg.notion.testConn", "Test Connection")}
          </button>
          <button className="btn-primary btn-sm" onClick={handleSave} disabled={saving}>
            {saving
              ? t("intg.notion.saving", "Saving...")
              : t("intg.notion.saveSettings", "Save Settings")}
          </button>
        </div>

        {testResult && (
          <div className={`test-result ${testResult.success ? "success" : "error"}`}>
            {testResult.success ? (
              <span>Connected{testResult.name ? ` as ${testResult.name}` : ""}</span>
            ) : (
              <span>Connection failed: {testResult.error}</span>
            )}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h4>{t("intg.notion.setupTips", "Setup Tips")}</h4>
        <ol className="settings-hint">
          <li>Create an integration and copy its API key.</li>
          <li>Share the target pages or databases with the integration.</li>
          <li>Save settings, then click “Test Connection�?</li>
        </ol>
      </div>

      <div className="settings-section">
        <h4>{t("intg.notion.quickUsage", "Quick Usage")}</h4>
        <pre className="settings-info-box">{`// Search for pages or data sources
notion_action({
  action: "search",
  query: "Roadmap"
});

// Read a page
notion_action({
  action: "get_page",
  page_id: "YOUR_PAGE_ID"
});

// Create a page in a database
notion_action({
  action: "create_page",
  database_id: "YOUR_DATABASE_ID",
  properties: {
    Name: { title: [{ text: { content: "New item" } }] }
  }
});`}</pre>
      </div>
    </div>
  );
}
