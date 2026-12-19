import { useState, useEffect, useCallback } from "react";
import { ChannelOwnerSettings } from "./ChannelOwnerSettings";
import { ChannelData, ChannelUserData, SecurityMode } from "../../shared/types";
import { useI18n } from "../i18n";

interface ImessageSettingsProps {
  onStatusChange?: (connected: boolean) => void;
}

type DmPolicy = "open" | "allowlist" | "pairing" | "disabled";
type GroupPolicy = "open" | "allowlist" | "disabled";

export function ImessageSettings({ onStatusChange }: ImessageSettingsProps) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [users, setUsers] = useState<ChannelUserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string } | null>(null);

  // Form state
  const [channelName, setChannelName] = useState("iMessage");
  const [securityMode, setSecurityMode] = useState<SecurityMode>("pairing");
  const [cliPath, setCliPath] = useState("");
  const [dbPath, setDbPath] = useState("");
  const [allowedContacts, setAllowedContacts] = useState("");
  const [dmPolicy, setDmPolicy] = useState<DmPolicy>("pairing");
  const [groupPolicy, setGroupPolicy] = useState<GroupPolicy>("allowlist");
  const [ambientMode, setAmbientMode] = useState(false);
  const [silentUnauthorized, setSilentUnauthorized] = useState(false);
  const [captureSelfMessages, setCaptureSelfMessages] = useState(false);

  // Pairing code state
  const [pairingCode, setPairingCode] = useState<string | null>(null);

  // Check if we're on macOS
  const [isMacOS, setIsMacOS] = useState(true);

  const loadChannel = useCallback(async () => {
    try {
      setLoading(true);
      const channels = await window.electronAPI.getGatewayChannels();
      const imessageChannel = channels.find((c: ChannelData) => c.type === "imessage");

      if (imessageChannel) {
        setChannel(imessageChannel);
        setChannelName(imessageChannel.name);
        setSecurityMode(imessageChannel.securityMode);
        onStatusChange?.(imessageChannel.status === "connected");

        // Load config settings
        if (imessageChannel.config) {
          setCliPath((imessageChannel.config.cliPath as string) || "");
          setDbPath((imessageChannel.config.dbPath as string) || "");
          setDmPolicy((imessageChannel.config.dmPolicy as DmPolicy) || "pairing");
          setGroupPolicy((imessageChannel.config.groupPolicy as GroupPolicy) || "allowlist");
          const contacts = (imessageChannel.config.allowedContacts as string[]) || [];
          setAllowedContacts(contacts.join(", "));
          setAmbientMode(Boolean(imessageChannel.config.ambientMode));
          setSilentUnauthorized(Boolean(imessageChannel.config.silentUnauthorized));
          setCaptureSelfMessages(Boolean(imessageChannel.config.captureSelfMessages));
        }

        // Load users for this channel
        const channelUsers = await window.electronAPI.getGatewayUsers(imessageChannel.id);
        setUsers(channelUsers);
      }
    } catch (error) {
      console.error("Failed to load iMessage channel:", error);
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    // Check platform
    const platform = navigator.platform.toLowerCase();
    setIsMacOS(platform.includes("mac"));

    loadChannel();
  }, [loadChannel]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onGatewayUsersUpdated?.((data) => {
      if (data?.channelType !== "imessage") return;
      if (channel && data?.channelId && data.channelId !== channel.id) return;
      loadChannel();
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [channel?.id, loadChannel]);

  const handleAddChannel = async () => {
    try {
      setSaving(true);
      setTestResult(null);

      await window.electronAPI.addGatewayChannel({
        type: "imessage",
        name: channelName,
        securityMode,
        cliPath: cliPath || undefined,
        dbPath: dbPath || undefined,
        dmPolicy,
        groupPolicy,
        allowedContacts: allowedContacts
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
        ambientMode,
        silentUnauthorized,
        captureSelfMessages,
      });

      await loadChannel();
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!channel) return;

    try {
      setTesting(true);
      setTestResult(null);

      const result = await window.electronAPI.testGatewayChannel(channel.id);
      setTestResult(result);
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
    } finally {
      setTesting(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!channel) return;

    try {
      setSaving(true);
      if (channel.enabled) {
        await window.electronAPI.disableGatewayChannel(channel.id);
      } else {
        await window.electronAPI.enableGatewayChannel(channel.id);
      }
      await loadChannel();
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveChannel = async () => {
    if (!channel) return;

    if (!confirm("Are you sure you want to remove the iMessage channel?")) {
      return;
    }

    try {
      setSaving(true);
      await window.electronAPI.removeGatewayChannel(channel.id);
      setChannel(null);
      setUsers([]);
      onStatusChange?.(false);
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSecurityMode = async (mode: SecurityMode) => {
    if (!channel) return;

    try {
      await window.electronAPI.updateGatewayChannel({
        id: channel.id,
        securityMode: mode,
      });
      setSecurityMode(mode);
      setChannel({ ...channel, securityMode: mode });
    } catch (error: Any) {
      console.error("Failed to update security mode:", error);
    }
  };

  const handleUpdateConfig = async (next: Record<string, unknown>) => {
    if (!channel) return;

    try {
      await window.electronAPI.updateGatewayChannel({
        id: channel.id,
        config: { ...channel.config, ...next },
      });
      setChannel({ ...channel, config: { ...channel.config, ...next } });
    } catch (error: Any) {
      console.error("Failed to update iMessage config:", error);
    }
  };

  const handleGeneratePairingCode = async () => {
    if (!channel) return;

    try {
      const code = await window.electronAPI.generateGatewayPairing(channel.id, "");
      setPairingCode(code);
    } catch (error: Any) {
      console.error("Failed to generate pairing code:", error);
    }
  };

  const handleRevokeAccess = async (userId: string) => {
    if (!channel) return;

    try {
      await window.electronAPI.revokeGatewayAccess(channel.id, userId);
      await loadChannel();
    } catch (error: Any) {
      console.error("Failed to revoke access:", error);
    }
  };

  if (!isMacOS) {
    return (
      <div className="imessage-settings">
        <div className="settings-section">
          <h3>{t("intg.imessage.title", "iMessage")}</h3>
          <div className="settings-warning">
            {t("settingsx.imessage.macOnly", "iMessage integration is only available on macOS.")}
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.imessage.loading", "Loading iMessage settings...")}
      </div>
    );
  }

  // No channel configured yet
  if (!channel) {
    return (
      <div className="imessage-settings">
        <div className="settings-section">
          <h3>{t("settingsx.imessage.connectTitle", "Connect iMessage")}</h3>
          <p className="settings-description">
            {t(
              "settingsx.imessage.connectDesc",
              "Connect iMessage to receive and send messages. Requires the imsg CLI tool and macOS permissions.",
            )}
          </p>

          <div className="settings-callout info">
            <strong>{t("intg.imessage.setupInstructions", "Setup Instructions:")}</strong>
            <ol style={{ margin: "8px 0 0 0", paddingLeft: "20px" }}>
              <li style={{ marginBottom: "8px" }}>
                <strong>{t("intg.imessage.setup.installCli", "Install imsg CLI:")}</strong>
                <br />
                <code style={{ display: "inline-block", marginTop: "4px" }}>
                  brew install steipete/tap/imsg
                </code>
              </li>
              <li style={{ marginBottom: "8px" }}>
                <strong>{t("intg.imessage.setup.fda", "Grant Full Disk Access:")}</strong>
                <br />
                <span style={{ fontSize: "13px" }}>
                  {t(
                    "intg.imessage.setup.fdaBody",
                    "imsg needs Full Disk Access to read the Messages database.",
                  )}
                  <br />
                  {t("intg.imessage.setup.fdaOpen", "Open ")}
                  <strong>
                    {t(
                      "intg.imessage.setup.fdaPath",
                      "System Settings > Privacy & Security > Full Disk Access",
                    )}
                  </strong>
                  <br />
                  {t(
                    "intg.imessage.setup.fdaTerminal",
                    "Enable access for your Terminal application (or ThWork OS if running as app)",
                  )}
                </span>
              </li>
              <li style={{ marginBottom: "8px" }}>
                <strong>{t("intg.imessage.setup.signin", "Sign into Messages:")}</strong>
                <br />
                <span style={{ fontSize: "13px" }}>
                  {t(
                    "intg.imessage.setup.signinBody",
                    "Open the Messages app and sign in with your Apple ID",
                  )}
                </span>
              </li>
            </ol>
          </div>

          <div className="settings-field">
            <label>{t("intg.imessage.lblChannelName", "Channel Name")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="My iMessage"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
            />
          </div>

          <div className="settings-field">
            <label>{t("intg.imessage.lblSecurityMode", "Security Mode")}</label>
            <select
              className="settings-select"
              value={securityMode}
              onChange={(e) => setSecurityMode(e.target.value as SecurityMode)}
            >
              <option value="open">
                {t("intg.imessage.opt.openAnyone", "Open (anyone can message)")}
              </option>
              <option value="allowlist">
                {t("intg.imessage.opt.allowlistContacts", "Allowlist (specific contacts only)")}
              </option>
              <option value="pairing">
                {t("intg.imessage.opt.pairingCode", "Pairing (require code to connect)")}
              </option>
            </select>
            <p className="settings-hint">
              {t(
                "intg.imessage.hint.security",
                "Controls who can interact with your bot via iMessage",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.imessage.lblDmPolicy", "DM Policy")}</label>
            <select
              className="settings-select"
              value={dmPolicy}
              onChange={(e) => setDmPolicy(e.target.value as DmPolicy)}
            >
              <option value="open">{t("intg.imessage.opt.open", "Open")}</option>
              <option value="allowlist">{t("intg.imessage.opt.allowlist", "Allowlist")}</option>
              <option value="pairing">
                {t("intg.imessage.opt.pairingDefault", "Pairing (default)")}
              </option>
              <option value="disabled">{t("intg.imessage.opt.disabled", "Disabled")}</option>
            </select>
            <p className="settings-hint">
              {t("intg.imessage.hint.dm", "How to handle direct messages")}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.imessage.lblGroupPolicy", "Group Policy")}</label>
            <select
              className="settings-select"
              value={groupPolicy}
              onChange={(e) => setGroupPolicy(e.target.value as GroupPolicy)}
            >
              <option value="open">{t("intg.imessage.opt.open", "Open")}</option>
              <option value="allowlist">
                {t("intg.imessage.opt.allowlistDefault", "Allowlist (default)")}
              </option>
              <option value="disabled">{t("intg.imessage.opt.disabled", "Disabled")}</option>
            </select>
            <p className="settings-hint">
              {t("intg.imessage.hint.group", "How to handle group messages")}
            </p>
          </div>

          {(securityMode === "allowlist" ||
            dmPolicy === "allowlist" ||
            groupPolicy === "allowlist") && (
            <div className="settings-field">
              <label>{t("intg.imessage.lblAllowedContacts", "Allowed Contacts")}</label>
              <input
                type="text"
                className="settings-input"
                placeholder="+15551234567, user@example.com"
                value={allowedContacts}
                onChange={(e) => setAllowedContacts(e.target.value)}
              />
              <p className="settings-hint">
                {t(
                  "intg.imessage.hint.allowedContacts",
                  "Comma-separated phone numbers (E.164) or email addresses",
                )}
              </p>
            </div>
          )}

          <div className="settings-field">
            <label>{t("intg.imessage.lblCliPath", "CLI Path (optional)")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="imsg (default)"
              value={cliPath}
              onChange={(e) => setCliPath(e.target.value)}
            />
            <p className="settings-hint">
              {t("intg.imessage.hint.cliPath", "Path to the imsg CLI. Leave empty to use default.")}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.imessage.lblDbPath", "Database Path (optional)")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="~/Library/Messages/chat.db (default)"
              value={dbPath}
              onChange={(e) => setDbPath(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.imessage.hint.dbPath",
                "Path to Messages database. Leave empty for default location.",
              )}
            </p>
          </div>

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.imessage.ambientMode", "Ambient Mode (Log-Only)")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={ambientMode}
                  onChange={(e) => setAmbientMode(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "intg.imessage.hint.ambient2",
                'When enabled, iMessage messages are ingested into the local log but only commands (messages starting with "/") are processed.',
              )}
            </p>
          </div>

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.imessage.captureSelf", "Capture Self Messages")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={captureSelfMessages}
                  onChange={(e) => setCaptureSelfMessages(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              Ingest messages sent by the local Messages account into the log (as outgoing_user) for
              better follow-up extraction.
            </p>
          </div>

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.imessage.silentUnauth", "Silent Unauthorized")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={silentUnauthorized}
                  onChange={(e) => setSilentUnauthorized(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              Do not send "pairing required" or "unauthorized" replies (useful for ambient
              ingestion).
            </p>
          </div>

          {testResult && (
            <div className={`settings-callout ${testResult.success ? "success" : "error"}`}>
              {testResult.success
                ? t("intg.imessage.connSuccess", "Connection successful!")
                : testResult.error}
            </div>
          )}

          <button
            className="settings-button primary"
            onClick={handleAddChannel}
            disabled={saving || !channelName.trim()}
          >
            {saving
              ? t("settingsx.imessage.connecting", "Connecting...")
              : t("settingsx.imessage.connect", "Connect iMessage")}
          </button>
        </div>
      </div>
    );
  }

  // Channel exists - show management UI
  return (
    <div className="imessage-settings">
      <div className="settings-section">
        <h3>{t("intg.imessage.title", "iMessage")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.imessage.manageDesc",
            "Manage your iMessage connection and access settings.",
          )}
        </p>

        <div className="settings-status">
          <div className="status-row">
            <span className="status-label">{t("intg.imessage.lblStatus", "Status:")}</span>
            <span className={`status-value status-${channel.status}`}>
              {channel.status === "connected"
                ? t("intg.imessage.st.connected", "Connected")
                : channel.status === "connecting"
                  ? t("intg.imessage.st.connecting", "Connecting...")
                  : channel.status === "error"
                    ? t("intg.imessage.st.error", "Error")
                    : t("intg.imessage.st.disconnected", "Disconnected")}
            </span>
          </div>
          {channel.botUsername && (
            <div className="status-row">
              <span className="status-label">{t("intg.imessage.lblAccount", "Account:")}</span>
              <span className="status-value">{channel.botUsername}</span>
            </div>
          )}
        </div>

        <div className="settings-actions">
          <button
            className={`settings-button ${channel.enabled ? "danger" : "primary"}`}
            onClick={handleToggleEnabled}
            disabled={saving}
          >
            {saving
              ? t("settingsx.imessage.updating", "Updating...")
              : channel.enabled
                ? t("settingsx.imessage.disable", "Disable")
                : t("settingsx.imessage.enable", "Enable")}
          </button>

          <button
            className="settings-button"
            onClick={handleTestConnection}
            disabled={testing || !channel.enabled}
          >
            {testing
              ? t("settingsx.imessage.testing", "Testing...")
              : t("settingsx.imessage.test", "Test Connection")}
          </button>

          <button
            className="settings-button danger"
            onClick={handleRemoveChannel}
            disabled={saving}
          >
            {t("settingsx.imessage.remove", "Remove Channel")}
          </button>
        </div>

        {testResult && (
          <div className={`settings-callout ${testResult.success ? "success" : "error"}`}>
            {testResult.success
              ? t("intg.imessage.connTestSuccess", "Connection test successful!")
              : testResult.error}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h4>{t("intg.imessage.secSettings", "Security Settings")}</h4>

        <div className="settings-field">
          <label>{t("intg.imessage.lblSecurityMode", "Security Mode")}</label>
          <select
            className="settings-select"
            value={securityMode}
            onChange={(e) => handleUpdateSecurityMode(e.target.value as SecurityMode)}
          >
            <option value="open">
              {t("intg.imessage.opt.openAnyone", "Open (anyone can message)")}
            </option>
            <option value="allowlist">
              {t("intg.imessage.opt.allowlistContacts", "Allowlist (specific contacts only)")}
            </option>
            <option value="pairing">
              {t("intg.imessage.opt.pairingCode", "Pairing (require code to connect)")}
            </option>
          </select>
        </div>

        {securityMode === "pairing" && (
          <div className="settings-field">
            <label>{t("intg.imessage.lblPairingCode", "Pairing Code")}</label>
            {pairingCode ? (
              <div className="pairing-code">
                <code>{pairingCode}</code>
                <p className="settings-hint">
                  {t(
                    "intg.imessage.codeShareHint",
                    "Share this code with users who want to connect. It expires in 5 minutes.",
                  )}
                </p>
              </div>
            ) : (
              <button className="settings-button" onClick={handleGeneratePairingCode}>
                {t("settingsx.imessage.genCode", "Generate DM Pairing Code")}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h4>{t("intg.imessage.ambientInbox", "Ambient Inbox")}</h4>

        <div className="settings-field">
          <div className="settings-checkbox-label">
            <span>{t("intg.imessage.ambientMode", "Ambient Mode (Log-Only)")}</span>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={ambientMode}
                onChange={(e) => {
                  setAmbientMode(e.target.checked);
                  handleUpdateConfig({ ambientMode: e.target.checked });
                }}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <p className="settings-hint">
            {t(
              "intg.imessage.hint.ambient",
              'Ingest messages into the local log, but only process explicit commands (messages starting with "/").',
            )}
          </p>
        </div>

        <div className="settings-field">
          <div className="settings-checkbox-label">
            <span>{t("intg.imessage.captureSelf", "Capture Self Messages")}</span>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={captureSelfMessages}
                onChange={(e) => {
                  setCaptureSelfMessages(e.target.checked);
                  handleUpdateConfig({ captureSelfMessages: e.target.checked });
                }}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <p className="settings-hint">
            {t(
              "intg.imessage.hint.captureSelf",
              "Ingest messages sent by the local Messages account (direction=outgoing_user). These are log-only to avoid loops.",
            )}
          </p>
        </div>

        <div className="settings-field">
          <div className="settings-checkbox-label">
            <span>{t("intg.imessage.silentUnauth", "Silent Unauthorized")}</span>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={silentUnauthorized}
                onChange={(e) => {
                  setSilentUnauthorized(e.target.checked);
                  handleUpdateConfig({ silentUnauthorized: e.target.checked });
                }}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <p className="settings-hint">
            {t(
              "intg.imessage.hint.silentUnauth",
              'Do not send "pairing required" / "unauthorized" replies.',
            )}
          </p>
        </div>
      </div>

      <ChannelOwnerSettings
        channel={channel}
        users={users}
        onSaved={(config) => setChannel((prev) => (prev ? { ...prev, config } : prev))}
      />

      {users.length > 0 && (
        <div className="settings-section">
          <h4>{t("intg.imessage.authorizedUsers", "Authorized Users")}</h4>
          <div className="users-list">
            {users.map((user) => (
              <div key={user.id} className="user-item">
                <div className="user-info">
                  <span className="user-name">{user.displayName}</span>
                  <span className="user-id">{user.channelUserId}</span>
                </div>
                <button
                  className="settings-button small danger"
                  onClick={() => handleRevokeAccess(user.channelUserId)}
                >
                  {t("settingsx.imessage.revoke", "Revoke All Access")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
