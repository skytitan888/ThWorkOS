import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import {
  canRetryVerification,
  type AttemptResolution,
  type RecoveryCommand,
  type RecoveryResult,
} from "../../shared/run-recovery";
import { classifyRunOutcome } from "../../shared/run-outcome";
import type { Task } from "../../shared/types";
import "./run-recovery-panel.css";

export function RunRecoveryPanel({
  task,
  onChanged,
}: {
  task: Task;
  onChanged?: () => void | Promise<void>;
}) {
  const { t } = useI18n();
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RecoveryResult>();
  const [error, setError] = useState("");
  const [selection, setSelection] = useState<AttemptResolution>();
  const retry = canRetryVerification(task);
  if (!retry && classifyRunOutcome(task).nextAction !== "reconcile") return null;
  if (typeof window !== "undefined" && !window.electronAPI?.recoverTaskRun) return null;
  const ref = { taskId: task.id, runId: task.runId ?? task.id, runRevision: task.runRevision ?? 0 };
  const run = async (command: RecoveryCommand) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = await window.electronAPI.recoverTaskRun(command);
      setResult(updated);
      setSelection(undefined);
      if (command.action !== "inspect") await onChanged?.();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t("zl8.runrecovery.refreshFailed", "The run could not be refreshed."),
      );
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  return (
    <section
      className="task-status-banner run-recovery"
      aria-label={t("zl8.runrecovery.aria", "Run recovery")}
      aria-busy={busy}
    >
      <div className="run-recovery-heading">
        <div className="task-status-banner-content">
          <strong>
            {retry
              ? t("zl8.runrecovery.independent", "Independent verification")
              : t("zl8.runrecovery.outstanding", "Check outstanding changes")}
          </strong>
          <span className="task-status-banner-detail" role="status">
            {result?.message ??
              (retry
                ? t(
                    "zl8.runrecovery.checkWork",
                    "Check the saved work again without running the original task.",
                  )
                : t(
                    "zl8.runrecovery.toolChange",
                    "A tool may have made a change. Check the destination before trying again.",
                  ))}
          </span>
        </div>
        <button
          type="button"
          className="task-status-banner-secondary-btn"
          disabled={busy}
          onClick={() => void run({ ...ref, action: retry ? "retry_verification" : "inspect" })}
        >
          {busy
            ? retry
              ? t("zl8.runrecovery.verifying", "Verifying…")
              : t("zl8.runrecovery.checking", "Checking…")
            : retry
              ? t("zl8.runrecovery.retryVerification", "Retry verification")
              : result
                ? t("zl8.runrecovery.refresh", "Refresh")
                : t("zl8.runrecovery.inspect", "Inspect changes")}
        </button>
      </div>
      {error && <span role="alert">{error}</span>}
      {!retry && result && !result.pending.length && result.runRevision === ref.runRevision && (
        <button
          type="button"
          className="task-status-banner-primary-btn"
          disabled={busy}
          onClick={() => void run({ ...ref, action: "finish_review" })}
        >
          {t("zl8.runrecovery.finishReview", "Finish review")}
        </button>
      )}
      {result && result.pending.length > 0 && (
        <ul aria-label={t("zl8.runrecovery.pendingAria", "Changes awaiting confirmation")}>
          {result.pending.map((change) => {
            const choose = (decision: AttemptResolution["decision"]) =>
              setSelection({
                decision,
                attemptId: change.attemptId,
                operationId: change.operationId,
              });
            const confirming = selection?.attemptId === change.attemptId;
            return (
              <li key={change.attemptId}>
                <div className="task-status-banner-content">
                  <strong>
                    {change.toolName}
                    {change.target ? " · " + change.target : ""}
                  </strong>
                  <span className="task-status-banner-detail">
                    {new Date(change.startedAt).toLocaleString()} · {change.attemptId.slice(0, 8)}
                  </span>
                </div>
                {!change.canResolve ? (
                  <span>{t("zl8.runrecovery.waiting", "Waiting for the tool to stop")}</span>
                ) : confirming ? (
                  <div className="task-status-banner-actions">
                    <span>
                      {selection.decision === "observed"
                        ? t("zl8.runrecovery.observed", "I verified the change happened.")
                        : t("zl8.runrecovery.notApplied", "I verified no change happened.")}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      className="task-status-banner-secondary-btn"
                      onClick={() => setSelection(undefined)}
                    >
                      {t("zl8.runrecovery.back", "Back")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="task-status-banner-primary-btn"
                      onClick={() => void run({ ...ref, ...selection, action: "resolve" })}
                    >
                      {t("zl8.runrecovery.saveDecision", "Save decision")}
                    </button>
                  </div>
                ) : (
                  <div className="task-status-banner-actions">
                    <button
                      type="button"
                      disabled={busy}
                      className="task-status-banner-secondary-btn"
                      onClick={() => choose("observed")}
                    >
                      {t("zl8.runrecovery.confirmed", "Change confirmed")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="task-status-banner-secondary-btn"
                      onClick={() => choose("not_applied")}
                    >
                      {t("zl8.runrecovery.noChange", "No change")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
