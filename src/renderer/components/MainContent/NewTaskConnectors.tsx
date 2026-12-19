import { Cable } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useI18n } from "../../i18n";
import { MAX_CONNECTORS_OFF, type MCPConnectorChoice } from "../../../shared/connectors-off";
import "./new-task-connectors.css";

interface NewTaskConnectorsProps {
  connectorsOff: readonly string[];
  disabled: boolean;
  onToggle: (id: string, off: boolean) => void;
  onReset: () => void;
  onRestoreDraft?: () => Promise<unknown>;
  onOpenSettings?: () => void;
}

export function NewTaskConnectors({
  connectorsOff,
  disabled,
  onToggle,
  onReset,
  onRestoreDraft,
  onOpenSettings,
}: NewTaskConnectorsProps) {
  const { t } = useI18n();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<MCPConnectorChoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!open) return;
    let version = 0;
    const restoredDraft = onRestoreDraft?.();
    const refresh = async () => {
      const request = ++version;
      try {
        const [next] = await Promise.all([
          window.electronAPI.getMCPConnectorChoices(),
          restoredDraft,
        ]);
        if (request === version) {
          setChoices(next);
          setFailed(false);
        }
      } catch {
        if (request === version) setFailed(true);
      }
    };
    setChoices(null);
    setFailed(false);
    void refresh();
    const unsubscribe = window.electronAPI.onMCPStatusChange?.(() => void refresh());
    return () => {
      version++;
      unsubscribe?.();
    };
  }, [open, retry, onRestoreDraft]);

  const count = connectorsOff.length;
  const label = count
    ? t("zl8.newtaskconnectors.labelOff", "Task connectors ({count} off)", { count })
    : t("zl8.newtaskconnectors.label", "Task connectors");
  const connectorStatus = (choice: MCPConnectorChoice): string =>
    choice.blockedByPolicy
      ? t("zl8.newtaskconnectors.blocked", "Blocked by policy")
      : !choice.enabled
        ? t("zl8.newtaskconnectors.disabled", "Disabled in settings")
        : choice.status === "connected"
          ? t("zl8.newtaskconnectors.stConnected", "Connected")
          : choice.status === "connecting"
            ? t("zl8.newtaskconnectors.stConnecting", "Connecting")
            : choice.status === "disconnected"
              ? t("zl8.newtaskconnectors.stDisconnected", "Disconnected")
              : choice.status === "reconnecting"
                ? t("zl8.newtaskconnectors.stReconnecting", "Reconnecting")
                : t("zl8.newtaskconnectors.stError", "Connection error");
  return (
    <>
      <button
        type="button"
        className="attachment-btn new-task-connectors-trigger"
        popoverTarget={panelId}
        aria-label={label}
        title={label}
        aria-expanded={open}
        disabled={disabled}
      >
        <Cable size={17} aria-hidden="true" />
        {count > 0 && <span className="new-task-connectors-count">{count}</span>}
      </button>
      <section
        id={panelId}
        popover="auto"
        className="new-task-connectors-panel"
        aria-labelledby={`${panelId}-title`}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        <h3 id={`${panelId}-title`}>{t("zl8.newtaskconnectors.panelTitle", "Task connectors")}</h3>
        <p>{t("zl8.newtaskconnectors.choose", "Choose which MCP connectors this task can use.")}</p>
        {failed ? (
          <div role="status">
            {t("zl8.newtaskconnectors.failed", "Couldn’t load connectors.")}{" "}
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              {t("zl8.newtaskconnectors.retry", "Retry")}
            </button>
          </div>
        ) : !choices ? (
          <p role="status">{t("zl8.newtaskconnectors.loading", "Loading connectors…")}</p>
        ) : !choices.length ? (
          <p>{t("zl8.newtaskconnectors.none", "No MCP connectors configured.")}</p>
        ) : (
          <div className="new-task-connectors-rows">
            {choices.map((choice, index) => {
              const unavailable = !choice.enabled || choice.blockedByPolicy;
              const off = connectorsOff.includes(choice.id);
              const status = connectorStatus(choice);
              return (
                <label key={choice.id} className="new-task-connectors-row">
                  <span>
                    <strong>{choice.name}</strong>
                    <small id={`${panelId}-status-${index}`}>{status}</small>
                  </span>
                  <input
                    type="checkbox"
                    aria-label={t("zl8.newtaskconnectors.allowAria", "Allow {name} for this task", {
                      name: choice.name,
                    })}
                    aria-describedby={`${panelId}-status-${index}`}
                    checked={!unavailable && !off}
                    disabled={disabled || unavailable || (!off && count >= MAX_CONNECTORS_OFF)}
                    onChange={(event) => onToggle(choice.id, !event.target.checked)}
                  />
                </label>
              );
            })}
          </div>
        )}
        {count >= MAX_CONNECTORS_OFF && (
          <p role="status">
            {t(
              "zl8.newtaskconnectors.maxOff",
              "Up to {count} connectors can be turned off per task.",
              {
                count: MAX_CONNECTORS_OFF,
              },
            )}
          </p>
        )}
        {count > 0 && choices && !failed && (
          <div>
            <button type="button" disabled={disabled} onClick={onReset}>
              {t("zl8.newtaskconnectors.reset", "Reset task choices")}
            </button>
          </div>
        )}
        {onOpenSettings && (
          <button
            type="button"
            className="new-task-connectors-settings"
            popoverTarget={panelId}
            popoverTargetAction="hide"
            onClick={onOpenSettings}
          >
            {t("zl8.newtaskconnectors.manage", "Manage MCP servers")}
          </button>
        )}
      </section>
    </>
  );
}
