import { useState, useEffect, useCallback } from "react";
import { ChannelOwnerSettings } from "./ChannelOwnerSettings";
import { Lightbulb } from "lucide-react";
import { ChannelData, ChannelUserData, SecurityMode } from "../../shared/types";
import { ResearchChannelsSettings } from "./ResearchChannelsSettings";
import { ChannelSpecializationSettings } from "./ChannelSpecializationSettings";
import QRCode from "qrcode";
import { useI18n } from "../i18n";

interface WhatsAppSettingsProps {
  onStatusChange?: (connected: boolean) => void;
}

export function WhatsAppSettings({ onStatusChange }: WhatsAppSettingsProps) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [users, setUsers] = useState<ChannelUserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    error?: string;
    phoneNumber?: string;
  } | null>(null);

  // Form state
  const [channelName, setChannelName] = useState("WhatsApp");
  const [securityMode, setSecurityMode] = useState<SecurityMode>("pairing");
  const [allowedNumbers, setAllowedNumbers] = useState("");
  const [selfChatMode, setSelfChatMode] = useState(true);
  const [responsePrefix, setResponsePrefix] = useState("🤖");
  const [ingestNonSelfChatsInSelfChatMode, setIngestNonSelfChatsInSelfChatMode] = useState(false);

  // QR code state
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  // Pairing code state
  const [pairingCode, setPairingCode] = useState<string | null>(null);

  const loadChannel = useCallback(async () => {
    try {
      setLoading(true);
      const channels = await window.electronAPI.getGatewayChannels();
      const whatsappChannel = channels.find((c: ChannelData) => c.type === "whatsapp");

      if (whatsappChannel) {
        setChannel(whatsappChannel);
        setChannelName(whatsappChannel.name);
        setSecurityMode(whatsappChannel.securityMode);
        onStatusChange?.(whatsappChannel.status === "connected");

        // Load self-chat mode settings from config
        if (whatsappChannel.config) {
          setSelfChatMode(whatsappChannel.config.selfChatMode ?? true);
          setResponsePrefix(whatsappChannel.config.responsePrefix ?? "🤖");
          setIngestNonSelfChatsInSelfChatMode(
            whatsappChannel.config.ingestNonSelfChatsInSelfChatMode ?? false,
          );
        }

        // Load users for this channel
        const channelUsers = await window.electronAPI.getGatewayUsers(whatsappChannel.id);
        setUsers(channelUsers);

        // Check for QR code
        const info = await window.electronAPI.getWhatsAppInfo?.();
        if (info?.qrCode) {
          setQrCode(info.qrCode);
        }
      }
    } catch (error) {
      console.error("Failed to load WhatsApp channel:", error);
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    loadChannel();

    // Listen for QR code updates
    const handleQrCode = (_event: Any, qr: string) => {
      setQrCode(qr);
      setQrLoading(false);
    };

    const handleWhatsAppConnected = () => {
      setQrCode(null);
      setQrLoading(false);
      loadChannel();
    };

    const eventApi = window.electronAPI as unknown as {
      onWhatsAppQRCode?: (callback: (event: unknown, qr: string) => void) => unknown;
      onWhatsAppConnected?: (callback: () => void) => unknown;
      onWhatsAppStatus?: (callback: (event: unknown, data: { status: string }) => void) => unknown;
    };
    const unsubscribeQrCode = eventApi.onWhatsAppQRCode?.(handleQrCode);
    const unsubscribeConnected = eventApi.onWhatsAppConnected?.(handleWhatsAppConnected);
    const unsubscribeStatus = eventApi.onWhatsAppStatus?.((_event, data) => {
      if (data?.status === "connected") {
        handleWhatsAppConnected();
      } else if (data?.status === "error" || data?.status === "disconnected") {
        setQrLoading(false);
        setTestResult({
          success: false,
          error: "WhatsApp connection needs attention. Check the channel status on the host.",
        });
        void loadChannel();
      }
    });

    return () => {
      for (const unsubscribe of [unsubscribeQrCode, unsubscribeConnected, unsubscribeStatus]) {
        if (typeof unsubscribe === "function") unsubscribe();
      }
    };
  }, [loadChannel]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onGatewayUsersUpdated?.((data) => {
      if (data?.channelType !== "whatsapp") return;
      if (channel && data?.channelId && data.channelId !== channel.id) return;
      loadChannel();
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [channel?.id, loadChannel]);

  // Render QR code when it changes
  useEffect(() => {
    if (qrCode) {
      renderQRCode(qrCode);
    }
  }, [qrCode]);

  const renderQRCode = async (qr: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(qr, {
        width: 256,
        margin: 2,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });
      setQrDataUrl(dataUrl);
    } catch (error) {
      console.error("Failed to render QR code:", error);
    }
  };

  const handleAddChannel = async () => {
    try {
      setSaving(true);
      setTestResult(null);
      setQrLoading(true);

      await window.electronAPI.addGatewayChannel({
        type: "whatsapp",
        name: channelName,
        securityMode,
        allowedNumbers: allowedNumbers
          .split(",")
          .map((n) => n.trim().replace(/[^0-9]/g, ""))
          .filter(Boolean),
        selfChatMode,
        responsePrefix,
        ingestNonSelfChatsInSelfChatMode,
      });

      await loadChannel();
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
      setQrLoading(false);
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
          "intg.whatsapp.removeConfirm",
          "Are you sure you want to remove the WhatsApp channel? This will log out your WhatsApp session.",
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
      setQrCode(null);
      onStatusChange?.(false);
    } catch (error: Any) {
      setTestResult({ success: false, error: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (!channel) return;

    if (
      !confirm(
        t(
          "intg.whatsapp.logoutConfirm",
          "Are you sure you want to log out from WhatsApp? You will need to scan the QR code again.",
        ),
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      await window.electronAPI.whatsAppLogout?.();
      setQrCode(null);
      await loadChannel();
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

  const handleUpdateSelfChatMode = async (enabled: boolean) => {
    if (!channel) return;

    try {
      await window.electronAPI.updateGatewayChannel({
        id: channel.id,
        config: {
          ...channel.config,
          selfChatMode: enabled,
        },
      });
      setSelfChatMode(enabled);
      setChannel({
        ...channel,
        config: { ...channel.config, selfChatMode: enabled },
      });
    } catch (error: Any) {
      console.error("Failed to update self-chat mode:", error);
    }
  };

  const handleUpdateResponsePrefix = async () => {
    if (!channel) return;

    try {
      await window.electronAPI.updateGatewayChannel({
        id: channel.id,
        config: {
          ...channel.config,
          responsePrefix,
        },
      });
      setChannel({
        ...channel,
        config: { ...channel.config, responsePrefix },
      });
    } catch (error: Any) {
      console.error("Failed to update response prefix:", error);
    }
  };

  const handleUpdateIngestNonSelfChats = async (enabled: boolean) => {
    if (!channel) return;

    try {
      await window.electronAPI.updateGatewayChannel({
        id: channel.id,
        config: {
          ...channel.config,
          ingestNonSelfChatsInSelfChatMode: enabled,
        },
      });
      setIngestNonSelfChatsInSelfChatMode(enabled);
      setChannel({
        ...channel,
        config: { ...channel.config, ingestNonSelfChatsInSelfChatMode: enabled },
      });
    } catch (error: Any) {
      console.error("Failed to update ingest setting:", error);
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

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.whatsapp.loading", "Loading WhatsApp settings...")}
      </div>
    );
  }

  // No channel configured yet
  if (!channel) {
    return (
      <div className="whatsapp-settings">
        <div className="settings-section">
          <h3>{t("settingsx.whatsapp.connectTitle", "Connect WhatsApp")}</h3>
          <p className="settings-description">
            {t(
              "settingsx.whatsapp.connectDesc",
              "Connect your WhatsApp account to receive and send messages. You'll need to scan a QR code with the WhatsApp app on your phone.",
            )}
          </p>

          <div className="settings-field">
            <label>{t("intg.whatsapp.lblChannelName", "Channel Name")}</label>
            <input
              type="text"
              className="settings-input"
              placeholder="My WhatsApp"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
            />
          </div>

          <div className="settings-field">
            <label>{t("intg.whatsapp.lblSecurityMode", "Security Mode")}</label>
            <select
              className="settings-select"
              value={securityMode}
              onChange={(e) => setSecurityMode(e.target.value as SecurityMode)}
            >
              <option value="open">
                {t("intg.whatsapp.opt.openAnyone", "Open (anyone can message)")}
              </option>
              <option value="allowlist">
                {t("intg.whatsapp.opt.allowlistNums", "Allowlist (specific numbers only)")}
              </option>
              <option value="pairing">
                {t("intg.whatsapp.opt.pairingCode", "Pairing (require code to connect)")}
              </option>
            </select>
            <p className="settings-hint">
              {t(
                "intg.whatsapp.hintSecurityMode",
                "Controls who can interact with your bot via WhatsApp",
              )}
            </p>
          </div>

          {securityMode === "allowlist" && (
            <div className="settings-field">
              <label>{t("intg.whatsapp.lblAllowedNumbers", "Allowed Phone Numbers")}</label>
              <input
                type="text"
                className="settings-input"
                placeholder="14155551234, 14155555678"
                value={allowedNumbers}
                onChange={(e) => setAllowedNumbers(e.target.value)}
              />
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.hintAllowedNumbers",
                  "Comma-separated phone numbers in E.164 format (without +)",
                )}
              </p>
            </div>
          )}

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.whatsapp.selfChatMode", "Self-Chat Mode")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={selfChatMode}
                  onChange={(e) => setSelfChatMode(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "intg.whatsapp.hintSelfChat",
                "Enable this if you're using your own WhatsApp number (messaging yourself). Bot responses will be prefixed to distinguish them from your messages.",
              )}
            </p>
          </div>

          {selfChatMode && (
            <div className="settings-field">
              <label>{t("intg.whatsapp.lblResponsePrefix", "Response Prefix")}</label>
              <input
                type="text"
                className="settings-input settings-input--narrow"
                placeholder="🤖"
                value={responsePrefix}
                onChange={(e) => setResponsePrefix(e.target.value)}
              />
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.hintResponsePrefix",
                  'Prefix added to bot messages (e.g., "🤖" or "[ThWork]")',
                )}
              </p>
            </div>
          )}

          {selfChatMode && (
            <div className="settings-field">
              <div className="settings-checkbox-label">
                <span>{t("intg.whatsapp.ingestOtherChats", "Ingest Other Chats (Log-Only)")}</span>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={ingestNonSelfChatsInSelfChatMode}
                    onChange={(e) => setIngestNonSelfChatsInSelfChatMode(e.target.checked)}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.hintIngest",
                  "When enabled, ThWork OS will ingest messages from your other WhatsApp chats into the local log (for scheduled digests/follow-ups), but will not reply outside the self-chat.",
                )}
              </p>
            </div>
          )}

          <div className="settings-info-box">
            <strong>
              <Lightbulb
                size={13}
                strokeWidth={2}
                style={{ display: "inline", verticalAlign: "text-bottom" }}
              />{" "}
              <>
                {t("intg.whatsapp.tipLead", "Tip: ")}
                {t(
                  "intg.whatsapp.tip",
                  "For the best experience, use a separate WhatsApp number for the bot. This way the bot appears as a separate contact instead of messaging yourself.",
                )}
              </>
            </strong>
          </div>

          {testResult && (
            <div className={`test-result ${testResult.success ? "success" : "error"}`}>
              {testResult.success ? (
                <>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
                    <path d="M22 4L12 14.01l-3-3" />
                  </svg>
                  {t("intg.whatsapp.connectedAs", "Connected as {number}", {
                    number: String(testResult.phoneNumber ?? ""),
                  })}
                </>
              ) : (
                <>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                  {testResult.error || t("intg.whatsapp.connFailed", "Connection failed")}
                </>
              )}
            </div>
          )}

          <div className="settings-actions">
            <button className="button-primary" onClick={handleAddChannel} disabled={saving}>
              {saving
                ? t("settingsx.whatsapp.connecting", "Connecting...")
                : t("settingsx.whatsapp.connect", "Connect WhatsApp")}
            </button>
          </div>
        </div>

        <div className="settings-section settings-info">
          <h4>{t("intg.whatsapp.howItWorks", "How it works")}</h4>
          <ol className="settings-steps">
            <li>{t("intg.whatsapp.step1", 'Click "Connect WhatsApp" above')}</li>
            <li>{t("intg.whatsapp.step2", "A QR code will appear")}</li>
            <li>{t("intg.whatsapp.step3", "Open WhatsApp on your phone")}</li>
            <li>{t("intg.whatsapp.step4", "Go to Settings > Linked Devices")}</li>
            <li>{t("intg.whatsapp.step5", 'Tap "Link a Device" and scan the QR code')}</li>
          </ol>
          <p className="settings-warning">
            <strong>{t("intg.whatsapp.noteLabel", "Note:")}</strong>{" "}
            {t(
              "intg.whatsapp.noteLogout",
              "WhatsApp Web sessions may be logged out if you use the same account on another WhatsApp Web instance.",
            )}
          </p>
        </div>
      </div>
    );
  }

  // Show QR code if waiting for authentication
  if (qrCode || qrLoading) {
    return (
      <div className="whatsapp-settings">
        <div className="settings-section">
          <h3>{t("settingsx.whatsapp.scanQr", "Scan QR Code")}</h3>
          <p className="settings-description">
            {t(
              "settingsx.whatsapp.scanQrDesc",
              "Open WhatsApp on your phone, go to Settings > Linked Devices, and scan this QR code.",
            )}
          </p>

          <div className="qr-code-container">
            {qrLoading && !qrDataUrl ? (
              <div className="qr-loading">
                <svg
                  className="spinner"
                  width="48"
                  height="48"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 12a9 9 0 11-6.219-8.56" />
                </svg>
                <span>{t("intg.whatsapp.generatingQr", "Generating QR code...")}</span>
              </div>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={t("intg.whatsapp.qrAlt", "WhatsApp QR Code")}
                className="qr-image"
                style={{ width: 256, height: 256 }}
              />
            ) : (
              <div className="qr-loading">
                <span>{t("intg.whatsapp.waitingQr", "Waiting for QR code...")}</span>
              </div>
            )}
          </div>

          {qrCode && (
            <p className="settings-hint qr-hint">
              {t(
                "intg.whatsapp.qrHint",
                "QR code refreshes automatically. If it doesn't work, try removing and re-adding the channel.",
              )}
            </p>
          )}

          <div className="settings-actions">
            <button className="button-secondary" onClick={handleRemoveChannel} disabled={saving}>
              {t("settingsx.whatsapp.cancel", "Cancel")}
            </button>
          </div>
        </div>

        <div className="settings-section">
          <h3>{t("settingsx.whatsapp.selfChat", "Self-Chat Mode")}</h3>
          <p className="settings-description">
            {t(
              "settingsx.whatsapp.selfChatDesc",
              "Configure how the bot identifies its messages when messaging yourself",
            )}
          </p>

          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.whatsapp.selfChatModeEnabled", "Self-Chat Mode Enabled")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={selfChatMode}
                  onChange={(e) => {
                    setSelfChatMode(e.target.checked);
                    if (channel) {
                      handleUpdateSelfChatMode(e.target.checked);
                    }
                  }}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "intg.whatsapp.hintSelfChat2",
                "Enable this if you're using your own WhatsApp number. Bot responses will be prefixed to distinguish them from your messages.",
              )}
            </p>
          </div>

          {selfChatMode && (
            <div className="settings-field">
              <label>{t("intg.whatsapp.lblResponsePrefix", "Response Prefix")}</label>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  className="settings-input settings-input--narrow"
                  placeholder="🤖"
                  value={responsePrefix}
                  onChange={(e) => setResponsePrefix(e.target.value)}
                />
                {channel && (
                  <button
                    className="button-small button-secondary"
                    onClick={handleUpdateResponsePrefix}
                  >
                    {t("intg.whatsapp.save", "Save")}
                  </button>
                )}
              </div>
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.hintResponsePrefix",
                  'Prefix added to bot messages (e.g., "🤖" or "[ThWork]")',
                )}
              </p>
            </div>
          )}

          {selfChatMode && (
            <div className="settings-field">
              <div className="settings-checkbox-label">
                <span>{t("intg.whatsapp.ingestOtherChats", "Ingest Other Chats (Log-Only)")}</span>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={ingestNonSelfChatsInSelfChatMode}
                    onChange={(e) => {
                      setIngestNonSelfChatsInSelfChatMode(e.target.checked);
                      if (channel) {
                        handleUpdateIngestNonSelfChats(e.target.checked);
                      }
                    }}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.hintIngest2",
                  "In self-chat mode, this ingests your other WhatsApp chats into the local log without replying.",
                )}
              </p>
            </div>
          )}

          <div className="settings-info-box">
            <strong>
              <Lightbulb
                size={13}
                strokeWidth={2}
                style={{ display: "inline", verticalAlign: "text-bottom" }}
              />{" "}
              {t("intg.whatsapp.tipLead", "Tip: ")}
            </strong>{" "}
            <>
              {t("intg.whatsapp.tipLead", "Tip: ")}
              {t(
                "intg.whatsapp.tip2",
                "For the best experience, use a separate WhatsApp number for the bot. Then disable self-chat mode - your bot will appear as a separate contact.",
              )}
            </>
          </div>
        </div>
      </div>
    );
  }

  // Channel is configured and connected
  return (
    <div className="whatsapp-settings">
      <div className="settings-section">
        <div className="channel-header">
          <div className="channel-info">
            <h3>
              {channel.name}
              {channel.botUsername && <span className="bot-username">+{channel.botUsername}</span>}
            </h3>
            <div className={`channel-status ${channel.status}`}>
              {channel.status === "connected" && t("intg.whatsapp.st.connected", "● Connected")}
              {channel.status === "connecting" &&
                t("intg.whatsapp.st.connecting", "○ Connecting...")}
              {channel.status === "disconnected" &&
                t("intg.whatsapp.st.disconnected", "○ Disconnected")}
              {channel.status === "error" && t("intg.whatsapp.st.error", "● Error")}
            </div>
          </div>
          <div className="channel-actions">
            <button
              className={channel.enabled ? "button-secondary" : "button-primary"}
              onClick={handleToggleEnabled}
              disabled={saving}
            >
              {channel.enabled
                ? t("settingsx.whatsapp.disable", "Disable")
                : t("settingsx.whatsapp.enable", "Enable")}
            </button>
            <button
              className="button-secondary"
              onClick={handleTestConnection}
              disabled={testing || !channel.enabled}
            >
              {testing
                ? t("settingsx.whatsapp.testing", "Testing...")
                : t("settingsx.whatsapp.test", "Test")}
            </button>
            <button className="button-secondary" onClick={handleLogout} disabled={saving}>
              {t("settingsx.whatsapp.logout", "Logout")}
            </button>
            <button className="button-danger" onClick={handleRemoveChannel} disabled={saving}>
              {t("settingsx.whatsapp.remove", "Remove")}
            </button>
          </div>
        </div>

        {testResult && (
          <div className={`test-result ${testResult.success ? "success" : "error"}`}>
            {testResult.success ? (
              <>{t("intg.whatsapp.connSuccess", "✓ Connection successful")}</>
            ) : (
              <>
                {t("intg.whatsapp.failed", "✗ {msg}", {
                  msg: testResult.error ?? t("intg.whatsapp.connFailed", "Connection failed"),
                })}
              </>
            )}
          </div>
        )}
      </div>

      <ResearchChannelsSettings
        channelId={channel.id}
        channelConfig={(channel.config || {}) as Record<string, unknown>}
        onConfigChange={async (config) => {
          await window.electronAPI.updateGatewayChannel({
            id: channel.id,
            config: { ...channel.config, ...config },
          });
          setChannel({
            ...channel,
            config: { ...channel.config, ...config },
          });
        }}
        channelType="whatsapp"
      />

      <ChannelSpecializationSettings channelId={channel.id} />

      <div className="settings-section">
        <h4>{t("intg.whatsapp.securityMode", "Security Mode")}</h4>
        <select
          className="settings-select"
          value={securityMode}
          onChange={(e) => handleUpdateSecurityMode(e.target.value as SecurityMode)}
        >
          <option value="pairing">{t("intg.whatsapp.opt.pairing", "Pairing Code")}</option>
          <option value="allowlist">
            {t("intg.whatsapp.opt.allowlistOnly", "Allowlist Only")}
          </option>
          <option value="open">{t("intg.whatsapp.opt.open", "Open")}</option>
        </select>
      </div>

      {securityMode === "pairing" && (
        <div className="settings-section">
          <h4>{t("intg.whatsapp.genCodeTitle", "Generate DM Pairing Code")}</h4>
          <p className="settings-description">
            {t(
              "settingsx.whatsapp.genCodeDesc",
              "Generate a one-time code for a user to enter in WhatsApp to gain access.",
            )}
          </p>
          <button className="button-secondary" onClick={handleGeneratePairingCode}>
            {t("settingsx.whatsapp.genCode", "Generate DM Code")}
          </button>
          {pairingCode && (
            <div className="pairing-code-display">
              <span className="pairing-code">{pairingCode}</span>
              <p className="settings-hint">
                {t(
                  "intg.whatsapp.pairHint",
                  "User should send this code to the bot within 5 minutes",
                )}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="settings-section">
        <h4>{t("intg.whatsapp.selfChatModeTitle", "Self-Chat Mode")}</h4>
        <p className="settings-description">
          {t(
            "settingsx.whatsapp.selfChatDesc2",
            "Configure how the bot identifies its messages when messaging yourself",
          )}
        </p>

        <div className="settings-field">
          <div className="settings-checkbox-label">
            <span>{t("intg.whatsapp.selfChatModeEnabled", "Self-Chat Mode Enabled")}</span>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={selfChatMode}
                onChange={(e) => handleUpdateSelfChatMode(e.target.checked)}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <p className="settings-hint">
            {t(
              "intg.whatsapp.hintSelfChat3",
              "Enable this if you're using your own WhatsApp number. Bot responses will be prefixed to distinguish them from your messages.",
            )}
          </p>
        </div>

        {selfChatMode && (
          <div className="settings-field">
            <label>{t("intg.whatsapp.lblResponsePrefix", "Response Prefix")}</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input
                type="text"
                className="settings-input settings-input--narrow"
                placeholder="🤖"
                value={responsePrefix}
                onChange={(e) => setResponsePrefix(e.target.value)}
              />
              <button
                className="button-small button-secondary"
                onClick={handleUpdateResponsePrefix}
              >
                {t("intg.whatsapp.save", "Save")}
              </button>
            </div>
            <p className="settings-hint">
              {t(
                "intg.whatsapp.hintResponsePrefix",
                'Prefix added to bot messages (e.g., "🤖" or "[ThWork]")',
              )}
            </p>
          </div>
        )}

        {selfChatMode && (
          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("intg.whatsapp.ingestOtherChats", "Ingest Other Chats (Log-Only)")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={ingestNonSelfChatsInSelfChatMode}
                  onChange={(e) => handleUpdateIngestNonSelfChats(e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "intg.whatsapp.hintIngest3",
                "In self-chat mode, ingest messages from your other WhatsApp chats into the local log without replying.",
              )}
            </p>
          </div>
        )}

        <div className="settings-info-box">
          <strong>
            <Lightbulb
              size={13}
              strokeWidth={2}
              style={{ display: "inline", verticalAlign: "text-bottom" }}
            />{" "}
            {t("intg.whatsapp.tipLead", "Tip: ")}
          </strong>{" "}
          <>
            {t("intg.whatsapp.tipLead", "Tip: ")}
            {t(
              "intg.whatsapp.tip2",
              "For the best experience, use a separate WhatsApp number for the bot. Then disable self-chat mode - your bot will appear as a separate contact.",
            )}
          </>
        </div>
      </div>

      <ChannelOwnerSettings
        channel={channel}
        users={users}
        onSaved={(config) => setChannel((prev) => (prev ? { ...prev, config } : prev))}
      />

      <div className="settings-section">
        <h4>{t("intg.whatsapp.authorizedUsers", "Authorized Users")}</h4>
        {users.length === 0 ? (
          <p className="settings-description">
            {t("settingsx.whatsapp.noUsers", "No users have connected yet.")}
          </p>
        ) : (
          <div className="users-list">
            {users.map((user) => (
              <div key={user.id} className="user-item">
                <div className="user-info">
                  <span className="user-name">{user.displayName || user.channelUserId}</span>
                  <span className="user-username">+{user.channelUserId}</span>
                  <span className={`user-status ${user.allowed ? "allowed" : "pending"}`}>
                    {user.allowed
                      ? t("intg.whatsapp.st.allowed", "✓ Allowed")
                      : t("intg.whatsapp.st.pending", "○ Pending")}
                  </span>
                </div>
                {user.allowed && (
                  <button
                    className="button-small button-danger"
                    onClick={() => handleRevokeAccess(user.channelUserId)}
                  >
                    {t("settingsx.whatsapp.revoke", "Revoke All Access")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
