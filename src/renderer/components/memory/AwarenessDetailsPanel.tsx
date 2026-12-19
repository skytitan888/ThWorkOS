import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AwarenessBelief,
  AwarenessConfig,
  AwarenessSource,
  AwarenessSummary,
} from "../../../shared/types";
import { hasHostMethods, isBrowserHost } from "../../host/browser-capabilities";
import { parseAwarenessTtlMinutes } from "./memory-settings-model";
import { SettingsBadge } from "./SettingsRow";
import { useI18n } from "../../i18n";

type SourcePolicy = AwarenessConfig["sources"][AwarenessSource];

function formatConfidence(confidence?: number): string {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return "n/a";
  return `${Math.round(confidence * 100)}%`;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** A source's TTL field: edited freely, saved on blur or Enter. */
function TtlField(props: {
  source: string;
  value: number;
  disabled: boolean;
  onSave: (minutes: number) => void;
}) {
  const [draft, setDraft] = useState(String(props.value));
  const [saved, setSaved] = useState(props.value);
  if (saved !== props.value) {
    setSaved(props.value);
    setDraft(String(props.value));
  }
  const commit = () => {
    const minutes = parseAwarenessTtlMinutes(draft);
    if (minutes === null || minutes === props.value) {
      setDraft(String(props.value));
      return;
    }
    setDraft(String(minutes));
    props.onSave(minutes);
  };
  return (
    <input
      className="settings-input"
      type="number"
      aria-label={`${props.source} TTL in minutes`}
      min={5}
      max={24 * 60}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
      disabled={props.disabled}
    />
  );
}

const POLICY_COLUMNS: ReadonlyArray<{
  key: "enabled" | "allowPromotion" | "allowPromptInjection" | "allowHeartbeat";
  labelKey: string;
  label: string;
}> = [
  { key: "enabled", labelKey: "mem.awareness.enabled", label: "Enabled" },
  { key: "allowPromotion", labelKey: "mem.awareness.promote", label: "Promote to beliefs" },
  { key: "allowPromptInjection", labelKey: "mem.awareness.inject", label: "Inject into prompts" },
  { key: "allowHeartbeat", labelKey: "mem.awareness.heartbeat", label: "Use for heartbeat" },
];

/**
 * Advanced → Awareness details: which local signals awareness may use
 * (all workspaces), this workspace's beliefs and summary.
 */
export function AwarenessDetailsPanel({
  workspaceId,
  awarenessConfig,
  awarenessSaving,
  onUpdateAwarenessSource,
  onError,
}: {
  workspaceId: string;
  awarenessConfig: AwarenessConfig | null;
  awarenessSaving: boolean;
  onUpdateAwarenessSource: (source: AwarenessSource, updates: Partial<SourcePolicy>) => void;
  onError: (message: string) => void;
}) {
  const { t } = useI18n();
  const [beliefs, setBeliefs] = useState<AwarenessBelief[]>([]);
  const [summary, setSummary] = useState<AwarenessSummary | null>(null);
  const alive = useRef(true);
  const report = useRef(onError);
  report.current = onError;
  const canReadAwareness = hasHostMethods("listAwarenessBeliefs", "getAwarenessSummary");

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refreshAwareness = useCallback(async () => {
    if (!canReadAwareness) return;
    try {
      const [nextBeliefs, nextSummary] = await Promise.all([
        window.electronAPI.listAwarenessBeliefs(workspaceId),
        window.electronAPI.getAwarenessSummary(workspaceId),
      ]);
      if (!alive.current) return;
      setBeliefs(nextBeliefs);
      setSummary(nextSummary);
    } catch (error) {
      if (alive.current) report.current(errorText(error, "Failed to load awareness state."));
    }
  }, [workspaceId, canReadAwareness]);

  const hasAwareness = awarenessConfig !== null;
  useEffect(() => {
    if (hasAwareness) void refreshAwareness();
  }, [hasAwareness, refreshAwareness]);

  const updateBelief = async (belief: AwarenessBelief, patch: Record<string, unknown>) => {
    try {
      await window.electronAPI.updateAwarenessBelief(belief.id, patch);
      await refreshAwareness();
    } catch (error) {
      if (alive.current) report.current(errorText(error, "Failed to update awareness belief."));
    }
  };

  const deleteBelief = async (beliefId: string) => {
    try {
      await window.electronAPI.deleteAwarenessBelief(beliefId);
      await refreshAwareness();
    } catch (error) {
      if (alive.current) report.current(errorText(error, "Failed to delete awareness belief."));
    }
  };

  return (
    <div className="awareness-details-panel">
      {awarenessConfig && (
        <>
          <p className="settings-form-hint">
            {t(
              "mem.awareness.hint",
              "Which local signals ThWork may observe, promote into beliefs, add to prompts and use for heartbeats (all workspaces).",
            )}
            {isBrowserHost()
              ? t(
                  "mem.awareness.browserNote",
                  " These apply to your host; device signals are collected only while its collectors run.",
                )
              : ""}
          </p>
          <div className="awareness-grid">
            <div className="awareness-grid-header">
              <div>{t("mem.awareness.source", "Source")}</div>
              <div>{t("mem.awareness.enabled", "Enabled")}</div>
              <div>{t("mem.awareness.promote", "Promote")}</div>
              <div>{t("mem.awareness.inject", "Inject")}</div>
              <div>{t("mem.awareness.heartbeat", "Heartbeat")}</div>
              <div>{t("mem.awareness.ttl", "TTL (min)")}</div>
            </div>
            {(
              Object.entries(awarenessConfig.sources) as Array<[AwarenessSource, SourcePolicy]>
            ).map(([source, policy]) => (
              <div key={source} className="awareness-grid-row">
                <div className="memory-hub-section-title">{source}</div>
                {POLICY_COLUMNS.map((column) => (
                  <label
                    key={column.key}
                    className="settings-toggle"
                    title={t(column.labelKey, column.label)}
                  >
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`${source}: ${t(column.labelKey, column.label)}`}
                      checked={policy[column.key]}
                      onChange={(event) =>
                        onUpdateAwarenessSource(source, { [column.key]: event.target.checked })
                      }
                      disabled={awarenessSaving}
                    />
                    <span className="toggle-slider" />
                  </label>
                ))}
                <TtlField
                  source={source}
                  value={policy.ttlMinutes}
                  disabled={awarenessSaving}
                  onSave={(ttlMinutes) => onUpdateAwarenessSource(source, { ttlMinutes })}
                />
              </div>
            ))}
          </div>

          <div className="memory-settings-card-grid">
            <div className="memory-settings-card">
              <div className="memory-hub-section-title">
                {t("mem.awareness.beliefs", "What ThWork believes")}
              </div>
              <p className="settings-form-hint">
                {t(
                  "mem.awareness.beliefsHint",
                  "Beliefs formed from conversations and local context in this workspace.",
                )}
              </p>
              {beliefs.length === 0 ? (
                <div className="settings-empty">
                  {t("mem.awareness.noBeliefs", "No beliefs yet for this workspace.")}
                </div>
              ) : (
                <div className="memory-hub-column">
                  {beliefs.slice(0, 12).map((belief) => (
                    <div key={belief.id} className="memory-settings-item">
                      <div className="memory-hub-row-center">
                        <div className="memory-hub-primary-label">{belief.subject}</div>
                        <SettingsBadge
                          tone={belief.promotionStatus === "confirmed" ? "success" : "neutral"}
                        >
                          {belief.promotionStatus}
                        </SettingsBadge>
                      </div>
                      <div className="memory-hub-text-block-primary">{belief.value}</div>
                      <div className="memory-hub-caption">
                        {belief.beliefType} · {t("mem.awareness.confidence", "confidence")}{" "}
                        {formatConfidence(belief.confidence)} ·{" "}
                        {t("mem.awareness.source", "source")} {belief.source}
                      </div>
                      <div className="memory-hub-chip-row">
                        <button
                          type="button"
                          className="settings-button small"
                          onClick={() =>
                            void updateBelief(belief, {
                              promotionStatus: "confirmed",
                              confidence: 1,
                            })
                          }
                        >
                          {t("mem.awareness.confirm", "Confirm")}
                        </button>
                        <button
                          type="button"
                          className="settings-button small"
                          onClick={() =>
                            void updateBelief(belief, {
                              confidence: Math.max(0.1, belief.confidence - 0.15),
                            })
                          }
                        >
                          {t("mem.awareness.lowerConf", "Lower confidence")}
                        </button>
                        <button
                          type="button"
                          className="settings-button small"
                          onClick={() => void deleteBelief(belief.id)}
                        >
                          {t("mem.awareness.forget", "Forget")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="memory-settings-card">
              <div className="memory-hub-section-title">
                {t("mem.awareness.currentAwareness", "Current awareness")}
              </div>
              <p className="settings-form-hint">
                {t(
                  "mem.awareness.currentHint",
                  "Focus, high-signal changes and due-soon items right now.",
                )}
              </p>
              <div className="memory-hub-inline-primary">
                <strong>{t("mem.awareness.currentFocus", "Current focus:")}</strong>{" "}
                {summary?.currentFocus || t("mem.awareness.unknown", "Unknown")}
              </div>
              <div className="memory-hub-top-gap">
                <div className="memory-hub-primary-label">
                  {t("mem.awareness.mattersNow", "What matters now")}
                </div>
                {(summary?.whatMattersNow || []).slice(0, 5).map((item) => (
                  <div key={item.id} className="memory-hub-text-block">
                    <div className="memory-hub-text-primary">{item.title}</div>
                    {item.detail && (
                      <div className="memory-hub-inline-secondary-top">{item.detail}</div>
                    )}
                  </div>
                ))}
                {(summary?.whatMattersNow || []).length === 0 && (
                  <p className="settings-form-hint">
                    {t("mem.awareness.noMatters", "No current high-signal awareness items.")}
                  </p>
                )}
              </div>
              <div className="memory-hub-top-gap-md">
                <div className="memory-hub-primary-label">
                  {t("mem.awareness.dueSoon", "Due soon")}
                </div>
                {(summary?.dueSoon || []).slice(0, 5).map((item) => (
                  <div key={item.id} className="memory-hub-text-block">
                    <div className="memory-hub-text-primary">{item.title}</div>
                    {item.detail && (
                      <div className="memory-hub-inline-secondary-top">{item.detail}</div>
                    )}
                  </div>
                ))}
                {(summary?.dueSoon || []).length === 0 && (
                  <p className="settings-form-hint">
                    {t("mem.awareness.noDueSoon", "No due-soon signals right now.")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
