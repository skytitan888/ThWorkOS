import { useCallback, useEffect, useState } from "react";
import type { HygieneFlag, HygieneItem, HygieneReport, LifecycleKind } from "../../../shared/types";
import { tr, useI18n } from "../../i18n";

const KIND_LABEL: Record<LifecycleKind, string> = {
  skill: tr("mc.hygiene.kind.skill", "Skill"),
  playbook: tr("mc.hygiene.kind.playbook", "Playbook entry"),
  automation: tr("mc.hygiene.kind.automation", "Automation"),
  trigger: tr("mc.hygiene.kind.trigger", "Trigger"),
  rule: tr("mc.hygiene.kind.rule", "Rule"),
};

/** What Retire does to each kind, shown on its button. */
const RETIRE_LABEL: Record<LifecycleKind, string> = {
  skill: tr("mc.hygiene.retire.skill", "Disable"),
  playbook: tr("mc.hygiene.retire.playbook", "Stop recalling"),
  automation: tr("mc.hygiene.retire.automation", "Disable"),
  trigger: tr("mc.hygiene.retire.trigger", "Disable"),
  rule: tr("mc.hygiene.retire.rule", "Archive"),
};

const FLAG_LABEL: Record<HygieneFlag, string> = {
  unused_90: tr("mc.hygiene.flagUnused90", "Unused 90+ days"),
  unused_60: tr("mc.hygiene.flagUnused60", "Unused 60+ days"),
  ownerless: tr("mc.hygiene.flagOwnerless", "No owner"),
  broken_dependency: tr("mc.hygiene.flagBroken", "Broken dependency"),
  rule_without_evidence: tr("mc.hygiene.flagNoEvidence", "No evidence"),
};

/**
 * Mission Control > Operations > Hygiene (agent-first roadmap WP9): generated software nobody
 * uses, owns, or that depends on something gone. Proposals only: Retire disables or archives
 * an item where its store can, Keep restarts its idle timer, and nothing is deleted.
 */
