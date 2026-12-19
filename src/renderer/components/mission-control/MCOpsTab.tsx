import { useState } from "react";
import type {
  CoreEvalCase,
  CoreFailureCluster,
  CoreFailureRecord,
  CoreHarnessExperiment,
  CoreLearningsEntry,
} from "../../../shared/types";
import type { MissionControlData, OpsSubTab } from "./useMissionControlData";
import { hasHostMethod, hasHostMethods } from "../../host/browser-capabilities";
import { botIconText } from "../../../shared/bot-mascots";
import { OpsHygiene } from "./MCOpsHygiene";
import { useI18n } from "../../i18n";

interface MCOpsTabProps {
  data: MissionControlData;
}

const OPS_TABS: { id: OpsSubTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "harness", label: "Core Harness" },
  { id: "operators", label: "Operators" },
  { id: "outputs", label: "Outputs & Review" },
  { id: "execution", label: "Execution Map" },
  { id: "planner", label: "Planner" },
  { id: "automation", label: "Automation" },
  { id: "hygiene", label: "Hygiene" },
];

export function MCOpsTab({ data }: MCOpsTabProps) {
  const {
    opsSubTab,
    setOpsSubTab,
    selectedCompany,
    commandCenterSummary,
    commandCenterOutputs,
    commandCenterReviewQueue,
    commandCenterOperators,
    commandCenterExecutionMap,
    automationOutcomes,
    automationOutcomeSummary,
    retryAutomationOutcome,
    coreFailureRecords,
    coreFailureClusters,
    coreEvalCases,
    coreExperiments,
    coreLearnings,
    plannerConfig,
    plannerRuns,
    plannerRunning,
    plannerSaving,
    plannerLoading,
    selectedPlannerRunId,
    setSelectedPlannerRunId,
    selectedPlannerRun,
    plannerRunIssues,
    setSelectedIssueId,
    setDetailPanel,
    workspaces,
    agents,
    handlePlannerConfigChange,
    handleRunPlanner,
    formatRelativeTime,
  } = data;
  const { t } = useI18n();

  // Core Harness and Hygiene cover the whole profile, not one company.
  if (!selectedCompany && opsSubTab !== "harness" && opsSubTab !== "hygiene") {
    return <div className="mc-v2-empty">{t("mc.ops.loading", "Loading operations...")}</div>;
  }

  return (
    <div className="mc-v2-ops">
      <nav className="mc-v2-ops-subtabs">
        {OPS_TABS.map((tab) => (
          <button
            key={tab.id}
            className={`mc-v2-ops-subtab ${opsSubTab === tab.id ? "active" : ""}`}
            onClick={() => setOpsSubTab(tab.id)}
          >
            {t(`mc.ops.tab.${tab.id}`, tab.label)}
          </button>
        ))}
      </nav>
      <div className="mc-v2-ops-content">
        {selectedCompany && opsSubTab === "overview" && (
          <OpsOverview summary={commandCenterSummary} />
        )}
        {opsSubTab === "harness" && (
          <OpsHarness
            clusters={coreFailureClusters}
            failures={coreFailureRecords}
            evalCases={coreEvalCases}
            experiments={coreExperiments}
            learnings={coreLearnings}
            formatRelativeTime={formatRelativeTime}
          />
        )}
        {selectedCompany && opsSubTab === "operators" && (
          <OpsOperators
            operators={commandCenterOperators}
            formatRelativeTime={formatRelativeTime}
          />
        )}
        {selectedCompany && opsSubTab === "outputs" && (
          <OpsOutputs
            outputs={commandCenterOutputs}
            reviewQueue={commandCenterReviewQueue}
            setSelectedIssueId={setSelectedIssueId}
            setDetailPanel={setDetailPanel}
            formatRelativeTime={formatRelativeTime}
            selectedIssueId={data.selectedIssueId}
          />
        )}
        {selectedCompany && opsSubTab === "execution" && (
          <OpsExecutionMap
            executionMap={commandCenterExecutionMap}
            setSelectedIssueId={setSelectedIssueId}
            setDetailPanel={setDetailPanel}
            selectedIssueId={data.selectedIssueId}
          />
        )}
        {selectedCompany && opsSubTab === "planner" && (
          <OpsPlanner
            config={plannerConfig}
            runs={plannerRuns}
            canEditConfig={hasHostMethods("getPlannerConfig", "updatePlannerConfig")}
            canRun={hasHostMethod("runPlanner")}
            canReadRuns={hasHostMethod("listPlannerRuns")}
            running={plannerRunning}
            saving={plannerSaving}
            loading={plannerLoading}
            selectedRunId={selectedPlannerRunId}
            setSelectedRunId={setSelectedPlannerRunId}
            selectedRun={selectedPlannerRun}
            runIssues={plannerRunIssues}
            workspaces={workspaces}
            agents={agents}
            onConfigChange={handlePlannerConfigChange}
            onRun={handleRunPlanner}
            setSelectedIssueId={setSelectedIssueId}
            setDetailPanel={setDetailPanel}
            formatRelativeTime={formatRelativeTime}
            selectedIssueId={data.selectedIssueId}
          />
        )}
        {selectedCompany && opsSubTab === "automation" && (
          <OpsAutomation
            outcomes={automationOutcomes}
            summary={automationOutcomeSummary}
            formatRelativeTime={formatRelativeTime}
            setDetailPanel={setDetailPanel}
            retryAutomationOutcome={retryAutomationOutcome}
          />
        )}
        {opsSubTab === "hygiene" && <OpsHygiene formatRelativeTime={formatRelativeTime} />}
      </div>
    </div>
  );
}

