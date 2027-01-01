import type { PersonalityConfigV2, RelationshipData } from "../../../shared/types";
import { pluralize } from "../../utils/plural";
import { useI18n } from "../../i18n";

interface PersonalityIdentityTabProps {
  config: PersonalityConfigV2;
  relationshipStats: {
    tasksCompleted: number;
    projectsCount: number;
    daysTogether: number;
    nextMilestone: number | null;
  } | null;
  onUpdate: (updates: Partial<PersonalityConfigV2>) => void;
  onSave: () => Promise<void>;
  saving: boolean;
}

export function PersonalityIdentityTab({
  config,
  relationshipStats,
  onUpdate,
  onSave,
  saving,
}: PersonalityIdentityTabProps) {
  const { t } = useI18n();
  const relationship = config.relationship ?? ({} as RelationshipData);

  return (
    <div className="personality-identity-tab settings-section">
      <h3>{t("personality.identity.title", "Identity")}</h3>
      <p className="settings-description">
        {t("personality.identity.desc", "Agent name, your name, and relationship stats.")}
      </p>

      <div className="form-group">
        <label htmlFor="agent-name">{t("personality.identity.agentName", "Assistant Name")}</label>
        <div className="agent-name-input-row">
          <input
            id="agent-name"
            type="text"
            className="settings-input"
            placeholder="ThWork OS"
            // Empty shows the placeholder: a "CoWork" fallback here refilled the field as the
            // last letter was deleted, so the next keystroke made "CoWorkN".
            value={config.agentName ?? ""}
            onChange={(e) => onUpdate({ agentName: e.target.value })}
            maxLength={50}
          />
          <button
            className="button-primary"
            onClick={onSave}
            disabled={saving || !config.agentName?.trim()}
          >
            {saving
              ? t("personality.identity.saving", "Saving...")
              : t("personality.identity.save", "Save")}
          </button>
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="user-name">{t("personality.identity.userName", "Your Name")}</label>
        <p className="style-hint">
          {t(
            "personality.identity.userNameHint",
            "The assistant will use this to personalize interactions",
          )}
        </p>
        <div className="agent-name-input-row">
          <input
            id="user-name"
            type="text"
            className="settings-input"
            placeholder={t("personality.identity.userNamePlaceholder", "What should I call you?")}
            value={relationship.userName ?? ""}
            onChange={(e) =>
              onUpdate({
                relationship: {
                  ...relationship,
                  userName: e.target.value || undefined,
                },
              })
            }
            maxLength={50}
          />
          <button className="button-primary" onClick={onSave} disabled={saving}>
            {saving
              ? t("personality.identity.saving", "Saving...")
              : t("personality.identity.save", "Save")}
          </button>
        </div>
      </div>

      {relationshipStats && (
        <div className="relationship-stats">
          <h4>{t("personality.identity.journey", "Our Journey Together")}</h4>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-value">{relationshipStats.tasksCompleted}</div>
              <div className="stat-label">
                {pluralize(
                  relationshipStats.tasksCompleted,
                  t("personality.identity.taskOne", "Task Completed"),
                  t("personality.identity.taskMany", "Tasks Completed"),
                )}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{relationshipStats.projectsCount}</div>
              <div className="stat-label">
                {pluralize(
                  relationshipStats.projectsCount,
                  t("personality.identity.projectOne", "Project"),
                  t("personality.identity.projectMany", "Projects"),
                )}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{relationshipStats.daysTogether}</div>
              <div className="stat-label">
                {pluralize(
                  relationshipStats.daysTogether,
                  t("personality.identity.dayOne", "Day Together"),
                  t("personality.identity.dayMany", "Days Together"),
                )}
              </div>
            </div>
          </div>
          {relationshipStats.nextMilestone && (
            <div className="milestone-progress">
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{
                    width: `${Math.min(
                      (relationshipStats.tasksCompleted / relationshipStats.nextMilestone) * 100,
                      100,
                    )}%`,
                  }}
                />
              </div>
              <span className="progress-text">
                {relationshipStats.tasksCompleted} / {relationshipStats.nextMilestone}{" "}
                {t("personality.identity.nextMilestone", "to next milestone")}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
