import "../memory/memory-knowledge.css";
import { useI18n } from "../../i18n";

interface PersonalityMemoryTabProps {
  /** Opens Settings > Memory on its "What CoWork knows" tab. */
  onOpenMemoryHub?: () => void;
}

/**
 * Facts about the user are edited in one place: Memory Hub > What CoWork knows, which
 * shows every fact with its source, scope and history. This tab points there instead of
 * keeping a second editor over the legacy profile store.
 */
export function PersonalityMemoryTab({ onOpenMemoryHub }: PersonalityMemoryTabProps) {
  const { t } = useI18n();
  return (
    <div className="personality-memory-tab settings-section memory-personality-redirect">
      <h3>{t("personality.memory.title", "View and manage memory")}</h3>
      <p className="settings-description">
        {t(
          "personality.memory.desc",
          "What ThWork remembers about you (your name, preferences, rules and commitments) now lives in ",
        )}
        <strong>
          {t("personality.memory.settingsPath", "Settings > Memory > What ThWork knows")}
        </strong>
        .{" "}
        {t(
          "personality.memory.desc2",
          "Each fact shows where it came from, and you can edit, pin or forget it there.",
        )}
      </p>
      {onOpenMemoryHub ? (
        <button type="button" className="button-primary" onClick={onOpenMemoryHub}>
          {t("personality.memory.openBtn", "Open What ThWork knows")}
        </button>
      ) : (
        <p className="settings-form-hint">
          {t("personality.memory.hint", "Open Settings > Memory to manage these facts.")}
        </p>
      )}
    </div>
  );
}
