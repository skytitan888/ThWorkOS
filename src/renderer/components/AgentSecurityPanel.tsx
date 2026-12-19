import { useCallback, useEffect, useState } from "react";
import type {
  AgentSecurityDiagnostic,
  AgentSecurityFinding,
  AgentSecurityFindingStatus,
  AgentSecurityInventoryItem,
  AgentSecurityRuntimeStatus,
} from "../../shared/agent-security";
import { ipcErrorMessage } from "../utils/ipc-error-message";
import "./agent-security.css";
import { tr, useI18n } from "../i18n";

function formatTime(value?: number | string): string {
  if (!value) return tr("zl16.agentsecurity.never", "Never");
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? tr("zl16.agentsecurity.unknown", "Unknown")
    : date.toLocaleString();
}

export function AgentSecurityPanel() {
  const { t } = useI18n();
  const [status, setStatus] = useState<AgentSecurityRuntimeStatus | null>(null);
  const [findings, setFindings] = useState<AgentSecurityFinding[]>([]);
  const [inventory, setInventory] = useState<AgentSecurityInventoryItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<AgentSecurityDiagnostic[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refreshRuntime = false) => {
    setError(null);
    try {
      const [runtime, recentFindings, agents, recentDiagnostics] = await Promise.all([
        window.electronAPI.agentSecurityGetStatus(refreshRuntime),
        window.electronAPI.agentSecurityListFindings({ limit: 50 }),
        refreshRuntime
          ? window.electronAPI.agentSecurityRefreshInventory().catch(() => [])
          : window.electronAPI.agentSecurityListInventory(),
        window.electronAPI.agentSecurityListDiagnostics(20),
      ]);
      setStatus(runtime);
      setFindings(recentFindings);
      setInventory(agents);
      setDiagnostics(recentDiagnostics);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? ipcErrorMessage(loadError)
          : t("zl16.agentsecurity.loadFailed", "Failed to load agent security status"),
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (key: string, action: () => Promise<string>) => {
    setBusy(key);
    setError(null);
    setMessage(null);
    try {
      setMessage(await action());
      await load(true);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? ipcErrorMessage(actionError)
          : t("zl16.agentsecurity.actionFailed", "Security action failed"),
      );
    } finally {
      setBusy(null);
    }
  };

  const updateFinding = async (findingId: string, nextStatus: AgentSecurityFindingStatus) => {
    setBusy(`finding:${findingId}`);
    setError(null);
    try {
      const updated = await window.electronAPI.agentSecurityUpdateFinding(findingId, nextStatus);
      if (updated) {
        setFindings((current) =>
          current.map((finding) => (finding.findingId === findingId ? updated : finding)),
        );
      }
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? ipcErrorMessage(updateError)
          : t("zl16.agentsecurity.updateFailed", "Failed to update finding"),
      );
    } finally {
      setBusy(null);
    }
  };

  const manageHook = async (agent: AgentSecurityInventoryItem, install: boolean) => {
    const verb = install
      ? t("zl16.agentsecurity.verbInstall", "install")
      : t("zl16.agentsecurity.verbUninstall", "uninstall");
    await runAction(`hook:${agent.agentId}`, async () => {
      const result = install
        ? await window.electronAPI.agentSecurityInstallHook(agent.agentId)
        : await window.electronAPI.agentSecurityUninstallHook(agent.agentId);
      return (
        result.output ||
        t("zl16.agentsecurity.hookCompleted", "Hook {verb} completed for {agent}.", {
          verb,
          agent: agent.agentId,
        })
      );
    });
  };

  return (
    <div className="settings-panel agent-security-panel">
      <div className="agent-security-heading">
        <div>
          <h2>{t("settingsx.agentsecurity.title", "Agent Security")}</h2>
          <p className="settings-description">
            {t(
              "settingsx.agentsecurity.desc",
              "Inspect CoWork actions with Numbat, review findings, and explicitly manage supported external-agent hooks.",
            )}
          </p>
        </div>
        <span
          className={`agent-security-health agent-security-health--${status?.health || "unknown"}`}
        >
          {status?.health || t("zl16.agentsecurity.loading", "loading")}
        </span>
      </div>

      {error && <div className="ap-message ap-error">{error}</div>}
      {message && <div className="ap-message ap-success">{message}</div>}

      <div className="agent-security-summary">
        <div>
          <span>{t("zl16.agentsecurity.policy", "Policy")}</span>
          <strong>
            {status?.enabled ? status.mode : t("zl16.agentsecurity.disabled", "Disabled")}
          </strong>
        </div>
        <div>
          <span>{t("zl16.agentsecurity.runtime", "Runtime")}</span>
          <strong>
            {status?.binaryVersion || t("zl16.agentsecurity.unavailable", "Unavailable")}
          </strong>
        </div>
        <div>
          <span>{t("zl16.agentsecurity.openFindings", "Open findings")}</span>
          <strong>{findings.filter((finding) => finding.status === "open").length}</strong>
        </div>
        <div>
          <span>{t("zl16.agentsecurity.lastCheck", "Last check")}</span>
          <strong>{formatTime(status?.lastCheckedAt)}</strong>
        </div>
      </div>

      {status?.lastError && <p className="agent-security-runtime-error">{status.lastError}</p>}

      <div className="agent-security-actions">
        <button
          type="button"
          className="button-secondary"
          disabled={busy !== null}
          onClick={() => void load(true)}
        >
          {t("settingsx.agentsecurity.refresh", "Refresh")}
        </button>
        <button
          type="button"
          className="button-secondary"
          disabled={busy !== null}
          onClick={() =>
            void runAction("rules", async () => {
              const result = await window.electronAPI.agentSecurityCheckRules();
              return (
                result.output ||
                t("zl16.agentsecurity.ruleValidationPassed", "Rule validation passed.")
              );
            })
          }
        >
          {busy === "rules"
            ? t("settingsx.agentsecurity.checking", "Checking...")
            : t("settingsx.agentsecurity.checkRules", "Check Rules")}
        </button>
        <button
          type="button"
          className="button-primary"
          disabled={busy !== null}
          onClick={() =>
            void runAction("scan", async () => {
              const result = await window.electronAPI.agentSecurityScan();
              return result.findings === 1
                ? t("zl16.agentsecurity.scanCompletedOne", "Scan completed with {count} finding.", {
                    count: result.findings,
                  })
                : t(
                    "zl16.agentsecurity.scanCompletedMany",
                    "Scan completed with {count} findings.",
                    { count: result.findings },
                  );
            })
          }
        >
          {busy === "scan"
            ? t("settingsx.agentsecurity.scanning", "Scanning...")
            : t("settingsx.agentsecurity.runScan", "Run Scan")}
        </button>
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.agentsecurity.recent", "Recent Findings")}</h3>
        {findings.length === 0 ? (
          <p className="settings-description">
            {t("settingsx.agentsecurity.noFindings", "No findings have been recorded.")}
          </p>
        ) : (
          <div className="agent-security-table-wrap">
            <table className="agent-security-table">
              <thead>
                <tr>
                  <th>{t("zl16.agentsecurity.severity", "Severity")}</th>
                  <th>{t("zl16.agentsecurity.rule", "Rule")}</th>
                  <th>{t("zl16.agentsecurity.finding", "Finding")}</th>
                  <th>{t("zl16.agentsecurity.detected", "Detected")}</th>
                  <th>{t("zl16.agentsecurity.status", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((finding) => (
                  <tr key={finding.findingId}>
                    <td>
                      <span
                        className={`agent-security-severity agent-security-severity--${finding.severity}`}
                      >
                        {finding.severity}
                      </span>
                    </td>
                    <td>{finding.ruleId}</td>
                    <td>{finding.title}</td>
                    <td>{formatTime(finding.detectedAt)}</td>
                    <td>
                      <select
                        className="ap-input"
                        value={finding.status}
                        disabled={busy === `finding:${finding.findingId}`}
                        onChange={(event) =>
                          void updateFinding(
                            finding.findingId,
                            event.target.value as AgentSecurityFindingStatus,
                          )
                        }
                      >
                        <option value="open">{t("zl16.agentsecurity.open", "Open")}</option>
                        <option value="acknowledged">
                          {t("zl16.agentsecurity.acknowledged", "Acknowledged")}
                        </option>
                        <option value="resolved">
                          {t("zl16.agentsecurity.resolved", "Resolved")}
                        </option>
                        <option value="false_positive">
                          {t("zl16.agentsecurity.falsePositive", "False positive")}
                        </option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.agentsecurity.inventory", "External Agent Inventory")}</h3>
        {inventory.length === 0 ? (
          <p className="settings-description">
            {t(
              "settingsx.agentsecurity.noAgents",
              "No supported external agents were detected. Refresh requires an available Numbat runtime.",
            )}
          </p>
        ) : (
          <div className="agent-security-inventory">
            {inventory.map((agent) => (
              <div className="agent-security-inventory-row" key={agent.agentId}>
                <div>
                  <strong>{agent.agentId}</strong>
                  <span>
                    {agent.present
                      ? t("zl16.agentsecurity.detectedState", "Detected")
                      : t("zl16.agentsecurity.notDetected", "Not detected")}{" "}
                    ·{" "}
                    {agent.wired
                      ? t("zl16.agentsecurity.hookInstalled", "Hook installed")
                      : t("zl16.agentsecurity.hookNotInstalled", "Hook not installed")}
                    {agent.liveMode ? ` · ${agent.liveMode}` : ""}
                  </span>
                </div>
                {agent.present &&
                  agent.agentId !== "cowork" &&
                  agent.liveMode !== "none" &&
                  agent.liveMode !== "n/a" && (
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy !== null}
                      onClick={() => void manageHook(agent, !agent.wired)}
                    >
                      {busy === `hook:${agent.agentId}`
                        ? t("settingsx.agentsecurity.working", "Working...")
                        : agent.wired
                          ? t("settingsx.agentsecurity.uninstallHook", "Uninstall Hook")
                          : t("settingsx.agentsecurity.installHook", "Install Hook")}
                    </button>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>

      {diagnostics.length > 0 && (
        <details className="settings-section agent-security-diagnostics">
          <summary>
            {t("zl16.agentsecurity.recentDiagnostics", "Recent diagnostics ({count})", {
              count: diagnostics.length,
            })}
          </summary>
          {diagnostics.map((diagnostic) => (
            <p key={diagnostic.id}>
              <strong>{diagnostic.code}</strong> · {formatTime(diagnostic.createdAt)}
              <br />
              {diagnostic.message}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

export default AgentSecurityPanel;
