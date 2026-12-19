import { useState } from "react";
import type { Task } from "../../shared/types";
import { useComputerView } from "../hooks/useComputerView";
import "./task-computer-panel.css";
import { useI18n } from "../i18n";
import { GhostCursor, NumberedLabels } from "./ComputerUseLiveCard";

/** One computer identity for the task, including non-bot tasks. Recovery never replays work. */
export function TaskComputerPanel({ task }: { task: Task }) {
  const { t } = useI18n();
  const binding = task.agentConfig?.executionEnvironmentBinding;
  const selection = binding?.selection || task.agentConfig?.executionEnvironment;
  const { state, busy, error, takeOver, handBack, openDesktop } = useComputerView(task.id, true);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const environment =
    state?.environment ||
    (binding
      ? {
          id: binding.id,
          backend: binding.selection.backend,
          lifetime: binding.selection.lifetime,
          state: binding.state,
          error: binding.error,
        }
      : undefined);
  const recover = async () => {
    setRecoveryBusy(true);
    setRecoveryMessage("");
    try {
      const result = (await window.electronAPI.computerEnvironmentAction(task.id, "reconcile")) as {
        outcome_unknown?: boolean;
      };
      setRecoveryMessage(
        result?.outcome_unknown
          ? t(
              "zl8.taskcomputer.noReceipt",
              "No completion receipt yet. Work was retained and has not been replayed.",
            )
          : t(
              "zl8.taskcomputer.refreshed",
              "Computer state refreshed. Resume the task when it is ready.",
            ),
      );
    } catch (cause) {
      setRecoveryMessage(
        cause instanceof Error
          ? cause.message
          : t("zl8.taskcomputer.recoveryPending", "Recovery is still pending."),
      );
    } finally {
      setRecoveryBusy(false);
    }
  };
  const held = state?.status === "held";
  return (
    <aside className="task-computer-panel" aria-label={t("zl8.taskcomputer.aria", "Task computer")}>
      <div>
        <strong>
          {(environment?.backend || selection?.backend) === "cua"
            ? t("zl8.taskcomputer.cuaSpace", "Cua Space")
            : t("zl8.taskcomputer.dedicatedLinux", "Dedicated Linux computer")}
        </strong>
        <span>
          {" "}
          ·{" "}
          {(environment?.lifetime || selection?.lifetime) === "persistent"
            ? t("zl8.taskcomputer.kept", "Kept for this bot")
            : t("zl8.taskcomputer.fresh", "Fresh for this task")}{" "}
          · {environment?.state || t("zl8.taskcomputer.notStarted", "Not started")}
        </span>
      </div>
      {environment?.id ? (
        <small>
          {t("zl8.taskcomputer.computer", "Computer {id}", { id: environment.id.slice(0, 8) })}
        </small>
      ) : null}
      {environment?.error ? <p role="status">{environment.error}</p> : null}
      {state?.frame && !held ? (
        <div className="task-computer-frame">
          <img
            src={state.frame.dataUrl}
            alt={state.frame.label || t("zl8.taskcomputer.preview", "Task computer preview")}
          />
          {state.frame.cursor ? <GhostCursor cursor={state.frame.cursor} /> : null}
          {state.frame.labels && state.frame.labels.length > 0 ? (
            <NumberedLabels labels={state.frame.labels} />
          ) : null}
        </div>
      ) : null}
      {environment?.state !== "released" ? (
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void (held ? handBack() : takeOver())}
          >
            {held
              ? t("zl8.taskcomputer.handBack", "Hand back")
              : t("zl8.taskcomputer.takeOver", "Take over")}
          </button>
          <button type="button" disabled={busy} onClick={() => void openDesktop()}>
            {t("zl8.taskcomputer.openDesktop", "Open desktop")}
          </button>
          {["unknown", "allocating", "cleanup_pending"].includes(environment?.state || "") ? (
            <button type="button" disabled={recoveryBusy} onClick={() => void recover()}>
              {recoveryBusy
                ? t("zl8.taskcomputer.checking", "Checking…")
                : t("zl8.taskcomputer.reconcile", "Reconcile computer")}
            </button>
          ) : null}
        </div>
      ) : null}
      {held ? (
        <p>
          {t(
            "zl8.taskcomputer.controlNote",
            "You have control. Agent actions are paused; previously started background jobs may still run.",
          )}
        </p>
      ) : null}
      {error || recoveryMessage ? <p role="status">{error || recoveryMessage}</p> : null}
    </aside>
  );
}
