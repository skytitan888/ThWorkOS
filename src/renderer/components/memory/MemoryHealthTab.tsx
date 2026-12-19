import { useCallback, useEffect, useRef, useState } from "react";
import type { MemoryHealthReport } from "../../../shared/memory-health-types";
import { hasHostMethod } from "../../host/browser-capabilities";
import { useI18n } from "../../i18n";
import "./memory-knowledge.css";
import "./memory-health.css";
import { formatRelative } from "./memory-knowledge-model";
import {
  HEALTH_STATUS_LABELS,
  MEMORY_HEALTH_METHODS,
  errorMessage,
  formatHealthThreshold,
  formatHealthValue,
  healthStatusTone,
  type MemoryHealthApi,
} from "./memory-health-model";

export interface MemoryHealthViewProps {
  report: MemoryHealthReport | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

/** The Health tab's markup, without data loading (rendered directly in tests). */
export function MemoryHealthView(props: MemoryHealthViewProps) {
  const { t } = useI18n();
  const { report } = props;
  const warnings = report?.checks.filter((check) => check.status === "warn").length ?? 0;
  return (
    <div className="memory-knowledge memory-health">
      <p className="settings-form-hint">
        {t("mem.health.hintA", "The same checks as")} <code>npm run qa:memory-health</code>
        {t(
          "mem.health.hintB",
          " over this profile's whole memory database (every workspace). Counts only; no memory content is read out.",
        )}
      </p>
      <div className="memory-health-toolbar">
        <button
          type="button"
          className="settings-button"
          disabled={props.loading}
          onClick={props.onRefresh}
        >
          {props.loading
            ? t("mem.health.checking", "Checking...")
            : t("mem.health.refresh", "Refresh")}
        </button>
        {report && (
          <span className="memory-knowledge-count" role="status">
            {warnings === 0
              ? t("mem.health.allPass", "All checks pass.")
              : warnings === 1
                ? t("mem.health.checkNeeds", "{count} check needs attention.", {
                    count: warnings,
                  })
                : t("mem.health.checksNeed", "{count} checks need attention.", {
                    count: warnings,
                  })}{" "}
            {t("mem.health.checkedAt", "Checked {time}.", {
              time: formatRelative(report.generatedAt),
            })}
          </span>
        )}
      </div>
      {props.error && (
        <div role="alert" className="memory-knowledge-error">
          {props.error}
        </div>
      )}
      {props.loading && !report ? (
        <div className="settings-loading">{t("mem.health.running", "Running checks...")}</div>
      ) : null}
      {report && (
        <table className="memory-health-table">
          <thead>
            <tr>
              <th>{t("mem.health.colStatus", "Status")}</th>
              <th>{t("mem.health.colCheck", "Check")}</th>
              <th className="memory-health-num">{t("mem.health.colValue", "Value")}</th>
              <th>{t("mem.health.colThreshold", "Threshold")}</th>
            </tr>
          </thead>
          <tbody>
            {report.checks.map((check) => (
              <tr key={check.id} data-check={check.id} data-status={check.status}>
                <td>
                  <span
                    className={`settings-badge settings-badge--${healthStatusTone(check.status)}`}
                  >
                    {HEALTH_STATUS_LABELS[check.status]}
                  </span>
                </td>
                <td>
                  <div className="memory-health-name">{check.label}</div>
                  {check.detail && <div className="memory-health-explain">{check.detail}</div>}
                </td>
                <td className="memory-health-num">{formatHealthValue(check)}</td>
                <td className="memory-health-threshold">{formatHealthThreshold(check)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function healthApi(): MemoryHealthApi {
  return window.electronAPI;
}

export function MemoryHealthTab({
  workspaceId,
  api = healthApi,
}: {
  workspaceId: string;
  api?: () => MemoryHealthApi;
}) {
  const [report, setReport] = useState<MemoryHealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const available = MEMORY_HEALTH_METHODS.every((method) => hasHostMethod(method));
  const { t } = useI18n();

  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    try {
      const next = await api().getMemoryHealth({ workspaceId });
      if (current !== generation.current) return;
      setReport(next);
      setError(null);
    } catch (loadError) {
      if (current !== generation.current) return;
      setError(
        errorMessage(
          loadError,
          t("mem.health.runError", "Failed to run the memory health checks."),
        ),
      );
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [api, workspaceId]);

  useEffect(() => {
    if (!available) return;
    void load();
  }, [load, available]);

  if (!available) {
    return (
      <p className="settings-form-hint">
        {t("mem.health.notConnected", "Memory health is not connected to this browser host yet.")}
      </p>
    );
  }
  return (
    <MemoryHealthView
      report={report}
      loading={loading}
      error={error}
      onRefresh={() => void load()}
    />
  );
}
