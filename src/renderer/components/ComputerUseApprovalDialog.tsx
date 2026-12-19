import { useState } from "react";
import { tr, useI18n } from "../i18n";
import type { ApprovalRequest } from "../../shared/types";

function shortAccessLevel(level: unknown): string {
  if (level === "full_control") return tr("zl8.cuapproval.full", "Full control");
  if (level === "click_only") return tr("zl8.cuapproval.clickOnly", "Click only");
  if (level === "view_only") return tr("zl8.cuapproval.viewOnly", "View only");
  return "";
}

function formatAccessLevel(level: unknown): string {
  if (level === "full_control")
    return tr("zl8.cuapproval.fullDetail", "Full control (click, type, keys)");
  if (level === "click_only") return tr("zl8.cuapproval.clickOnlyDetail", "Click only (no typing)");
  if (level === "view_only")
    return tr("zl8.cuapproval.viewOnlyDetail", "View only (screenshot & hover)");
  return String(level ?? "unknown");
}

export function isComputerUseAppGrantApproval(approval: ApprovalRequest): boolean {
  return (
    approval.type === "computer_use" &&
    approval.details &&
    typeof approval.details === "object" &&
    (approval.details as { kind?: string }).kind === "computer_use_app_grant"
  );
}

interface ComputerUseApprovalDialogProps {
  approval: ApprovalRequest;
  onAllowSession: () => void;
  onDeny: () => void;
}

export function ComputerUseApprovalDialog({
  approval,
  onAllowSession,
  onDeny,
}: ComputerUseApprovalDialogProps) {
  const { t } = useI18n();
  const [detailsOpen, setDetailsOpen] = useState(false);
  if (!isComputerUseAppGrantApproval(approval)) {
    return null;
  }
  const details = approval.details && typeof approval.details === "object" ? approval.details : {};
  const d = details as {
    appName?: string;
    bundleId?: string;
    requestedLevel?: string;
    reason?: string;
    riskClass?: string;
    sentinelWarning?: string;
  };

  const title = d.appName
    ? t("zl8.cuapproval.title", "Let CoWork use {app}?", { app: d.appName })
    : t("zl8.cuapproval.titleDefault", "Let CoWork use this app?");
  const summary = [
    shortAccessLevel(d.requestedLevel),
    t("zl8.cuapproval.sessionOnly", "this session only"),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="session-approval-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="session-approval-card session-approval-card--minimal session-approval-card--computer-use">
        <h3 className="session-approval-title">{title}</h3>
        <div className="session-approval-meta">
          <span className="session-approval-summary">{summary}</span>
          <button
            type="button"
            className="session-approval-link"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            {detailsOpen
              ? t("zl8.cuapproval.hideDetails", "Hide details")
              : t("zl8.cuapproval.details", "Details")}
          </button>
        </div>

        {d.sentinelWarning ? (
          <p className="session-approval-sentinel-warning">{d.sentinelWarning}</p>
        ) : null}

        <div className="session-approval-details-panel" hidden={!detailsOpen}>
          <p className="session-approval-prompt">{approval.description}</p>
          <dl className="session-approval-details">
            {d.bundleId ? (
              <>
                <dt>{t("zl8.cuapproval.bundleId", "Bundle ID")}</dt>
                <dd>
                  <code className="session-approval-code">{d.bundleId}</code>
                </dd>
              </>
            ) : null}
            {d.requestedLevel ? (
              <>
                <dt>{t("zl8.cuapproval.requestedAccess", "Requested access")}</dt>
                <dd>{formatAccessLevel(d.requestedLevel)}</dd>
              </>
            ) : null}
            {d.riskClass ? (
              <>
                <dt>{t("zl8.cuapproval.category", "Category")}</dt>
                <dd>{d.riskClass.replace(/_/g, " ")}</dd>
              </>
            ) : null}
            {d.reason ? (
              <>
                <dt>{t("zl8.cuapproval.why", "Why")}</dt>
                <dd>{d.reason}</dd>
              </>
            ) : null}
          </dl>
          <p className="session-approval-footer-hint">
            {t("zl8.cuapproval.escHint", "Press Esc during control to stop.")}
          </p>
        </div>

        <div className="session-approval-actions">
          <button type="button" className="session-approval-btn-deny" onClick={onDeny}>
            {t("zl8.cuapproval.deny", "Deny")}
          </button>
          <button type="button" className="session-approval-btn-allow" onClick={onAllowSession}>
            {t("zl8.cuapproval.allowSession", "Allow for this session")}
          </button>
        </div>
      </div>
    </div>
  );
}
