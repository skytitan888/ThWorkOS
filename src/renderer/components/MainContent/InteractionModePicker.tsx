import { ListTodo, MessageCircle, Sparkles } from "lucide-react";
import { tr, useI18n } from "../../i18n";
import type { InteractionModeSelection } from "../../../shared/interaction-mode";

export function interactionModeLabel(selection: InteractionModeSelection): string {
  if (selection.mode === "chat") return tr("zl7.intermod.ask", "Ask");
  return selection.executionOverride === "plan"
    ? tr("zl7.intermod.plan", "Plan")
    : tr("zl7.intermod.do", "Do");
}

export function InteractionModePicker({
  selection,
  onChange,
  open,
  onToggle,
}: {
  selection: InteractionModeSelection;
  onChange: (selection: InteractionModeSelection) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const isDo = selection.mode === "smart" && !selection.executionOverride;
  const isPlan = selection.mode === "smart" && selection.executionOverride === "plan";
  const { t } = useI18n();
  const isAsk = selection.mode === "chat";
  const Icon = isAsk ? MessageCircle : isPlan ? ListTodo : Sparkles;
  return (
    <>
      <button
        type="button"
        className="input-status-mode menu-tooltip-target"
        onClick={onToggle}
        title={t("zl7.intermod.appliesTitle", "Applies to your next message")}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon size={12} aria-hidden />
        {interactionModeLabel(selection)}
      </button>
      {open && (
        <div
          className="input-status-mode-dropdown"
          role="menu"
          aria-label={t("zl7.intermod.workMode", "Work mode")}
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={isDo}
            className={`input-status-mode-option ${isDo ? "active" : ""}`}
            title={t(
              "zl7.intermod.doDesc",
              "Work on the task using the tools allowed by your access and approval settings",
            )}
            onClick={() => onChange({ mode: "smart" })}
          >
            <Sparkles size={14} aria-hidden />
            {t("zl7.intermod.do", "Do")}
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={isAsk}
            className={`input-status-mode-option ${isAsk ? "active" : ""}`}
            title={t(
              "zl7.intermod.askDesc",
              "Discuss or draft using your conversation and supplied content; no external actions",
            )}
            onClick={() => onChange({ mode: "chat" })}
          >
            <MessageCircle size={14} aria-hidden />
            {t("zl7.intermod.ask", "Ask")}
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={isPlan}
            className={`input-status-mode-option ${isPlan ? "active" : ""}`}
            title={t(
              "zl7.intermod.planDesc",
              "Plan the work without mutating tools; can ask structured questions before anything runs",
            )}
            onClick={() => onChange({ mode: "smart", executionOverride: "plan" })}
          >
            <ListTodo size={14} aria-hidden />
            {t("zl7.intermod.plan", "Plan")}
          </button>
        </div>
      )}
    </>
  );
}
