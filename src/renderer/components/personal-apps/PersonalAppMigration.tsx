import { tr, useI18n } from "../../i18n";
import type {
  PersonalAppFieldChange,
  PersonalAppMigrationEffect,
  PersonalAppMigrationPreview,
  PersonalAppValue,
} from "../../../shared/personal-apps";

function effectLabel(effect: PersonalAppMigrationEffect): string {
  switch (effect) {
    case "hidden":
      return tr("zl8.pamig.fxHidden", "Hidden from the current app");
    case "revealed":
      return tr("zl8.pamig.fxRevealed", "Restored to the current app");
    case "converted":
      return tr("zl8.pamig.fxConverted", "Converted to the new type");
    case "cleared":
      return tr("zl8.pamig.fxSetBlank", "Set to blank");
    case "defaulted":
      return tr("zl8.pamig.fxDefaulted", "Filled with the default");
    case "replaced":
      return tr("zl8.pamig.fxReplaced", "Replaced with the default");
    case "recalculated":
      return tr("zl8.pamig.fxRecalculated", "Recalculated");
    case "recovered":
      return tr("zl8.pamig.fxRecovered", "Original values recovered");
    case "conflict":
      return tr("zl8.pamig.fxConflict", "Edited since the migration");
    case "blocked":
      return tr("zl8.pamig.fxBlocked", "Needs a valid value");
  }
}

function showValue(value: PersonalAppValue | undefined): string {
  if (value == null) return tr("zl8.pamig.blank", "Blank");
  if (typeof value === "boolean")
    return value ? tr("zl8.pamig.yes", "Yes") : tr("zl8.pamig.no", "No");
  return String(value);
}

function fieldDescription({ before, after }: PersonalAppFieldChange): string {
  if (!after) return tr("zl8.pamig.fieldRemoved", "Field removed");
  if (!before)
    return (
      tr("zl8.pamig.fieldAdded", "Field added · {type}", { type: after.type }) +
      (after.required ? tr("zl8.pamig.requiredTag", " · Required") : "")
    );
  return [
    before.label !== after.label &&
      tr("zl8.pamig.renamedFrom", "Renamed from {label}", { label: before.label }),
    before.type !== after.type && `${before.type} → ${after.type}`,
    !!before.required !== !!after.required &&
      (after.required
        ? tr("zl8.pamig.nowRequired", "Now required")
        : tr("zl8.pamig.nowOptional", "Now optional")),
    before.default !== after.default &&
      tr("zl8.pamig.defaultChanged", "Default changes from {from} to {to}", {
        from: showValue(before.default),
        to: showValue(after.default),
      }),
    ...(before.options ?? [])
      .filter((option) => !after.options?.includes(option))
      .map((option) => tr("zl8.pamig.choiceRemoved", "Choice removed · {option}", { option })),
    ...(after.options ?? [])
      .filter((option) => !before.options?.includes(option))
      .map((option) => tr("zl8.pamig.choiceAdded", "Choice added · {option}", { option })),
    JSON.stringify(before.formula) !== JSON.stringify(after.formula) &&
      tr("zl8.pamig.formulaChanges", "Formula changes"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function PersonalAppMigration({ preview }: { preview: PersonalAppMigrationPreview }) {
  const { t } = useI18n();
  const hidden = preview.fields.some(({ after }) => !after);
  const overwrites = preview.fields.some(
    ({ counts }) => counts.converted || counts.cleared || counts.replaced,
  );
  return (
    <section
      className="pa-box pa-stack pa-migration"
      aria-label={t("zl8.pamig.aria", "Schema migration preview")}
    >
      <h3>{t("zl8.pamig.title", "Schema migration preview")}</h3>
      <p role="status">
        {t("zl8.pamig.scanned", "{count} {unit} checked.", {
          count: preview.recordsScanned.toLocaleString(),
          unit:
            preview.recordsScanned === 1
              ? t("zl8.pamig.unitRecord", "record")
              : t("zl8.pamig.unitRecords", "records"),
        })}
        {(!preview.blockers.length || preview.recordsAffected > 0) &&
          t("zl8.pamig.affected", " {count} affected.", {
            count: preview.recordsAffected.toLocaleString(),
          })}
      </p>
      {preview.blockers.length > 0 && (
        <ul className="pa-error">
          {preview.blockers.map((blocker, index) => (
            <li key={index}>{blocker}</li>
          ))}
        </ul>
      )}
      {preview.recordsBlocked > 0 && (
        <p className="pa-error">
          {t(
            "zl8.pamig.blockedSentence",
            "{count} {unit} a valid required value. Update the records or propose a default and review again.",
            {
              count: preview.recordsBlocked.toLocaleString(),
              unit:
                preview.recordsBlocked === 1
                  ? t("zl8.pamig.unitNeeds", "record needs")
                  : t("zl8.pamig.unitNeed", "records need"),
            },
          )}
        </p>
      )}
      {hidden && (
        <p>
          {t(
            "zl8.pamig.removedFields",
            "Removed fields leave the active app. Their saved values are kept for version history.",
          )}
        </p>
      )}
      {preview.recordsConflicted > 0 && (
        <p className="pa-error">
          {t(
            "zl8.pamig.conflictSentence",
            "{count} {unit} later edits to values this restore would replace. Choose Review schema only to see how the earlier schema would use today's values.",
            {
              count: preview.recordsConflicted.toLocaleString(),
              unit:
                preview.recordsConflicted === 1
                  ? t("zl8.pamig.unitHas", "record has")
                  : t("zl8.pamig.unitHave", "records have"),
            },
          )}
        </p>
      )}
      {overwrites && (
        <p>
          {t(
            "zl8.pamig.overwriteNote",
            "Conversions, replacements, and clearing overwrite existing values. CoWork keeps the prior values locally for recovery in History.",
          )}
        </p>
      )}
      {preview.fields.map((field) => {
        const { collectionId, collectionName, before, after, counts, examples } = field;
        const description = fieldDescription(field);
        return (
          <section className="pa-migration-field" key={collectionId + "/" + (after ?? before)!.id}>
            <h4>
              {collectionName} · {(after ?? before)!.label}
            </h4>
            {description && <p>{description}</p>}
            {Object.keys(counts).length > 0 && (
              <ul>
                {Object.entries(counts).map(([effect, count]) => (
                  <li key={effect}>
                    {effectLabel(effect as PersonalAppMigrationEffect)} ({count.toLocaleString()})
                  </li>
                ))}
              </ul>
            )}
            {examples.length > 0 && (
              <div className="pa-table-wrap">
                <table>
                  <caption>{t("zl8.pamig.examples", "Examples")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("zl8.pamig.record", "Record")}</th>
                      <th scope="col">{t("zl8.pamig.before", "Before")}</th>
                      <th scope="col">{t("zl8.pamig.after", "After")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examples.map(({ record, effect, before, after }) => (
                      <tr key={effect}>
                        <th scope="row">{record}</th>
                        <td>
                          {effect === "revealed"
                            ? t("zl8.pamig.fieldAbsent", "Field absent")
                            : showValue(before)}
                        </td>
                        <td>
                          {effect === "hidden"
                            ? t("zl8.pamig.fieldRemovedCell", "Field removed")
                            : effect === "blocked"
                              ? t("zl8.pamig.needsValue", "Needs a value")
                              : effect === "conflict"
                                ? t("zl8.pamig.blockedValue", "Blocked · original value {value}", {
                                    value: showValue(after),
                                  })
                                : showValue(after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </section>
  );
}
