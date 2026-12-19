import { useCallback, useEffect, useState } from "react";
import type {
  MeetingArtifactSummary,
  TeamsMeetingSettingsView,
  TeamsMeetingStatus,
} from "../../shared/types";
import { tr, useI18n } from "../i18n";

function formatTime(value?: string): string {
  return value ? new Date(value).toLocaleString() : tr("intg.teammeeting.never", "never");
}

export function TeamsMeetingSettings() {
  const { t } = useI18n();
  const stateLabels: Record<TeamsMeetingStatus["state"], string> = {
    disconnected: t("intg.teammeeting.state.disconnected", "Not connected"),
    idle: t("intg.teammeeting.state.idle", "Connected"),
    syncing: t("intg.teammeeting.state.syncing", "Syncing"),
    error: t("intg.teammeeting.state.error", "Last sync failed"),
    auth_expired: t("intg.teammeeting.state.authExpired", "Sign-in expired"),
    blocked: t("intg.teammeeting.state.blocked", "Blocked by tenant policy"),
  };
  const [settings, setSettings] = useState<TeamsMeetingSettingsView | null>(null);
  const [status, setStatus] = useState<TeamsMeetingStatus | null>(null);
  const [artifacts, setArtifacts] = useState<MeetingArtifactSummary[]>([]);
  const [clientId, setClientId] = useState("");
  const [tenant, setTenant] = useState("");
  const [pollInterval, setPollInterval] = useState("15");
  const [lookback, setLookback] = useState("48");
  const [notificationUrl, setNotificationUrl] = useState("");
  const [notificationPort, setNotificationPort] = useState("3984");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [nextSettings, nextStatus, nextArtifacts] = await Promise.all([
      window.electronAPI.getTeamsMeetingSettings(),
      window.electronAPI.getTeamsMeetingStatus(),
      window.electronAPI.listMeetingArtifacts({ provider: "teams", limit: 25 }),
    ]);
    setSettings(nextSettings);
    setStatus(nextStatus);
    setArtifacts(nextArtifacts);
    setClientId((current) => current || nextSettings.clientId || "");
    setTenant((current) => current || nextSettings.tenant || "");
    setPollInterval(String(nextSettings.pollIntervalMinutes));
    setLookback(String(nextSettings.lookbackHours));
    setNotificationUrl(nextSettings.notificationPublicUrl || "");
    setNotificationPort(String(nextSettings.notificationPort));
  }, []);

  useEffect(() => {
    void load().catch((error) => setMessage({ ok: false, text: String(error?.message || error) }));
    return window.electronAPI.onMeetingArtifactsChanged(() => void load().catch(() => undefined));
  }, [load]);

  const run = async (label: string, action: () => Promise<unknown>, success?: string) => {
    setBusy(label);
    setMessage(null);
    try {
      await action();
      await load();
      if (success) setMessage({ ok: true, text: success });
    } catch (error: Any) {
      setMessage({ ok: false, text: error?.message || String(error) });
    } finally {
      setBusy(null);
    }
  };

  if (!settings || !status) {
    return (
      <div className="settings-loading">
        {t("intg.teammeeting.loading", "Loading Teams meeting settings...")}
      </div>
    );
  }

  const connected = settings.connected;

  return (
    <div className="googlechat-settings">
      <div className="settings-section">
        <h3>{t("intg.teammeeting.title", "Teams meeting transcripts")}</h3>
        <p className="settings-description">
          {t(
            "intg.teammeeting.desc",
            "Saves transcripts of Teams meetings you organize as local Markdown notes that the agent can read. Recordings are listed but only downloaded when you ask. Requires an Azure app registration with delegated Calendars.Read, OnlineMeetings.Read, OnlineMeetingTranscript.Read.All and OnlineMeetingRecording.Read.All (admin consent), a redirect URI of http://localhost:18767, and tenant transcript API access enabled.",
          )}
        </p>

        <div className="settings-status-row">
          <span
            className={`settings-badge status-${status.state === "idle" ? "connected" : status.state === "syncing" ? "connecting" : status.state === "disconnected" ? "disconnected" : "error"}`}
          >
            {stateLabels[status.state]}
          </span>
          {status.account && <span className="settings-muted">{status.account}</span>}
        </div>
        {status.lastError && status.state !== "idle" && (
          <div className="settings-status error">{status.lastError}</div>
        )}

        {!connected ? (
          <>
            <div className="settings-field">
              <label>{t("intg.teammeeting.lblClientId", "Application (client) ID")}</label>
              <input
                className="settings-input"
                value={clientId}
                placeholder="00000000-0000-0000-0000-000000000000"
                onChange={(e) => setClientId(e.target.value)}
              />
            </div>
            <div className="settings-field">
              <label>{t("intg.teammeeting.lblTenant", "Tenant (Optional)")}</label>
              <input
                className="settings-input"
                value={tenant}
                placeholder={t("intg.teammeeting.phTenant", "organizations or your tenant ID")}
                onChange={(e) => setTenant(e.target.value)}
              />
            </div>
            <button
              className="settings-button settings-button-primary"
              disabled={!clientId.trim() || busy !== null}
              onClick={() =>
                run(
                  "connect",
                  () =>
                    window.electronAPI.connectTeamsMeetings({
                      clientId: clientId.trim(),
                      tenant: tenant.trim() || undefined,
                    }),
                  t(
                    "intg.teammeeting.connected",
                    "Connected. Recent meetings are being checked for transcripts.",
                  ),
                )
              }
            >
              {busy === "connect"
                ? t("intg.teammeeting.waitingSignIn", "Waiting for Microsoft sign-in...")
                : t("intg.teammeeting.connectAccount", "Connect Microsoft account")}
            </button>
          </>
        ) : (
          <>
            <div className="settings-hint">
              {t("intg.teammeeting.lastSync", "Last sync: {a} · Next: {b}", {
                a: formatTime(status.lastSyncAt),
                b: formatTime(status.nextSyncAt),
              })}{" "}
              ·{" "}
              {t("intg.teammeeting.transcriptCount", "{count} transcript(s) saved", {
                count: status.artifactCount,
              })}
              {status.pendingJobs > 0
                ? t("intg.teammeeting.waiting", " · {n} waiting", { n: status.pendingJobs })
                : ""}
            </div>
            {status.failedJobs.length > 0 && (
              <div className="settings-status error">
                {t("intg.teammeeting.fetchFailed", "{count} transcript(s) could not be fetched:", {
                  count: status.failedJobs.length,
                })}{" "}
              </div>
            )}
            <div className="settings-actions">
              <button
                className="settings-button"
                disabled={busy !== null}
                onClick={() => run("sync", () => window.electronAPI.syncTeamsMeetingsNow())}
              >
                {busy === "sync"
                  ? t("intg.teammeeting.syncingNow", "Syncing...")
                  : t("intg.teammeeting.syncNow", "Sync now")}
              </button>
              {status.failedJobs.length > 0 && (
                <button
                  className="settings-button"
                  disabled={busy !== null}
                  onClick={() => run("retry", () => window.electronAPI.retryFailedTeamsMeetings())}
                >
                  {t("intg.teammeeting.retryFailed", "Retry failed")}
                </button>
              )}
              {(status.state === "auth_expired" || status.state === "blocked") && (
                <button
                  className="settings-button"
                  disabled={busy !== null}
                  onClick={() =>
                    run("connect", () =>
                      window.electronAPI.connectTeamsMeetings({
                        clientId: settings.clientId || clientId,
                        tenant: settings.tenant,
                      }),
                    )
                  }
                >
                  {t("intg.teammeeting.reconnect", "Reconnect")}
                </button>
              )}
              <button
                className="settings-button settings-button-danger"
                disabled={busy !== null}
                onClick={() => {
                  if (
                    !confirm(
                      t(
                        "intg.teammeeting.disconnectConfirm",
                        "Disconnect Teams meeting capture? Saved transcripts stay on disk.",
                      ),
                    )
                  )
                    return;
                  void run("disconnect", () => window.electronAPI.disconnectTeamsMeetings());
                }}
              >
                {t("intg.teammeeting.disconnect", "Disconnect")}
              </button>
            </div>
          </>
        )}
        {message && (
          <div className={`settings-status ${message.ok ? "success" : "error"}`}>
            {message.text}
          </div>
        )}
      </div>

      {connected && (
        <div className="settings-section">
          <h3>{t("intg.teammeeting.syncOptions", "Sync options")}</h3>
          <div className="settings-field">
            <label>
              {t("intg.teammeeting.lblPollInterval", "Check for new transcripts every (minutes)")}
            </label>
            <input
              type="number"
              className="settings-input"
              value={pollInterval}
              onChange={(e) => setPollInterval(e.target.value)}
            />
          </div>
          <div className="settings-field">
            <label>{t("intg.teammeeting.lblLookback", "Look back over (hours)")}</label>
            <input
              type="number"
              className="settings-input"
              value={lookback}
              onChange={(e) => setLookback(e.target.value)}
            />
          </div>
          <div className="settings-field">
            <label>
              {t("intg.teammeeting.lblNotificationUrl", "Public notification URL (Optional)")}
            </label>
            <input
              className="settings-input"
              value={notificationUrl}
              placeholder="https://your-tunnel.example.com"
              onChange={(e) => setNotificationUrl(e.target.value)}
            />
            <p className="settings-hint">
              {t(
                "intg.teammeeting.notificationHint",
                "Optional. When set, ThWork subscribes to Graph change notifications on port {port} so new transcripts arrive sooner. The subscription is renewed automatically; polling keeps running either way.",
                { port: notificationPort },
              )}
            </p>
            {status.subscription && (
              <p className="settings-hint">
                {t(
                  "intg.teammeeting.subscriptionActive",
                  "Subscription active until {a}; last notification {b}.",
                  {
                    a: formatTime(status.subscription.expiresAt),
                    b: formatTime(status.subscription.lastNotificationAt),
                  },
                )}
              </p>
            )}
            {status.subscriptionError && (
              <div className="settings-status error">{status.subscriptionError}</div>
            )}
          </div>
          <div className="settings-field">
            <label>{t("intg.teammeeting.lblNotificationPort", "Notification port")}</label>
            <input
              type="number"
              className="settings-input"
              value={notificationPort}
              onChange={(e) => setNotificationPort(e.target.value)}
            />
          </div>
          <button
            className="settings-button"
            disabled={busy !== null}
            onClick={() =>
              run(
                "save",
                () =>
                  window.electronAPI.updateTeamsMeetingSettings({
                    pollIntervalMinutes: Number.parseInt(pollInterval, 10) || 15,
                    lookbackHours: Number.parseInt(lookback, 10) || 48,
                    notificationPublicUrl: notificationUrl.trim(),
                    notificationPort: Number.parseInt(notificationPort, 10) || 3984,
                  }),
                t("intg.teammeeting.saved", "Saved."),
              )
            }
          >
            {t("intg.teammeeting.saveOptions", "Save options")}
          </button>
        </div>
      )}

      {artifacts.length > 0 && (
        <div className="settings-section">
          <h3>{t("intg.teammeeting.savedTranscripts", "Saved transcripts")}</h3>
          <div className="settings-list">
            {artifacts.map((artifact) => (
              <div key={artifact.id} className="settings-list-item">
                <div>
                  <strong>{artifact.title}</strong>
                  <div className="settings-hint">
                    {formatTime(artifact.startTime)} ·{" "}
                    {t("intg.teammeeting.turns", "{count} turn(s)", { count: artifact.cueCount })}
                    {artifact.organizer ? ` · ${artifact.organizer}` : ""}
                  </div>
                </div>
                <div className="settings-actions">
                  <button
                    className="settings-button"
                    onClick={() => void window.electronAPI.revealMeetingArtifact(artifact.id)}
                  >
                    {t("intg.teammeeting.showFile", "Show file")}
                  </button>
                  {artifact.recordings.map((recording, index) => (
                    <button
                      key={recording.id}
                      className="settings-button"
                      disabled={busy !== null}
                      onClick={() =>
                        run(
                          `recording-${recording.id}`,
                          () =>
                            window.electronAPI.downloadMeetingRecording(artifact.id, recording.id),
                          t("intg.teammeeting.recordingDownloaded", "Recording downloaded."),
                        )
                      }
                    >
                      {recording.localPath
                        ? t("intg.teammeeting.recordingSaved", "Recording {n} saved", {
                            n: index + 1,
                          })
                        : busy === `recording-${recording.id}`
                          ? t("intg.teammeeting.downloading", "Downloading...")
                          : t("intg.teammeeting.downloadRecording", "Download recording {n}", {
                              n: index + 1,
                            })}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
