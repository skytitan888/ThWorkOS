import type { InteractionModeSelection } from "../../../shared/interaction-mode";
import { useI18n } from "../../i18n";

interface CalmModeToggleProps {
  selection: InteractionModeSelection;
  onChange: (selection: InteractionModeSelection) => void;
  disabled?: boolean;
}

/**
 * Two-way switch between conversation-only help ("Ask") and task work ("Do").
 * "Do" keeps any execution override the user already picked through the
 * advanced mode menu.
 */
export function CalmModeToggle({
  selection,
  onChange,
  disabled,
}: CalmModeToggleProps) {
  const { t } = useI18n();
  const isAsk = selection.mode === "chat";
  return (
    <div
      className="calm-segmented calm-mode-toggle"
      role="radiogroup"
      aria-label={t("calm.mode.workMode", "Work mode")}
    >
      <button
        type="button"
        role="radio"
        aria-checked={isAsk}
        className={isAsk ? "active" : ""}
        disabled={disabled}
        onClick={() => onChange({ mode: "chat" })}
        title={t(
          "calm.mode.askTip",
          "Discuss or draft using supplied content; no external actions",
        )}
      >
        {t("calm.mode.ask", "Ask")}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={!isAsk}
        className={!isAsk ? "active" : ""}
        disabled={disabled}
        onClick={() => {
          if (isAsk) onChange({ mode: "smart" });
        }}
        title={t(
          "calm.mode.doTip",
          "Work on a task using the tools allowed by your access and approval settings",
        )}
      >
        {t("calm.mode.do", "Do")}
      </button>
    </div>
  );
}