interface OpsHarnessProps {
  failures: CoreFailureRecord[];
  clusters: CoreFailureCluster[];
  evalCases: CoreEvalCase[];
  experiments: CoreHarnessExperiment[];
  learnings: CoreLearningsEntry[];
  formatRelativeTime: MissionControlData["formatRelativeTime"];
}

function OpsHarness({
  failures,
  clusters,
  evalCases,
  experiments,
  learnings,
  formatRelativeTime,
}: OpsHarnessProps) {
  const { t } = useI18n();
  return (
    <div className="mc-v2-ops-stack">
      <div className="mc-v2-ops-stats">
        {[
          {
            label: t("mc.ops.harness.statFailureRecords", "Failure records"),
            value: failures.length,
          },
          {
            label: t("mc.ops.harness.statFailureClusters", "Failure clusters"),
            value: clusters.length,
          },
          { label: t("mc.ops.harness.statLivingEvals", "Living evals"), value: evalCases.length },
          { label: t("mc.ops.harness.statExperiments", "Experiments"), value: experiments.length },
          { label: t("mc.ops.harness.statLearnings", "Learnings"), value: learnings.length },
        ].map((stat) => (
          <div key={stat.label} className="mc-v2-ops-stat-card">
            <span className="mc-v2-ops-stat-value">{stat.value}</span>
            <span className="mc-v2-ops-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">{t("mc.ops.harness.recurring", "Recurring failures")}</h3>
        <div className="mc-v2-ops-list">
          {clusters.length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.ops.harness.noClusters", "No clustered core failures yet.")}
            </div>
          ) : (
            clusters.slice(0, 8).map((cluster) => (
              <div key={cluster.id} className="mc-v2-ops-row">
                <div>
                  <div className="mc-v2-ops-row-title">{cluster.rootCauseSummary}</div>
                  <div className="mc-v2-ops-row-subtitle">
                    {t("mc.ops.harness.recurred", "{category} · recurred {count}x", {
                      category: cluster.category,
                      count: cluster.recurrenceCount,
                    })}
                  </div>
                </div>
                <span className="mc-v2-ops-pill">{cluster.status}</span>
              </div>
            ))
          )}
        </div>
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">
          {t("mc.ops.harness.recentRecords", "Recent failure records")}
        </h3>
        <div className="mc-v2-ops-list">
          {failures.length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.ops.harness.noRecords", "No core failure records captured yet.")}
            </div>
          ) : (
            failures.slice(0, 6).map((failure) => (
              <div key={failure.id} className="mc-v2-ops-row">
                <div>
                  <div className="mc-v2-ops-row-title">{failure.summary}</div>
                  <div className="mc-v2-ops-row-subtitle">
                    {failure.category} · {failure.severity} · {failure.sourceSurface}
                  </div>
                </div>
                <span className="mc-v2-ops-pill">{formatRelativeTime(failure.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">
          {t("mc.ops.harness.evalActivity", "Eval and experiment activity")}
        </h3>
        <div className="mc-v2-ops-list">
          {[...evalCases.slice(0, 4), ...experiments.slice(0, 4)].length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.ops.harness.noEvalActivity", "No eval or experiment activity yet.")}
            </div>
          ) : (
            <>
              {evalCases.slice(0, 4).map((item) => (
                <div key={item.id} className="mc-v2-ops-row">
                  <div>
                    <div className="mc-v2-ops-row-title">{item.title}</div>
                    <div className="mc-v2-ops-row-subtitle">
                      {t("mc.ops.harness.passFails", "passes {passes} · fails {fails}", {
                        passes: item.passCount,
                        fails: item.failCount,
                      })}
                    </div>
                  </div>
                  <span className="mc-v2-ops-pill">{item.status}</span>
                </div>
              ))}
              {experiments.slice(0, 4).map((item) => (
                <div key={item.id} className="mc-v2-ops-row">
                  <div>
                    <div className="mc-v2-ops-row-title">{item.summary || item.changeKind}</div>
                    <div className="mc-v2-ops-row-subtitle">{item.changeKind}</div>
                  </div>
                  <span className="mc-v2-ops-pill">{item.status}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">
          {t("mc.ops.harness.recentLearnings", "Recent learnings")}
        </h3>
        <div className="mc-v2-ops-list">
          {learnings.length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("mc.ops.harness.noLearnings", "No core learnings recorded yet.")}
            </div>
          ) : (
            learnings.slice(0, 8).map((entry) => (
              <div key={entry.id} className="mc-v2-ops-row">
                <div>
                  <div className="mc-v2-ops-row-title">{entry.summary}</div>
                  <div className="mc-v2-ops-row-subtitle">{entry.kind}</div>
                </div>
                <span className="mc-v2-ops-pill">{formatRelativeTime(entry.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── Ops Overview ──
function OpsOverview({ summary }: { summary: MissionControlData["commandCenterSummary"] }) {
  const { t } = useI18n();
  if (!summary)
    return (
      <div className="mc-v2-empty">
        {t("mc.ops.overview.loading", "Loading operations data...")}
      </div>
    );
  return (
    <div className="mc-v2-ops-kpis">
      <div className="mc-v2-ops-stats">
        {[
          {
            label: t("mc.ops.stat.activeGoals", "Active goals"),
            value: summary.overview.activeGoalCount,
          },
          {
            label: t("mc.ops.stat.activeProjects", "Active projects"),
            value: summary.overview.activeProjectCount,
          },
          {
            label: t("mc.ops.stat.openIssues", "Open issues"),
            value: summary.overview.openIssueCount,
          },
          {
            label: t("mc.ops.stat.pendingReview", "Pending review"),
            value: summary.overview.pendingReviewCount,
          },
          {
            label: t("mc.ops.stat.valuableOutputs", "Valuable outputs"),
            value: summary.overview.valuableOutputCount,
          },
        ].map((stat) => (
          <div key={stat.label} className="mc-v2-ops-stat-card">
            <span className="mc-v2-ops-stat-value">{stat.value}</span>
            <span className="mc-v2-ops-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OpsAutomation({
  outcomes,
  summary,
  formatRelativeTime,
  setDetailPanel,
  retryAutomationOutcome,
}: {
  outcomes: MissionControlData["automationOutcomes"];
  summary: MissionControlData["automationOutcomeSummary"];
  formatRelativeTime: (t?: number) => string;
  setDetailPanel: MissionControlData["setDetailPanel"];
  retryAutomationOutcome: MissionControlData["retryAutomationOutcome"];
}) {
  const [retryingOutcomeId, setRetryingOutcomeId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const { t } = useI18n();
  const stats = summary || { total: 0, actionable: 0, informational: 0, lowValue: 0, failed: 0 };

  const retry = async (outcomeId: string) => {
    if (retryingOutcomeId) return;
    setRetryingOutcomeId(outcomeId);
    setRetryError(null);
    try {
      await retryAutomationOutcome(outcomeId);
    } catch (cause) {
      setRetryError(
        cause instanceof Error
          ? cause.message
          : t("mc.ops.retryFailed", "Unable to retry notification."),
      );
    } finally {
      setRetryingOutcomeId(null);
    }
  };

  return (
    <div className="mc-v2-ops-stack">
      <div className="mc-v2-ops-stats">
        {[
          { label: t("zl9.mcops.runsLabel", "Runs"), value: stats.total },
          { label: t("mc.ops.stat.actionable", "Actionable"), value: stats.actionable },
          { label: t("mc.ops.stat.informational", "Informational"), value: stats.informational },
          { label: t("mc.ops.stat.lowValue", "Low value"), value: stats.lowValue },
          { label: t("zl9.mcops.failedLabel", "Failed"), value: stats.failed },
        ].map((stat) => (
          <div key={stat.label} className="mc-v2-ops-stat-card">
            <span className="mc-v2-ops-stat-value">{stat.value}</span>
            <span className="mc-v2-ops-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>
      <div>
        <h3 className="mc-v2-ops-heading">
          {t("zl9.mcops.recentOutcomes", "Recent Automation Outcomes")}
        </h3>
        <div className="mc-v2-ops-list">
          {outcomes.length === 0 ? (
            <div className="mc-v2-empty mc-v2-empty-compact">
              {t("zl9.mcops.noOutcomes", "No automation outcomes recorded yet.")}
            </div>
          ) : (
            outcomes.map((outcome) => {
              const clickable = Boolean(outcome.taskId);
              const canRetry = Boolean(
                outcome.notificationRecommended && !outcome.notificationDeliveredAt,
              );
              return (
                <div key={outcome.id} className="mc-v2-ops-row">
                  {clickable ? (
                    <button
                      type="button"
                      className="mc-v2-ops-row-main"
                      onClick={() => {
                        if (outcome.taskId)
                          setDetailPanel({ kind: "task", taskId: outcome.taskId });
                      }}
                    >
                      <div className="mc-v2-ops-row-title">{outcome.title}</div>
                      <div className="mc-v2-ops-row-subtitle">
                        {outcome.source} · {formatRelativeTime(outcome.createdAt)}
                      </div>
                      <div className="mc-v2-ops-row-subtitle">{outcome.summary}</div>
                      {outcome.nextAction && (
                        <div className="mc-v2-ops-row-subtitle">
                          {t("zl9.mcops.nextAction", "Next: {action}", {
                            action: outcome.nextAction,
                          })}
                        </div>
                      )}
                    </button>
                  ) : (
                    <div className="mc-v2-ops-row-main">
                      <div className="mc-v2-ops-row-title">{outcome.title}</div>
                      <div className="mc-v2-ops-row-subtitle">
                        {outcome.source} · {formatRelativeTime(outcome.createdAt)}
                      </div>
                      <div className="mc-v2-ops-row-subtitle">{outcome.summary}</div>
                      {outcome.nextAction && (
                        <div className="mc-v2-ops-row-subtitle">
                          {t("zl9.mcops.nextAction", "Next: {action}", {
                            action: outcome.nextAction,
                          })}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mc-v2-ops-row-actions">
                    <span className={`mc-v2-ops-pill status-${outcome.usefulness}`}>
                      {String(outcome.usefulness).replace("_", " ")}
                    </span>
                    {outcome.notificationSkippedAt ? (
                      <span className="mc-v2-ops-row-subtitle">
                        {t("zl9.mcops.notificationSkipped", "Notification skipped")}
                      </span>
                    ) : null}
                    {canRetry ? (
                      <button
                        type="button"
                        className="mc-v2-ops-retry"
                        onClick={() => void retry(outcome.id)}
                        disabled={Boolean(retryingOutcomeId)}
                      >
                        {retryingOutcomeId === outcome.id
                          ? t("mc.ops.retrying", "Retrying…")
                          : t("mc.ops.retryNotification", "Retry notification")}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
        {retryError ? <div className="mc-v2-empty mc-v2-empty-compact">{retryError}</div> : null}
      </div>
    </div>
  );
}

// ── Ops Operators ──
function OpsOperators({
  operators,
  formatRelativeTime,
}: {
  operators: MissionControlData["commandCenterOperators"];
  formatRelativeTime: (t?: number) => string;
}) {
  const { t } = useI18n();
  if (operators.length === 0)
    return (
      <div className="mc-v2-empty">{t("zl9.mcops.noOperators", "No operator agents yet.")}</div>
    );
  return (
    <div className="mc-v2-ops-operators">
      {operators.map((op) => (
        <div key={op.agentRoleId} className="mc-v2-ops-row">
          <div>
            <div className="mc-v2-ops-row-title">
              <span style={{ color: op.color }}>
                {botIconText(op.icon)} {op.displayName}
              </span>
            </div>
            <div className="mc-v2-ops-row-subtitle">
              {(op.operatorMandate || t("mc.ops.noMandate", "No mandate set")) +
                (op.currentBottleneck
                  ? t("zl9.mcops.bottleneck", " · Bottleneck: {detail}", {
                      detail: op.currentBottleneck,
                    })
                  : "")}
            </div>
            <div className="mc-v2-ops-row-subtitle">
              {t("zl9.mcops.lastUseful", "Last useful output")}{" "}
              {op.lastUsefulOutputAt
                ? formatRelativeTime(op.lastUsefulOutputAt)
                : t("zl9.mcops.never", "never")}
              {" · "}
              {t("zl9.mcops.heartbeat", "heartbeat")}{" "}
              {op.heartbeatStatus || t("zl9.mcops.idle", "idle")}
            </div>
          </div>
          <span className="mc-v2-ops-pill">
            {typeof op.operatorHealthScore === "number"
              ? t("zl9.mcops.healthScore", "{pct} health", {
                  pct: Math.round(op.operatorHealthScore * 100),
                })
              : op.activeLoop || t("zl9.mcops.idle", "idle")}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Ops Outputs & Review ──
function OpsOutputs({
  outputs,
  reviewQueue,
  setSelectedIssueId,
  setDetailPanel,
  formatRelativeTime,
  selectedIssueId,
}: {
  outputs: MissionControlData["commandCenterOutputs"];
  reviewQueue: MissionControlData["commandCenterReviewQueue"];
  setSelectedIssueId: MissionControlData["setSelectedIssueId"];
  setDetailPanel: MissionControlData["setDetailPanel"];
  formatRelativeTime: MissionControlData["formatRelativeTime"];
  selectedIssueId: MissionControlData["selectedIssueId"];
}) {
  const { t } = useI18n();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h3
          style={{
            margin: "0 0 10px",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: 0.5,
            color: "var(--color-text-secondary)",
            textTransform: "uppercase" as const,
          }}
        >
          {t("zl9.mcops.opsFeed", "Operations Feed")}
        </h3>
        <div className="mc-v2-ops-list">
          {outputs.length === 0 ? (
            <div className="mc-v2-empty" style={{ padding: "12px 0" }}>
              {t("zl9.mcops.noValuableOutputs", "No valuable outputs yet.")}
            </div>
          ) : (
            outputs.map((output) => (
              <button
                key={output.id}
                type="button"
                className={`mc-v2-ops-row mc-v2-ops-row-btn ${selectedIssueId === output.issueId ? "selected" : ""}`}
                onClick={() => {
                  if (output.issueId) {
                    setSelectedIssueId(output.issueId);
                    setDetailPanel({ kind: "issue", issueId: output.issueId });
                  }
                }}
              >
                <div>
                  <div className="mc-v2-ops-row-title">
                    {output.title}
                    {output.originLabel && (
                      <span style={{ marginLeft: 8 }} className="mc-v2-ops-pill">
                        {output.originLabel}
                      </span>
                    )}
                  </div>
                  <div className="mc-v2-ops-row-subtitle">
                    {output.outputType} · {output.valueReason}
                  </div>
                  {(output.whatChanged || output.nextStep) && (
                    <div className="mc-v2-ops-row-subtitle">
                      {[output.whatChanged, output.nextStep].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
                <span className={`mc-v2-ops-pill status-${output.status || "idle"}`}>
                  {output.reviewRequired
                    ? t("zl9.mcops.reviewStatus", "review")
                    : output.outputType}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
      <div>
        <h3
          style={{
            margin: "0 0 10px",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: 0.5,
            color: "var(--color-text-secondary)",
            textTransform: "uppercase" as const,
          }}
        >
          {t("zl9.mcops.reviewQueue", "Review Queue")}
        </h3>
        <div className="mc-v2-ops-list">
          {reviewQueue.length === 0 ? (
            <div className="mc-v2-empty" style={{ padding: "12px 0" }}>
              {t("zl9.mcops.noReviewGates", "No human review gates queued.")}
            </div>
          ) : (
            reviewQueue.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`mc-v2-ops-row mc-v2-ops-row-btn ${selectedIssueId === item.issueId ? "selected" : ""}`}
                onClick={() => {
                  if (item.issueId) {
                    setSelectedIssueId(item.issueId);
                    setDetailPanel({ kind: "issue", issueId: item.issueId });
                  }
                }}
              >
                <div>
                  <div className="mc-v2-ops-row-title">
                    {item.title}
                    {item.originLabel && (
                      <span style={{ marginLeft: 8 }} className="mc-v2-ops-pill">
                        {item.originLabel}
                      </span>
                    )}
                  </div>
                  <div className="mc-v2-ops-row-subtitle">
                    {item.reviewReason} · {item.outputType || item.sourceType}
                  </div>
                  {item.summary && <div className="mc-v2-ops-row-subtitle">{item.summary}</div>}
                </div>
                <span className="mc-v2-ops-pill">{formatRelativeTime(item.createdAt)}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── Ops Execution Map ──
function OpsExecutionMap({
  executionMap,
  setSelectedIssueId,
  setDetailPanel,
  selectedIssueId,
}: {
  executionMap: MissionControlData["commandCenterExecutionMap"];
  setSelectedIssueId: MissionControlData["setSelectedIssueId"];
  setDetailPanel: MissionControlData["setDetailPanel"];
  selectedIssueId: MissionControlData["selectedIssueId"];
}) {
  const { t } = useI18n();
  if (executionMap.length === 0)
    return (
      <div className="mc-v2-empty">
        {t("zl9.mcops.noExecutionLineage", "No execution lineage yet.")}
      </div>
    );
  return (
    <div className="mc-v2-ops-execution-map">
      {executionMap.slice(0, 20).map((entry) => (
        <button
          key={entry.issueId}
          type="button"
          className={`mc-v2-ops-row mc-v2-ops-row-btn ${selectedIssueId === entry.issueId ? "selected" : ""}`}
          onClick={() => {
            setSelectedIssueId(entry.issueId);
            setDetailPanel({ kind: "issue", issueId: entry.issueId });
          }}
        >
          <div>
            <div className="mc-v2-ops-row-title">
              {entry.issueTitle}
              {entry.originLabel && (
                <span style={{ marginLeft: 8 }} className="mc-v2-ops-pill">
                  {entry.originLabel}
                </span>
              )}
            </div>
            <div className="mc-v2-ops-row-subtitle">
              {[
                entry.goalTitle,
                entry.projectName,
                entry.outputType,
                entry.taskStatus ? `task:${entry.taskStatus}` : undefined,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <span className={`mc-v2-ops-pill status-${entry.issueStatus}`}>
            {entry.stale ? t("zl9.mcops.stale", "stale") : entry.issueStatus}
          </span>
        </button>
      ))}
    </div>
  );
}

// ── Ops Planner ──
function OpsPlanner({
  config,
  runs,
  canEditConfig,
  canRun,
  canReadRuns,
  running,
  saving,
  loading,
  selectedRunId,
  setSelectedRunId,
  selectedRun,
  runIssues,
  workspaces,
  agents,
  onConfigChange,
  onRun,
  setSelectedIssueId,
  setDetailPanel,
  formatRelativeTime,
  selectedIssueId,
}: {
  config: MissionControlData["plannerConfig"];
  runs: MissionControlData["plannerRuns"];
  running: MissionControlData["plannerRunning"];
  saving: MissionControlData["plannerSaving"];
  loading: MissionControlData["plannerLoading"];
  selectedRunId: MissionControlData["selectedPlannerRunId"];
  setSelectedRunId: MissionControlData["setSelectedPlannerRunId"];
  selectedRun: MissionControlData["selectedPlannerRun"];
  runIssues: MissionControlData["plannerRunIssues"];
  workspaces: MissionControlData["workspaces"];
  agents: MissionControlData["agents"];
  onConfigChange: MissionControlData["handlePlannerConfigChange"];
  onRun: MissionControlData["handleRunPlanner"];
  setSelectedIssueId: MissionControlData["setSelectedIssueId"];
  setDetailPanel: MissionControlData["setDetailPanel"];
  formatRelativeTime: MissionControlData["formatRelativeTime"];
  selectedIssueId: MissionControlData["selectedIssueId"];
  canEditConfig: boolean;
  canRun: boolean;
  canReadRuns: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="mc-v2-planner-config">
      <div className="mc-v2-planner-status-row">
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>
          {t("zl9.mcops.strategicPlanner", "Strategic Planner")}
        </h3>
        <span className={`mc-v2-planner-status-badge ${config?.enabled ? "enabled" : "disabled"}`}>
          {config?.enabled ? t("mc.ops.enabled", "Enabled") : t("mc.ops.disabled", "Disabled")}
        </span>
        {saving && (
          <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
            {t("zl9.mcops.saving", "Saving...")}
          </span>
        )}
        {loading && (
          <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
            {t("zl9.mcops.loading", "Loading...")}
          </span>
        )}
      </div>

      {!canEditConfig && (
        <div className="mc-v2-empty" role="status">
          {t(
            "zl9.mcops.plannerSettingsUnavailable",
            "Planner settings are not available in this browser session.",
          )}
        </div>
      )}

      {config && (
        <div className="mc-v2-planner-fields">
          <label className="mc-v2-planner-field checkbox">
            <input
              type="checkbox"
              disabled={!canEditConfig || saving}
              checked={config.enabled}
              onChange={(e) => void onConfigChange({ enabled: e.target.checked })}
            />
            <span>{t("zl9.mcops.scheduleRuns", "Schedule runs")}</span>
          </label>
          <label className="mc-v2-planner-field checkbox">
            <input
              type="checkbox"
              disabled={!canEditConfig || saving}
              checked={config.autoDispatch}
              onChange={(e) => void onConfigChange({ autoDispatch: e.target.checked })}
            />
            <span>{t("zl9.mcops.autoDispatch", "Auto-dispatch")}</span>
          </label>
          <label className="mc-v2-planner-field">
            <span>{t("zl9.mcops.intervalLabel", "Interval")}</span>
            <input
              type="number"
              disabled={!canEditConfig || saving}
              min={5}
              step={5}
              value={config.intervalMinutes}
              onChange={(e) =>
                void onConfigChange({ intervalMinutes: Math.max(5, Number(e.target.value) || 5) })
              }
            />
          </label>
          <label className="mc-v2-planner-field">
            <span>{t("zl9.mcops.workspaceLabel", "Workspace")}</span>
            <select
              disabled={!canEditConfig || saving}
              value={config.planningWorkspaceId || ""}
              onChange={(e) => void onConfigChange({ planningWorkspaceId: e.target.value || null })}
            >
              <option value="">{t("zl9.mcops.noneOption", "None")}</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="mc-v2-planner-field">
            <span>{t("zl9.mcops.agentLabel", "Agent")}</span>
            <select
              disabled={!canEditConfig || saving}
              value={config.plannerAgentRoleId || ""}
              onChange={(e) => void onConfigChange({ plannerAgentRoleId: e.target.value || null })}
            >
              <option value="">{t("zl9.mcops.autoPick", "Auto-pick")}</option>
              {agents
                .filter((a) => a.isActive)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
            </select>
          </label>
          <label className="mc-v2-planner-field">
            <span>{t("zl9.mcops.approvalLabel", "Approval")}</span>
            <select
              disabled={!canEditConfig || saving}
              value={config.approvalPreset}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "manual" || value === "safe_autonomy" || value === "founder_edge")
                  void onConfigChange({ approvalPreset: value });
              }}
            >
              <option value="manual">{t("zl9.mcops.approvalManual", "Manual")}</option>
              <option value="safe_autonomy">
                {t("zl9.mcops.approvalSafeAutonomy", "Safe autonomy")}
              </option>
              <option value="founder_edge">
                {t("zl9.mcops.approvalFounderEdge", "Founder edge")}
              </option>
            </select>
          </label>
          <button
            className="mc-v2-icon-btn"
            onClick={() => void onRun()}
            disabled={running || !canRun}
            title={
              !canRun
                ? t(
                    "mc.ops.plannerExecUnavailable",
                    "Planner execution is not available in this browser session.",
                  )
                : undefined
            }
          >
            {running ? t("mc.ops.running", "Running...") : t("mc.ops.runPlanner", "Run Planner")}
          </button>
        </div>
      )}

      <div className="mc-v2-detail-section">
        <h4>{t("zl9.mcops.recentRuns", "Recent Runs")}</h4>
        <div className="mc-v2-planner-runs">
          {!canReadRuns ? (
            <div className="mc-v2-empty" style={{ padding: "12px 0" }} role="status">
              {t(
                "zl9.mcops.runHistoryUnavailable",
                "Planner run history is not available in this browser session.",
              )}
            </div>
          ) : runs.length === 0 ? (
            <div className="mc-v2-empty" style={{ padding: "12px 0" }}>
              {t("zl9.mcops.noPlannerRuns", "No planner runs yet.")}
            </div>
          ) : (
            runs.map((run) => (
              <button
                key={run.id}
                className={`mc-v2-planner-run ${selectedRunId === run.id ? "selected" : ""}`}
                onClick={() => {
                  setSelectedRunId(run.id);
                  const md = run.metadata;
                  const created = Array.isArray(md?.createdIssueIds) ? md.createdIssueIds : [];
                  const updated = Array.isArray(md?.updatedIssueIds) ? md.updatedIssueIds : [];
                  const nextId = [...created, ...updated].find(
                    (id): id is string => typeof id === "string" && id.length > 0,
                  );
                  if (nextId) {
                    setSelectedIssueId(nextId);
                    setDetailPanel({ kind: "issue", issueId: nextId });
                  }
                }}
                type="button"
              >
                <div className="mc-v2-planner-run-main">
                  <span className={`mc-v2-planner-run-status ${run.status}`}>{run.status}</span>
                  <span className="mc-v2-planner-run-summary">
                    {run.summary ||
                      t("zl9.mcops.runSummary", "{created} created, {dispatched} dispatched", {
                        created: run.createdIssueCount,
                        dispatched: run.dispatchedTaskCount,
                      })}
                  </span>
                </div>
                <span className="mc-v2-planner-run-time">
                  {new Date(run.createdAt).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {selectedRun && (
        <div className="mc-v2-planner-run-detail">
          <div className="mc-v2-ops-row">
            <div>
              <div className="mc-v2-ops-row-title">
                {selectedRun.summary || t("mc.ops.plannerCycle", "Planner cycle")}
              </div>
              <div className="mc-v2-ops-row-subtitle">
                {selectedRun.trigger} · {formatRelativeTime(selectedRun.createdAt)}
              </div>
            </div>
            <span className={`mc-v2-ops-pill status-${selectedRun.status}`}>
              {selectedRun.status}
            </span>
          </div>
          <div className="mc-v2-planner-run-metrics">
            <span>
              {t("zl9.mcops.createdCount", "{count} created", {
                count: selectedRun.createdIssueCount,
              })}
            </span>
            <span>
              {t("zl9.mcops.updatedCount", "{count} updated", {
                count: selectedRun.updatedIssueCount,
              })}
            </span>
            <span>
              {t("zl9.mcops.dispatchedCount", "{count} dispatched", {
                count: selectedRun.dispatchedTaskCount,
              })}
            </span>
          </div>
          <div className="mc-v2-ops-list">
            {runIssues.length === 0 ? (
              <div className="mc-v2-empty" style={{ padding: "8px 0" }}>
                {t("zl9.mcops.noIssueDetails", "No issue details for this planner cycle.")}
              </div>
            ) : (
              runIssues.map((issue) => (
                <button
                  key={issue.id}
                  type="button"
                  className={`mc-v2-ops-row mc-v2-ops-row-btn ${selectedIssueId === issue.id ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedIssueId(issue.id);
                    setDetailPanel({ kind: "issue", issueId: issue.id });
                  }}
                >
                  <div>
                    <div className="mc-v2-ops-row-title">{issue.title}</div>
                    <div className="mc-v2-ops-row-subtitle">
                      {issue.projectId
                        ? t("mc.ops.projectLinked", "Project-linked")
                        : t("mc.ops.goalLinked", "Goal-linked")}
                    </div>
                  </div>
                  <span className={`mc-v2-ops-pill status-${issue.status}`}>{issue.status}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
