import { ChannelDecisionSettings } from "./ChannelDecisionSettings";
import { useState, useEffect, useCallback } from "react";
import { ChannelOwnerSettings } from "./ChannelOwnerSettings";
import {
  ChannelData,
  ChannelUserData,
  SecurityMode,
  ContextType,
  ContextPolicy,
} from "../../shared/types";
import { PairingCodeDisplay } from "./PairingCodeDisplay";
import { ContextPolicySettings } from "./ContextPolicySettings";
import { useI18n } from "../i18n";

interface TeamsSettingsProps {
  onStatusChange?: (connected: boolean) => void;
}

export function TeamsSettings({ onStatusChange }: TeamsSettingsProps) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [users, setUsers] = useState<ChannelUserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    error?: string;
    botUsername?: string;
  } | null>(null);

  // Form state
  const [appId, setAppId] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [webhookPort, setWebhookPort] = useState("3978");
  const [channelName, setChannelName] = useState("Teams Bot");
  const [securityMode, setSecurityMode] = useState<SecurityMode>("pairing");

  // Pairing code state
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairingExpiresAt, setPairingExpiresAt] = useState<number>(0);
  const [generatingCode, setGeneratingCode] = useState(false);

  // Context policy state
  const [contextPolicies, setContextPolicies] = useState<Record<ContextType, ContextPolicy>>(
    {} as Record<ContextType, ContextPolicy>,
  );
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadChannel = useCallback(async () => {
    try {
      setLoading(true);
      const channels = await window.electronAPI.getGatewayChannels();
      const teamsChannel = channels.find((c: ChannelData) => c.type === "teams");

      if (teamsChannel) {
        setChannel(teamsChannel);
        setChannelName(teamsChannel.name);
        setSecurityMode(teamsChannel.securityMode);
        onStatusChange?.(teamsChannel.status === "connected");

        // Load users for this channel
        const channelUsers = await window.electronAPI.getGatewayUsers(teamsChannel.id);
        setUsers(channelUsers);

        // Load context policies
        const policies = await window.electronAPI.listContextPolicies(teamsChannel.id);
        const policyMap: Record<ContextType, ContextPolicy> = {} as Record<
          ContextType,
          ContextPolicy
        >;
        for (const policy of policies) {
          policyMap[policy.contextType as ContextType] = policy;
        }
        setContextPolicies(policyMap);
      }
    } catch (error) {
      console.error("Failed to load Teams channel:", error);
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    loadChannel();
  }, [loadChannel]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onGatewayUsersUpdated?.((data) => {
      if (data?.channelType !== "teams") return;
      if (channel && data?.channelId && data.channelId !== channel.id) return;
      loadChannel();
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [channel?.id, loadChannel]);

  const handleAddChannel = async () => {
    if (!appId.trim() || !appPassword.trim()) return;

    try {
      setSaving(true);
      setTestResult(null);

      await window.electronAPI.addGatewayChannel({
        type: "teams",
        name: channelName,
        appId: appId.trim(),
        appPassword: appPassword.trim(),
        tenantId: tenantId.trim() || undefined,
        webhookPort: parseInt(webhookPort) || 3978,
        securityMode,
      });

      setAppId("");
      setAppPassword("");
      setTenantId("");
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

    if (
      !confirm(
        t(
          "zl9.teams.removeConfirm",
          "Are you sure you want to remove the Microsoft Teams channel?",
        ),
      )
    ) {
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

  const handleGeneratePairingCode = async () => {
    if (!channel) return;

    try {
      setGeneratingCode(true);
      const code = await window.electronAPI.generateGatewayPairing(channel.id, "");
      setPairingCode(code);
      // Default TTL is 5 minutes (300 seconds)
      setPairingExpiresAt(Date.now() + 5 * 60 * 1000);
    } catch (error: Any) {
      console.error("Failed to generate pairing code:", error);
    } finally {
      setGeneratingCode(false);
    }
  };

  const handlePolicyChange = async (contextType: ContextType, updates: Partial<ContextPolicy>) => {
    if (!channel) return;

    try {
      setSavingPolicy(true);
      const updated = await window.electronAPI.updateContextPolicy(channel.id, contextType, {
        securityMode: updates.securityMode,
        toolRestrictions: updates.toolRestrictions,
      });
      setContextPolicies((prev) => ({
        ...prev,
        [contextType]: updated,
      }));
    } catch (error: Any) {
      console.error("Failed to update context policy:", error);
    } finally {
      setSavingPolicy(false);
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

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.teams.loading", "Loading Microsoft Teams settings...")}
      </div>
    );
  }

  // No channel configured yet
  if (!channel) {
    return (
      <div className="teams-settings">
        <div className="settings-section">
          <h3>{t("settingsx.teams.connectTitle", "Connect Microsoft Teams Bot")}</h3>
          <p className="settings-description">
            {t(
              "settingsx.teams.connectDesc",
              "Create an Azure Bot resource, then enter the credentials here. A public webhook URL is required.",
            )}
          </p>

          <div className="settings-field">
            <label>{t("intg.teams.lblBotName", "Bot Name")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder={t("zl9.teams.phBotName", "My ThWork Bot")}
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
            />
          </div>

          <div className="settings-field">
            <label>{t("intg.teams.lblAppId", "Microsoft App ID")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.teams.hintAppId",
                "Found in Azure Portal &gt; Bot Services &gt; Configuration",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.teams.lblAppPassword", "Microsoft App Password")}</label>
            <input
              type="password"
              className="settings-input"
              placeholder={t("zl9.teams.phClientSecret", "Client Secret")}
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.teams.hintAppPassword",
                "Create in Azure Portal &gt; App Registrations &gt; Certificates &amp; secrets",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.teams.lblTenantId", "Tenant ID (Optional)")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder={t("zl9.teams.phTenantEmpty", "Leave empty for multi-tenant")}
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.teams.hintTenantId",
                "Required only for single-tenant apps. Leave empty for multi-tenant.",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.teams.lblWebhookPort", "Webhook Port")}</label>
            <input
              type="number"
              className="settings-input"
              placeholder="3978"
              value={webhookPort}
              onChange={(e) => setWebhookPort(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.teams.hintWebhookPort",
                "Local port for receiving Teams messages (default: 3978)",
              )}
            </p>
          </div>

          <div className="settings-field">
            <label>{t("intg.teams.lblSecurityMode", "Security Mode")}</label>
            <select
              className="settings-select"
              value={securityMode}
              onChange={(e) => setSecurityMode(e.target.value as SecurityMode)}
            >
              <option value="pairing">
                {t("intg.teams.opt.pairingRec", "Pairing Code (Recommended)")}
              </option>
              <option value="allowlist">
                {t("intg.teams.opt.allowlistOnly", "Allowlist Only")}
              </option>
              <option value="open">
                {t("intg.teams.opt.openAnyone", "Open (Anyone can use)")}
              </option>
            </select>
            <p className="settings-hint">
              {securityMode === "pairing" &&
                t(
                  "intg.teams.hintPairing",
                  "Users must enter a code generated in this app to use the bot",
                )}
              {securityMode === "allowlist" &&
                t("intg.teams.hintAllowlist", "Only pre-approved Teams user IDs can use the bot")}
              {securityMode === "open" &&
                t(
                  "intg.teams.hintOpen",
                  "Anyone who messages the bot can use it (not recommended)",
                )}
            </p>
          </div>

          {testResult && (
            <div className={`test-result ${testResult.success ? "success" : "error"}`}>
              {testResult.success ? (
                <>
                  {t("intg.teams.connectedAs", "✓ Connected as {name}", {
                    name: String(testResult.botUsername ?? ""),
                  })}
                </>
              ) : (
                <>{t("intg.teams.failed", "✗ {msg}", { msg: testResult.error ?? "" })}</>
              )}
            </div>
          )}

          <button
            className="button-primary"
            onClick={handleAddChannel}
            disabled={saving || !appId.trim() || !appPassword.trim()}
          >
            {saving
              ? t("settingsx.teams.adding", "Adding...")
              : t("settingsx.teams.add", "Add Teams Bot")}
          </button>
        </div>

        <div className="settings-section">
          <h4>{t("zl9.teams.setupTitle", "Setup Instructions")}</h4>
          <ol className="setup-instructions">
            <li>
              {t("zl9.teams.goTo", "Go to")}{" "}
              <a
                href="https://portal.azure.com/#create/Microsoft.AzureBot"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("zl9.teams.azureLink", "Azure Portal - Create Bot")}
              </a>
            </li>
            <li>
              {t(
                "zl9.teams.stepBotResource",
                "Create a new Azure Bot resource with Multi-tenant or Single-tenant type",
              )}
            </li>
            <li>
              {t("zl9.teams.stepConfA", "In the Bot resource, go to")}{" "}
              <strong>{t("zl9.teams.confBold", "Configuration")}</strong>{" "}
              {t("zl9.teams.stepConfB", "to find the Microsoft App ID")}
            </li>
            <li>
              {t(
                "zl9.teams.stepPwd",
                'Click "Manage Password" to go to App Registration, then create a new client secret',
              )}
            </li>
            <li>
              {t("zl9.teams.stepChA", "In")}{" "}
              <strong>{t("zl9.teams.channelsBold", "Channels")}</strong>
              {t("zl9.teams.stepChB", ", add Microsoft Teams as a channel")}
            </li>
            <li>
              {t(
                "zl9.teams.stepNgrokIntro",
                "Set up ngrok or a tunnel to expose your local webhook:",
              )}
              <ul>
                <li>
                  <code>ngrok http 3978</code>
                </li>
                <li>
                  {t("zl9.teams.stepEp", "Set messaging endpoint to:")}{" "}
                  <code>https://your-ngrok-url/api/messages</code>
                </li>
              </ul>
            </li>
            <li>
              {t(
                "zl9.teams.stepMsgEp",
                "In Azure Bot &gt; Configuration, set the Messaging endpoint to your public URL +",
              )}{" "}
              <code>/api/messages</code>
            </li>
          </ol>
        </div>

        <div className="settings-section">
          <h4>{t("intg.teams.requiredPermissions", "Required Permissions")}</h4>
          <p className="settings-description">
            {t(
              "settingsx.teams.graphPerms",
              "Ensure your Azure Bot has these Microsoft Graph permissions:",
            )}
          </p>
          <ul className="permissions-list">
            <li>
              <code>User.Read</code> {t("zl9.teams.permUserRead", "- Read user profile")}
            </li>
            <li>
              <code>ChannelMessage.Send</code>{" "}
              {t("zl9.teams.permSend", "- Send messages in channels")}
            </li>
            <li>
              <code>Chat.ReadWrite</code> {t("zl9.teams.permChats", "- Read and write chats")}
            </li>
          </ul>
        </div>
      </div>
    );
  }

  // Channel is configured
  return (
    <div className="teams-settings">
      <div className="settings-section">
        <div className="channel-header">
          <div className="channel-info">
            <h3>
              {channel.name}
              {channel.botUsername && <span className="bot-username">@{channel.botUsername}</span>}
            </h3>
            <div className={`channel-status ${channel.status}`}>
              {channel.status === "connected" && t("intg.teams.st.connected", "● Connected")}
              {channel.status === "connecting" && t("intg.teams.st.connecting", "○ Connecting...")}
              {channel.status === "disconnected" &&
                t("intg.teams.st.disconnected", "○ Disconnected")}
              {channel.status === "error" && t("intg.teams.st.error", "● Error")}
            </div>
          </div>
          <div className="channel-actions">
            <button
              className={channel.enabled ? "button-secondary" : "button-primary"}
              onClick={handleToggleEnabled}
              disabled={saving}
            >
              {channel.enabled
                ? t("settingsx.teams.disable", "Disable")
                : t("settingsx.teams.enable", "Enable")}
            </button>
            <button
              className="button-secondary"
              onClick={handleTestConnection}
              disabled={testing || !channel.enabled}
            >
              {testing
                ? t("settingsx.teams.testing", "Testing...")
                : t("settingsx.teams.test", "Test")}
            </button>
            <button className="button-danger" onClick={handleRemoveChannel} disabled={saving}>
              {t("settingsx.teams.remove", "Remove")}
            </button>
          </div>
        </div>

        {testResult && (
          <div className={`test-result ${testResult.success ? "success" : "error"}`}>
            {testResult.success ? (
              <>{t("intg.teams.connSuccess", "✓ Connection successful")}</>
            ) : (
              <>{t("intg.teams.failed", "✗ {msg}", { msg: testResult.error ?? "" })}</>
            )}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h4>{t("intg.teams.securityMode", "Security Mode")}</h4>
        <select
          className="settings-select"
          value={securityMode}
          onChange={(e) => handleUpdateSecurityMode(e.target.value as SecurityMode)}
        >
          <option value="pairing">{t("intg.teams.opt.pairing", "Pairing Code")}</option>
          <option value="allowlist">{t("intg.teams.opt.allowlistOnly", "Allowlist Only")}</option>
          <option value="open">{t("intg.teams.opt.open", "Open")}</option>
        </select>
      </div>

      {securityMode === "pairing" && (
        <div className="settings-section">
          <h4>{t("intg.teams.genCodeTitle", "Generate DM Pairing Code")}</h4>
          <p className="settings-description">
            {t(
              "settingsx.teams.genCodeDesc",
              "Generate a one-time code for a user to enter in Teams to gain access.",
            )}
          </p>
          {pairingCode && pairingExpiresAt > 0 ? (
            <PairingCodeDisplay
              code={pairingCode}
              expiresAt={pairingExpiresAt}
              onRegenerate={handleGeneratePairingCode}
              isRegenerating={generatingCode}
            />
          ) : (
            <button
              className="button-secondary"
              onClick={handleGeneratePairingCode}
              disabled={generatingCode}
            >
              {generatingCode
                ? t("settingsx.teams.generating", "Generating...")
                : t("settingsx.teams.genCode", "Generate DM Code")}
            </button>
          )}
        </div>
      )}

      {/* Per-Context Security Policies (DM vs Group) */}
      <div className="settings-section">
        <h4>{t("intg.teams.contextPolicies", "Context Policies")}</h4>
        <p className="settings-description">
          {t(
            "settingsx.teams.policyDesc",
            "Configure different security settings for direct messages vs group chats.",
          )}
        </p>
        <ContextPolicySettings
          channelId={channel.id}
          channelType="teams"
          policies={contextPolicies}
          onPolicyChange={handlePolicyChange}
          isSaving={savingPolicy}
        />
      </div>

      <ChannelOwnerSettings
        channel={channel}
        users={users}
        onSaved={(config) =>
          setChannel((prev) =>
            prev && prev.id === channel.id
              ? { ...prev, config: { ...prev.config, ownerUserIds: config.ownerUserIds } }
              : prev,
          )
        }
      />

      <ChannelDecisionSettings
        key={channel.id}
        channel={channel}
        onSaved={(enabled) =>
          setChannel((prev) =>
            prev && prev.id === channel.id
              ? { ...prev, config: { ...prev.config, decisionMessagesEnabled: enabled } }
              : prev,
          )
        }
      />

      <div className="settings-section">
        <h4>{t("intg.teams.authorizedUsers", "Authorized Users")}</h4>
        {users.length === 0 ? (
          <p className="settings-description">
            {t("settingsx.teams.noUsers", "No users have connected yet.")}
          </p>
        ) : (
          <div className="users-list">
            {users.map((user) => (
              <div key={user.id} className="user-item">
                <div className="user-info">
                  <span className="user-name">{user.displayName}</span>
                  {user.username && <span className="user-username">@{user.username}</span>}
                  <span className={`user-status ${user.allowed ? "allowed" : "pending"}`}>
                    {user.allowed
                      ? t("intg.teams.st.allowed", "✓ Allowed")
                      : t("intg.teams.st.pending", "○ Pending")}
                  </span>
                </div>
                {user.allowed && (
                  <button
                    className="button-small button-danger"
                    onClick={() => handleRevokeAccess(user.channelUserId)}
                  >
                    {t("settingsx.teams.revoke", "Revoke All Access")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="settings-section">
        <h4>{t("intg.teams.howToUse", "How to Use")}</h4>
        <div className="commands-list">
          <p className="settings-description">
            {t(
              "settingsx.teams.usageHint",
              "Direct message the bot or mention it (@BotName) in a Teams channel to start a task.",
            )}
          </p>
          <div className="command-item">
            <code>/start</code> {t("zl9.teams.cmdStart", "- Start the bot and get help")}
          </div>
          <div className="command-item">
            <code>/help</code> {t("zl9.teams.cmdHelp", "- Show available commands")}
          </div>
          <div className="command-item">
            <code>/workspaces</code> {t("zl9.teams.cmdWorkspaces", "- List available workspaces")}
          </div>
          <div className="command-item">
            <code>/workspace</code>{" "}
            {t("zl9.teams.cmdWorkspace", "- Select or show current workspace")}
          </div>
          <div className="command-item">
            <code>/newtask</code> {t("zl9.teams.cmdNewTask", "- Start a fresh task/conversation")}
          </div>
          <div className="command-item">
            <code>/status</code> {t("zl9.teams.cmdStatus", "- Check bot status")}
          </div>
          <div className="command-item">
            <code>/cancel</code> {t("zl9.teams.cmdCancel", "- Cancel current task")}
          </div>
          <div className="command-item">
            <code>/pair</code> {t("zl9.teams.cmdPair", "- Pair with a pairing code")}
          </div>
        </div>
      </div>
    </div>
  );
}