export function OpsHygiene({ formatRelativeTime }: { formatRelativeTime: (t?: number) => string }) {
  const { t } = useI18n();
  const api = window.electronAPI;
  const available = Boolean(api?.getHygieneReport);
  const [report, setReport] = useState<HygieneReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!api?.getHygieneReport) return;
    setLoading(true);
    try {
      setReport(await api.getHygieneReport({ includeAll: showAll }));
    } catch (cause) {
      setMessage(
        cause instanceof Error
          ? cause.message
          : t("mc.hygiene.loadError", "Could not load Hygiene."),
      );
    } finally {
      setLoading(false);
    }
  }, [api, showAll]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (item: HygieneItem, action: "retire" | "keep") => {
    if (busyKey || !api) return;
    const key = `${item.kind}:${item.id}`;
    setBusyKey(key);
    setMessage(null);
    try {
      const result =
        action === "retire"
          ? await api.retireLifecycleItem({ kind: item.kind, id: item.id })
          : await api.keepLifecycleItem({ kind: item.kind, id: item.id });
      if (!result.success) {
        const error = "error" in result ? result.error : undefined;
        setMessage(
          typeof error === "string" && error
            ? error
            : t("mc.hygiene.actionFailed", "That did not work."),
        );
        return;
      }
      setMessage(
        action === "retire"
          ? t("mc.hygiene.retired", '{kind} "{name}" retired.', {
              kind: KIND_LABEL[item.kind],
              name: item.name,
            })
          : t("mc.hygiene.keeping", 'Keeping {kind} "{name}".', {
              kind: KIND_LABEL[item.kind].toLowerCase(),
              name: item.name,
            }),
      );
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const saveMeta = async (
    item: HygieneItem,
    patch: { owner?: string; protects?: string; evidence?: string },
  ) => {
    if (!api?.setLifecycleMeta) return;
    const result = await api.setLifecycleMeta({ kind: item.kind, id: item.id, ...patch });
    if (!result.success) setMessage(result.error || t("mc.hygiene.saveError", "Could not save."));
    else await load();
  };

  if (!available) {
    return (
      <div className="mc-v2-empty mc-v2-empty-compact">
        {t("mc.hygiene.unavailable", "Hygiene is not available in this browser session.")}
      </div>
    );
  }

  const items = report?.items ?? [];
  const count = (flag: HygieneFlag) => items.filter((item) => item.flags.includes(flag)).length;

  return (
    <div className="mc-v2-ops-stack">
      <div className="mc-v2-ops-stats">
        {[
          { label: t("mc.hygiene.statChecked", "Checked"), value: report?.checked ?? 0 },
          { label: t("mc.hygiene.flagUnused90", "Unused 90+ days"), value: count("unused_90") },
          { label: t("mc.hygiene.flagUnused60", "Unused 60+ days"), value: count("unused_60") },
          { label: t("mc.hygiene.flagOwnerless", "No owner"), value: count("ownerless") },
          { label: t("mc.hygiene.statBroken", "Broken"), value: count("broken_dependency") },
        ].map((stat) => (
          <div key={stat.label} className="mc-v2-ops-stat-card">
            <span className="mc-v2-ops-stat-value">{stat.value}</span>
            <span className="mc-v2-ops-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">
          {t("mc.hygiene.heading", "Skills, playbooks, automations, triggers and rules")}
        </h3>
        <p className="mc-v2-ops-row-subtitle">
          {t(
            "mc.hygiene.description",
            "Nothing here is deleted. Retire disables or archives an item; Keep restarts its 90-day timer. An automation with a next scheduled run is never counted as unused.",
          )}
        </p>
        <label className="mc-v2-planner-field checkbox">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(event) => setShowAll(event.target.checked)}
          />
          <span>{t("mc.hygiene.showAll", "Show everything, to set owners and rule evidence")}</span>
        </label>
        <div className="mc-v2-ops-list">
          {loading && !report ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.hygiene.checking", "Checking…")}
            </div>
          ) : items.length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.hygiene.allClean", "Everything checked is in use, owned and complete.")}
            </div>
          ) : (
            items.map((item) => {
              const key = `${item.kind}:${item.id}`;
              return (
                <div key={key} className="mc-v2-ops-row">
                  <div className="mc-v2-ops-row-main">
                    <div className="mc-v2-ops-row-title">{item.name}</div>
                    <div className="mc-v2-ops-row-subtitle">
                      {KIND_LABEL[item.kind]} ·{" "}
                      {item.lastUsedAt
                        ? t("mc.hygiene.lastUsed", "last used {time}", {
                            time: formatRelativeTime(item.lastUsedAt),
                          })
                        : t("mc.hygiene.neverUsed", "never used")}{" "}
                      · {item.useCount}{" "}
                      {item.useCount === 1
                        ? t("mc.hygiene.useSingular", "use")
                        : t("mc.hygiene.usePlural", "uses")}
                      {item.nextRunAt
                        ? t("mc.hygiene.nextRun", " · next run {time}", {
                            time: formatRelativeTime(item.nextRunAt),
                          })
                        : ""}
                    </div>
                    {item.brokenDependencies.length > 0 && (
                      <div className="mc-v2-ops-row-subtitle">
                        {t("mc.hygiene.brokenDeps", "Depends on missing or retired: ")}
                        {item.brokenDependencies.map((ref) => `${ref.kind} ${ref.id}`).join(", ")}
                      </div>
                    )}
                    <label className="mc-v2-planner-field">
                      <span>{t("mc.hygiene.owner", "Owner")}</span>
                      <input
                        type="text"
                        defaultValue={item.owner ?? ""}
                        placeholder={t("mc.hygiene.ownerPlaceholder", "Nobody")}
                        maxLength={200}
                        onBlur={(event) => {
                          const owner = event.target.value.trim();
                          if (owner !== (item.owner ?? "")) void saveMeta(item, { owner });
                        }}
                      />
                    </label>
                    {item.kind === "rule" && (
                      <>
                        <label className="mc-v2-planner-field">
                          <span>{t("mc.hygiene.protects", "Protects")}</span>
                          <input
                            type="text"
                            defaultValue={item.protects ?? ""}
                            placeholder={t(
                              "mc.hygiene.protectsPlaceholder",
                              "The decision this rule protects",
                            )}
                            maxLength={500}
                            onBlur={(event) => {
                              const protects = event.target.value.trim();
                              if (protects !== (item.protects ?? ""))
                                void saveMeta(item, { protects });
                            }}
                          />
                        </label>
                        <label className="mc-v2-planner-field">
                          <span>{t("mc.hygiene.evidence", "Evidence")}</span>
                          <input
                            type="text"
                            defaultValue={item.evidence ?? ""}
                            placeholder={t(
                              "mc.hygiene.evidencePlaceholder",
                              "Eval case, fixture or task of the failure it prevents",
                            )}
                            maxLength={500}
                            onBlur={(event) => {
                              const evidence = event.target.value.trim();
                              if (evidence !== (item.evidence ?? ""))
                                void saveMeta(item, { evidence });
                            }}
                          />
                        </label>
                      </>
                    )}
                  </div>
                  <div className="mc-v2-ops-row-actions">
                    {item.flags.map((flag) => (
                      <span key={flag} className={`mc-v2-ops-pill status-${flag}`}>
                        {FLAG_LABEL[flag]}
                      </span>
                    ))}
                    <button
                      type="button"
                      className="mc-v2-ops-retry"
                      disabled={Boolean(busyKey)}
                      onClick={() => void act(item, "keep")}
                    >
                      {t("mc.hygiene.keep", "Keep")}
                    </button>
                    <button
                      type="button"
                      className="mc-v2-ops-retry"
                      disabled={Boolean(busyKey)}
                      onClick={() => void act(item, "retire")}
                    >
                      {busyKey === key
                        ? t("mc.hygiene.working", "Working…")
                        : RETIRE_LABEL[item.kind]}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        {message ? <div className="mc-v2-empty mc-v2-empty-compact">{message}</div> : null}
      </div>
    </div>
  );
}
