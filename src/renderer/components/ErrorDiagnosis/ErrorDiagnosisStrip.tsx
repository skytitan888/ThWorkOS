import { useState } from "react";
import {
  diagnoseError,
  RETRY_AFTER_ERROR_MESSAGE,
  type ErrorFacts,
  type ErrorNextStep,
} from "../../../shared/error-diagnosis";
import { requestTaskDiagnostics } from "../../utils/task-diagnostics";
import { tr, useI18n } from "../../i18n";
import "./error-diagnosis.css";

function stepLabel(step: ErrorNextStep): string {
  switch (step) {
    case "open_providers":
      return tr("zl8.errordiag.openProviders", "Open AI settings");
    case "switch_model":
      return tr("zl8.errordiag.switchModel", "Switch model");
    case "retry":
      return tr("zl8.errordiag.retry", "Try again");
    case "status_page":
      return tr("zl8.errordiag.statusPage", "Provider status");
    case "open_permissions":
      return tr("zl8.errordiag.openPermissions", "Open permissions");
    case "diagnostics":
      return tr("zl8.errordiag.diagnostics", "Diagnostics");
  }
}

function openSettings(tab: "llm" | "system") {
  window.dispatchEvent(new CustomEvent("open-settings", { detail: { tab } }));
}

/**
 * Under an error: what happened in plain words, and the next steps that fit it. "Try again"
 * sends a fixed message; nothing from the error text is sent anywhere.
 */
export function ErrorDiagnosisStrip({
  facts,
  taskId,
  canRetry,
}: {
  facts: ErrorFacts;
  taskId?: string;
  /** Only the newest error, on a session that isn't working, offers Try again. */
  canRetry?: boolean;
}) {
  const { t } = useI18n();
  const diagnosis = diagnoseError(facts);
  const [retry, setRetry] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const canSend =
    Boolean(taskId) && canRetry !== false && typeof window.electronAPI?.sendMessage === "function";

  const run = (step: ErrorNextStep) => {
    switch (step) {
      case "open_providers":
      case "switch_model":
        openSettings("llm");
        return;
      case "open_permissions":
        openSettings("system");
        return;
      case "status_page":
        if (diagnosis.statusUrl) void window.electronAPI?.openExternal?.(diagnosis.statusUrl);
        return;
      case "diagnostics":
        requestTaskDiagnostics();
        return;
      case "retry":
        if (!taskId) return;
        setRetry("sending");
        void Promise.resolve(window.electronAPI.sendMessage(taskId, RETRY_AFTER_ERROR_MESSAGE))
          .then(() => setRetry("sent"))
          .catch(() => setRetry("failed"));
    }
  };

  const steps = diagnosis.steps.filter((step) => step !== "retry" || canSend);
  return (
    <div
      className="error-diagnosis"
      role="group"
      aria-label={t("zl8.errordiag.aria", "What happened")}
    >
      <div className="error-diagnosis-title">{diagnosis.title}</div>
      <div className="error-diagnosis-detail">{diagnosis.detail}</div>
      <div className="error-diagnosis-steps">
        {steps.map((step) => (
          <button
            key={step}
            type="button"
            className={`error-diagnosis-step${step === steps[0] ? " primary" : ""}`}
            disabled={step === "retry" && (retry === "sending" || retry === "sent")}
            onClick={() => run(step)}
          >
            {step === "retry" && retry === "sent"
              ? t("zl8.errordiag.askedRetry", "Asked to try again")
              : step === "retry" && retry === "failed"
                ? t("zl8.errordiag.retryFailed", "Couldn't send. Try again")
                : stepLabel(step)}
          </button>
        ))}
      </div>
    </div>
  );
}
