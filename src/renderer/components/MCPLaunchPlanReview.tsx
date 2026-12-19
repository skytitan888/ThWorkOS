import { ModalDialog } from "./ModalDialog";
import { useI18n } from "../i18n";
export interface MCPLaunchPlan {
  entryId: string;
  name: string;
  publisher?: string;
  transport: "stdio" | "sse" | "websocket" | "streamable-http";
  command?: string;
  args: string[];
  envKeys: string[];
  url?: string;
}

export interface MCPLaunchPlanPreview {
  approvalToken: string;
  expiresAt: number;
  plan: MCPLaunchPlan;
}

export function MCPLaunchPlanReview({
  plan,
  expiresAt,
  action,
  busy = false,
  disabled = false,
  onApprove,
  onCancel,
}: {
  plan: MCPLaunchPlan;
  expiresAt: number;
  action: "install" | "update";
  busy?: boolean;
  disabled?: boolean;
  onApprove: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const verb =
    action === "install"
      ? t("zl8.mcpplan.verbInstall", "installation")
      : t("zl8.mcpplan.verbUpdate", "update");
  const approval =
    action === "install"
      ? t("zl8.mcpplan.approveInstall", "Approve and install")
      : t("zl8.mcpplan.approveUpdate", "Approve and update");

  return (
    <div className="mcp-modal-overlay" onClick={onCancel}>
      <ModalDialog
        onClose={onCancel}
        className="mcp-modal registry-details-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mcp-launch-review-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mcp-modal-header">
          <h3 id="mcp-launch-review-title">
            {t("zl8.mcpplan.title", "Review MCP server {verb}", { verb })}
          </h3>
          <button
            className="mcp-modal-close"
            aria-label={t("zl8.mcpplan.cancelAria", "Cancel launch plan review")}
            onClick={onCancel}
          >
            ×
          </button>
        </div>
        <div className="mcp-modal-content">
          <p>
            {action === "install"
              ? t("zl8.mcpplan.installing", "Installing")
              : t("zl8.mcpplan.updating", "Updating")}{" "}
            <strong>{plan.name}</strong>{" "}
            {t(
              "zl8.mcpplan.saveNote",
              "will save this launch configuration on the connected host. Review the exact command and arguments before continuing.",
            )}
          </p>
          <div className="registry-details-section">
            <div className="registry-detail-row">
              <span className="registry-detail-label">
                {t("zl8.mcpplan.publisher", "Publisher")}
              </span>
              <span className="registry-detail-value">
                {plan.publisher || t("zl8.mcpplan.unknown", "Unknown")}
              </span>
            </div>
            <div className="registry-detail-row">
              <span className="registry-detail-label">
                {t("zl8.mcpplan.transport", "Transport")}
              </span>
              <span className="registry-detail-value">{plan.transport}</span>
            </div>
            {plan.command && (
              <div className="registry-details-command">
                <span className="registry-detail-label">{t("zl8.mcpplan.command", "Command")}</span>
                <code>{plan.command}</code>
              </div>
            )}
            <div className="registry-details-command">
              <span className="registry-detail-label">
                {t("zl8.mcpplan.arguments", "Arguments")}
              </span>
              {plan.args.length > 0 ? (
                <ol>
                  {plan.args.map((arg, index) => (
                    <li key={`${index}-${arg}`}>
                      <code>{arg}</code>
                    </li>
                  ))}
                </ol>
              ) : (
                <code>{t("zl8.mcpplan.none", "(none)")}</code>
              )}
            </div>
            {plan.envKeys.length > 0 && (
              <div className="registry-details-env">
                <span className="registry-detail-label">
                  {t("zl8.mcpplan.envKeys", "Environment keys")}
                </span>
                <ul>
                  {plan.envKeys.map((key) => (
                    <li key={key}>
                      <code>{key}</code>{" "}
                      {t("zl8.mcpplan.valuesOnHost", "(values stay on the host)")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {plan.url && (
              <div className="registry-detail-row">
                <span className="registry-detail-label">
                  {t("zl8.mcpplan.serverUrl", "Server URL")}
                </span>
                <code>{plan.url}</code>
              </div>
            )}
          </div>
          <p className="settings-hint">
            {t(
              "zl8.mcpplan.expiryNote",
              "This approval expires at {time} and applies only to the launch plan shown above. A changed registry plan requires a new review.",
              { time: new Date(expiresAt).toLocaleTimeString() },
            )}
          </p>
          <div className="registry-details-actions">
            <button className="button-secondary" onClick={onCancel} disabled={busy}>
              {t("zl8.mcpplan.cancel", "Cancel")}
            </button>
            <button className="button-primary" onClick={onApprove} disabled={disabled || busy}>
              {busy
                ? action === "install"
                  ? t("zl8.mcpplan.installingBusy", "Installing...")
                  : t("zl8.mcpplan.updatingBusy", "Updating...")
                : approval}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
