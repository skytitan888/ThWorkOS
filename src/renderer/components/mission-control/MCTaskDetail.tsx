import { MissionBoardWorkflowEvidence } from "./MissionBoardWorkflow";
import { hasHostMethod } from "../../host/browser-capabilities";
import { tr, useI18n } from "../../i18n";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Calendar, PackageOpen, Tag, X, Zap } from "lucide-react";
import { ActivityFeed } from "../ActivityFeed";
import { MentionInput } from "../MentionInput";
import { MentionList } from "../MentionList";
import { BOARD_COLUMNS, TASK_PRIORITY_OPTIONS, missionTaskStatus } from "./useMissionControlData";
import type { MissionControlData } from "./useMissionControlData";
import type {
  EvidenceRef,
  TaskLearningProgress,
  UnifiedRecallResult,
  UnifiedRecallSourceType,
} from "../../../shared/types";

interface MCTaskDetailProps {
  onOpenTask?: (id: string) => void;
  data: MissionControlData;
  taskId: string;
}

const UNIFIED_RECALL_SOURCES: Array<{
  value: UnifiedRecallSourceType;
  key: string;
  label: string;
}> = [
  { value: "task", key: "mc.taskdetail.srcTask", label: "Tasks" },
  { value: "message", key: "mc.taskdetail.srcMessage", label: "Messages" },
  { value: "conversation", key: "mc.taskdetail.srcConversation", label: "Conversation" },
  { value: "file", key: "mc.taskdetail.srcFile", label: "Files" },
  { value: "workspace_note", key: "mc.taskdetail.srcWorkspaceNote", label: "Workspace notes" },
  { value: "memory", key: "mc.taskdetail.srcMemory", label: "Memory" },
  { value: "screen_context", key: "mc.taskdetail.srcScreenContext", label: "Screen context" },
  { value: "knowledge_graph", key: "mc.taskdetail.srcKnowledgeGraph", label: "Knowledge graph" },
];

const ESTIMATE_OPTIONS = [
  { value: "", key: "mc.taskdetail.estNone", label: "No estimate" },
  { value: "15", key: "mc.taskdetail.est15", label: "15 min" },
  { value: "30", key: "mc.taskdetail.est30", label: "30 min" },
  { value: "60", key: "mc.taskdetail.est1h", label: "1 hour" },
  { value: "120", key: "mc.taskdetail.est2h", label: "2 hours" },
  { value: "240", key: "mc.taskdetail.est4h", label: "4 hours" },
  { value: "480", key: "mc.taskdetail.est1d", label: "1 day" },
  { value: "960", key: "mc.taskdetail.est2d", label: "2 days" },
  { value: "2400", key: "mc.taskdetail.est1w", label: "1 week" },
];

function statusTone(status: string): string {
  return `status-${status.replace(/[^a-z0-9_-]/gi, "-")}`;
}

function renderEvidenceLabel(ref: EvidenceRef): string {
  const prefix =
    ref.sourceType === "file"
      ? tr("mc.taskdetail.evFile", "File")
      : ref.sourceType === "url"
        ? tr("mc.taskdetail.evLink", "Link")
        : ref.sourceType === "screen_context"
          ? tr("mc.taskdetail.evScreenContext", "Screen context")
          : tr("mc.taskdetail.evEvidence", "Evidence");
  return ref.snippet ? `${prefix}: ${ref.snippet}` : `${prefix}: ${ref.sourceUrlOrPath}`;
}

export function MCTaskDetail({ data, taskId, onOpenTask }: MCTaskDetailProps) {
  const {
    tasks,
    agents,
    taskLabels,
    selectedWorkspaceId,
    handleAssignTask,
    handleMoveTask,
    handleSetTaskPriority,
    handleSetTaskDueDate,
    handleSetTaskEstimate,
    handleAddTaskLabel,
    handleRemoveTaskLabel,
    handleTriggerHeartbeat,
    getMissionColumnForTask,
    getTaskLabels,
    getTaskAttentionReason,
    getTaskNextMissionColumn,
    getTaskDueInfo,
    getTaskPriorityMeta,
    getAgentStatus,
    formatTaskEstimate,
    isTaskStale,
    isTaskTerminal,
    commentText,
    setCommentText,
    postingComment,
    handlePostComment,
    formatRelativeTime,
    agentContext,
    isAllWorkspacesSelected,
    getWorkspaceName,
  } = data;

  const { t } = useI18n();

  const task = tasks.find((item) => item.id === taskId);
  const [learningProgress, setLearningProgress] = useState<TaskLearningProgress[]>([]);
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningError, setLearningError] = useState<string | null>(null);
  const [recallQuery, setRecallQuery] = useState("");
  const [recallSource, setRecallSource] = useState<UnifiedRecallSourceType | "">("");
  const [recallResults, setRecallResults] = useState<UnifiedRecallResult[]>([]);
  const [recallLoading, setRecallLoading] = useState(false);
  const [recallError, setRecallError] = useState<string | null>(null);
  const [labelToAdd, setLabelToAdd] = useState("");
  const [handoffExporting, setHandoffExporting] = useState(false);
  const [handoffStatus, setHandoffStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const taskWorkspaceId = task?.workspaceId || selectedWorkspaceId || undefined;

  const handleExportHandoff = useCallback(async () => {
    if (!task?.id || !window.electronAPI?.exportSessionHandoff) return;
    setHandoffExporting(true);
    setHandoffStatus(null);
    try {
      const result = await window.electronAPI.exportSessionHandoff({ taskId: task.id });
      const files =
        result.artifactsCopied === 1
          ? t("mc.taskdetail.handoffOneFile", "1 file")
          : t("mc.taskdetail.handoffFiles", "{count} files", { count: result.artifactsCopied });
      const notes =
        result.warnings.length > 0
          ? t("mc.taskdetail.handoffNotes", ", {count} note(s) inside", {
              count: result.warnings.length,
            })
          : "";
      setHandoffStatus({
        ok: true,
        text: t("mc.taskdetail.handoffSaved", "Handoff saved to {dir} ({files}{notes}).", {
          dir: result.packageDir,
          files,
          notes,
        }),
      });
    } catch (error) {
      setHandoffStatus({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : t("mc.taskdetail.handoffFail", "Could not export the handoff."),
      });
    } finally {
      setHandoffExporting(false);
    }
  }, [task?.id]);

  const loadLearningProgress = useCallback(async () => {
    if (!task?.id || !window.electronAPI?.getTaskLearningProgress) return;
    setLearningLoading(true);
    try {
      const progress = await window.electronAPI.getTaskLearningProgress(task.id);
      setLearningProgress(progress || []);
      setLearningError(null);
    } catch (error) {
      console.error("Failed to load task learning progress:", error);
      setLearningError(t("mc.taskdetail.learningLoadFail", "Unable to load learning progress."));
    } finally {
      setLearningLoading(false);
    }
  }, [task?.id]);

  const loadRecall = useCallback(async () => {
    if (!window.electronAPI?.queryUnifiedRecall) return;
    const query = recallQuery.trim();
    if (!query) {
      setRecallResults([]);
      setRecallError(null);
      return;
    }

    setRecallLoading(true);
    try {
      const response = await window.electronAPI.queryUnifiedRecall({
        workspaceId: taskWorkspaceId,
        query,
        limit: 12,
        ...(recallSource ? { sourceTypes: [recallSource] } : {}),
      });
      setRecallResults(response.results || []);
      setRecallError(null);
    } catch (error) {
      console.error("Failed to query unified recall:", error);
      setRecallError(t("mc.taskdetail.recallFail", "Unable to search ThWork memory."));
    } finally {
      setRecallLoading(false);
    }
  }, [recallQuery, recallSource, taskWorkspaceId]);

  useEffect(() => {
    void loadLearningProgress();
  }, [loadLearningProgress]);

  useEffect(() => {
    setLabelToAdd("");
  }, [taskId]);

  useEffect(() => {
    if (!window.electronAPI?.onTaskLearningEvent || !task?.id) return;

    const unsubscribe = window.electronAPI.onTaskLearningEvent((event) => {
      if (event.taskId !== task.id) return;
      setLearningProgress((prev) => {
        const withoutEvent = prev.filter((item) => item.id !== event.id);
        return [event, ...withoutEvent].sort((a, b) => b.completedAt - a.completedAt);
      });
      setLearningError(null);
    });

    return unsubscribe;
  }, [task?.id]);

  if (!task) return <div className="mc-v2-empty">{agentContext.getUiCopy("mcTaskEmpty")}</div>;

  const visibleLearningProgress = [...learningProgress].sort(
    (a, b) => b.completedAt - a.completedAt,
  );
  const workflow = task.agentConfig?.missionBoardWorkflow;
  const assignedAgent = task.assignedAgentRoleId
    ? agents.find((agent) => agent.id === task.assignedAgentRoleId) || null
    : null;
  const currentLabels = getTaskLabels(task);
  const availableLabels = taskLabels.filter((label) => !task.labels?.includes(label.id));
  const attentionReason = getTaskAttentionReason(task);
  const dueInfo = getTaskDueInfo(task);
  const priority = getTaskPriorityMeta(task.priority);
  const estimate = formatTaskEstimate(task.estimatedMinutes);
  const stale = isTaskStale(task);
  const terminal = isTaskTerminal(task);
  const result = missionTaskStatus(task);
  const nextMissionColumn = getTaskNextMissionColumn(task);
  const nextMissionColumnMeta = BOARD_COLUMNS.find((column) => column.id === nextMissionColumn);
  const nextMissionLabel = nextMissionColumnMeta
    ? t(nextMissionColumnMeta.i18nKey, nextMissionColumnMeta.label)
    : t("mc.taskdetail.done", "Done");
  const ownerStatus = assignedAgent ? getAgentStatus(assignedAgent.id) : "offline";

  return (
    <>
      <div>
        <div className="mc-v2-task-detail-title">
          <h3>{task.title}</h3>
          {isAllWorkspacesSelected && (
            <span className="mc-v2-workspace-tag">{getWorkspaceName(task.workspaceId)}</span>
          )}
          <span className={`mc-v2-status-pill status-${result.tone}`}>{result.label}</span>
        </div>
        <div className="mc-v2-detail-updated">
          {agentContext.getUiCopy("mcTaskUpdatedAt", { time: formatRelativeTime(task.updatedAt) })}
        </div>
        {attentionReason && <div className="mc-v2-task-reason">{attentionReason}</div>}
      </div>

      {workflow && hasHostMethod("getMissionBoardWorkflow") && (
        <MissionBoardWorkflowEvidence
          task={task}
          key={task.id}
          reviewerName={agents.find(({ id }) => id === workflow.reviewerRoleId)?.displayName}
          onOpenTask={onOpenTask}
        />
      )}

      <div className="mc-v2-task-action-row">
        {!workflow && assignedAgent && !terminal && (
          <button
            className="mc-v2-task-primary-action"
            onClick={() => handleTriggerHeartbeat(assignedAgent.id)}
          >
            <Zap size={14} />
            {t("mc.taskdetail.wakeOwner", "Wake owner")}
          </button>
        )}
        {!workflow && !terminal && getMissionColumnForTask(task) !== "done" && (
          <button
            className="mc-v2-task-primary-action"
            onClick={() => handleMoveTask(task.id, nextMissionColumn)}
          >
            <ArrowRight size={14} />
            {t("mc.taskdetail.moveTo", "Move to {col}", { col: nextMissionLabel })}
          </button>
        )}
        {!terminal && (
          <button
            className="mc-v2-task-primary-action"
            onClick={() => {
              const dueDate = new Date();
              dueDate.setHours(23, 59, 59, 999);
              handleSetTaskDueDate(task.id, dueDate.getTime());
            }}
          >
            <Calendar size={14} />
            {t("mc.taskdetail.dueToday", "Due today")}
          </button>
        )}
        <button
          className="mc-v2-task-primary-action"
          onClick={() => void handleExportHandoff()}
          disabled={handoffExporting}
          title={t(
            "mc.taskdetail.handoffTitle",
            "Save the goal, decisions, pending approvals and verified files as a handoff package",
          )}
        >
          <PackageOpen size={14} />
          {handoffExporting
            ? t("mc.taskdetail.handoffExporting", "Exporting…")
            : t("mc.taskdetail.handoffExport", "Export handoff")}
        </button>
      </div>
      {handoffStatus && (
        <div
          className={`mc-v2-task-handoff-status${handoffStatus.ok ? "" : " is-error"}`}
          role="status"
        >
          {handoffStatus.text}
        </div>
      )}

      <div className="mc-v2-task-summary-grid">
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumOwner", "Owner")}</span>
          <strong>
            {assignedAgent
              ? assignedAgent.displayName
              : t("mc.taskdetail.unassigned", "Unassigned")}
          </strong>
          {assignedAgent && (
            <small className={`mc-v2-summary-status ${ownerStatus}`}>{ownerStatus}</small>
          )}
        </div>
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumPriority", "Priority")}</span>
          <strong>{t(priority.i18nKey, priority.label)}</strong>
        </div>
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumDue", "Due")}</span>
          <strong>{dueInfo?.label || t("mc.taskdetail.notSet", "Not set")}</strong>
        </div>
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumEstimate", "Estimate")}</span>
          <strong>{estimate || t("mc.taskdetail.notSet", "Not set")}</strong>
        </div>
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumHealth", "Health")}</span>
          <strong>
            {stale
              ? t("mc.taskdetail.healthStale", "Stale")
              : terminal
                ? t("mc.taskdetail.healthClosed", "Closed")
                : t("mc.taskdetail.healthActive", "Active")}
          </strong>
        </div>
        <div className="mc-v2-task-summary-item">
          <span>{t("mc.taskdetail.sumLabels", "Labels")}</span>
          <strong>
            {currentLabels.length > 0 ? currentLabels.length : t("mc.taskdetail.none", "None")}
          </strong>
        </div>
      </div>

      <div className="mc-v2-detail-meta mc-v2-detail-meta-wide">
        <label>
          {agentContext.getUiCopy("mcTaskAssigneeLabel")}
          <select
            value={task.assignedAgentRoleId || ""}
            disabled={Boolean(workflow)}
            onChange={(e) => handleAssignTask(task.id, e.target.value || null)}
          >
            <option value="">{agentContext.getUiCopy("mcTaskUnassigned")}</option>
            {agents
              .filter((agent) => agent.isActive)
              .map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.displayName}
                </option>
              ))}
          </select>
        </label>
        <label>
          {agentContext.getUiCopy("mcTaskStageLabel")}
          <select
            value={getMissionColumnForTask(task)}
            disabled={Boolean(workflow)}
            onChange={(e) => handleMoveTask(task.id, e.target.value)}
          >
            {BOARD_COLUMNS.map((column) => (
              <option key={column.id} value={column.id}>
                {t(column.i18nKey, column.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("mc.taskdetail.selPriority", "Priority")}
          <select
            value={String(task.priority ?? 0)}
            onChange={(e) => handleSetTaskPriority(task.id, Number(e.target.value))}
          >
            {TASK_PRIORITY_OPTIONS.map((option) => (
              <option key={option.value} value={String(option.value)}>
                {t(option.i18nKey, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("mc.taskdetail.selEstimate", "Estimate")}
          <select
            value={task.estimatedMinutes ? String(task.estimatedMinutes) : ""}
            onChange={(e) =>
              handleSetTaskEstimate(task.id, e.target.value ? Number(e.target.value) : null)
            }
          >
            {ESTIMATE_OPTIONS.map((option) => (
              <option key={option.key} value={option.value}>
                {t(option.key, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("mc.taskdetail.dueDate", "Due date")}
          <input
            type="date"
            value={task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ""}
            onChange={(e) => {
              if (!e.target.value) {
                handleSetTaskDueDate(task.id, null);
                return;
              }
              const dueDate = new Date(e.target.value);
              dueDate.setHours(23, 59, 59, 999);
              handleSetTaskDueDate(task.id, dueDate.getTime());
            }}
          />
        </label>
        <label className="mc-v2-detail-label-manager">
          <span>
            <Tag size={12} />
            {t("mc.taskdetail.selLabels", "Labels")}
          </span>
          <div className="mc-v2-detail-label-controls">
            <select value={labelToAdd} onChange={(e) => setLabelToAdd(e.target.value)}>
              <option value="">{t("mc.taskdetail.addLabel", "Add label")}</option>
              {availableLabels.map((label) => (
                <option key={label.id} value={label.id}>
                  {label.name}
                </option>
              ))}
            </select>
            <button
              className="mc-v2-task-secondary-btn"
              onClick={() => {
                if (!labelToAdd) return;
                handleAddTaskLabel(task.id, labelToAdd);
                setLabelToAdd("");
              }}
              disabled={!labelToAdd}
            >
              {t("mc.taskdetail.add", "Add")}
            </button>
          </div>
        </label>
      </div>

      <div className="mc-v2-detail-section">
        <div className="mc-v2-section-header">
          <h4>{t("mc.taskdetail.taskControls", "Task controls")}</h4>
          <span className="mc-v2-section-hint">
            {t(
              "mc.taskdetail.taskControlsHint",
              "Move it forward without leaving the detail panel.",
            )}
          </span>
        </div>
        <div className="mc-v2-label-list">
          {currentLabels.length === 0 ? (
            <span className="mc-v2-empty-inline">
              {t("mc.taskdetail.noLabelsYet", "No labels yet.")}
            </span>
          ) : (
            currentLabels.map((label) => (
              <span
                key={label.id}
                className="mc-v2-label-pill"
                style={{
                  backgroundColor: `${label.color}22`,
                  borderColor: `${label.color}44`,
                  color: label.color,
                }}
              >
                {label.name}
                <button
                  className="mc-v2-label-remove"
                  onClick={() => handleRemoveTaskLabel(task.id, label.id)}
                  title={t("mc.taskdetail.removeLabel", "Remove {name}", { name: label.name })}
                >
                  <X size={10} />
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="mc-v2-detail-section mc-v2-detail-section-brief">
        <h4 className="mc-v2-detail-brief-title">{agentContext.getUiCopy("mcTaskBriefTitle")}</h4>
        <div className="mc-v2-detail-brief-scroll">
          <p className="mc-v2-detail-brief">{task.prompt}</p>
        </div>
      </div>

      <div className="mc-v2-detail-section mc-v2-learning-section">
        <div className="mc-v2-section-header">
          <h4>{t("mc.taskdetail.learnedTitle", "What ThWork learned")}</h4>
          <span className="mc-v2-section-hint">
            {t(
              "mc.taskdetail.learnedHint",
              "Memory, playbook, and skill promotion are tracked here after every task.",
            )}
          </span>
        </div>
        {learningLoading && learningProgress.length === 0 ? (
          <div className="mc-v2-empty">
            {t("mc.taskdetail.learningLoading", "Loading task learning progress...")}
          </div>
        ) : learningError ? (
          <div className="mc-v2-error">{learningError}</div>
        ) : visibleLearningProgress.length > 0 ? (
          <div className="mc-v2-learning-list">
            {visibleLearningProgress.map((progress) => (
              <article key={progress.id} className="mc-v2-learning-card">
                <div className="mc-v2-learning-card-header">
                  <div>
                    <div className="mc-v2-learning-outcome">
                      <span className={`mc-v2-status-pill ${statusTone(progress.outcome)}`}>
                        {progress.outcome.replace("_", " ")}
                      </span>
                      <span className="mc-v2-learning-time">
                        {formatRelativeTime(progress.completedAt)}
                      </span>
                    </div>
                    <h5>{progress.summary}</h5>
                  </div>
                  <div className="mc-v2-learning-next">
                    <span>{t("mc.taskdetail.next", "Next")}</span>
                    <strong>
                      {progress.nextAction ||
                        t("mc.taskdetail.noFollowUp", "No follow-up required")}
                    </strong>
                  </div>
                </div>

                <div className="mc-v2-learning-steps">
                  {progress.steps.map((step) => (
                    <section
                      key={`${progress.id}:${step.stage}`}
                      className={`mc-v2-learning-step mc-v2-learning-step-${step.status}`}
                    >
                      <div className="mc-v2-learning-step-header">
                        <strong>{step.title}</strong>
                        <span className={`mc-v2-status-pill ${statusTone(step.status)}`}>
                          {step.status}
                        </span>
                      </div>
                      <p>{step.summary}</p>
                      {step.relatedIds && (
                        <div className="mc-v2-learning-related">
                          {step.relatedIds.memoryId && (
                            <span>
                              {t("mc.taskdetail.relMemory", "Memory: {id}", {
                                id: step.relatedIds.memoryId,
                              })}
                            </span>
                          )}
                          {step.relatedIds.proposalId && (
                            <span>
                              {t("mc.taskdetail.relProposal", "Proposal: {id}", {
                                id: step.relatedIds.proposalId,
                              })}
                            </span>
                          )}
                          {step.relatedIds.skillId && (
                            <span>
                              {t("mc.taskdetail.relSkill", "Skill: {id}", {
                                id: step.relatedIds.skillId,
                              })}
                            </span>
                          )}
                        </div>
                      )}
                      {step.evidenceRefs.length > 0 && (
                        <ul className="mc-v2-learning-evidence">
                          {step.evidenceRefs.map((ref) => (
                            <li key={ref.evidenceId}>
                              <span className="mc-v2-learning-evidence-source">
                                {ref.sourceType}
                              </span>
                              <span>{renderEvidenceLabel(ref)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mc-v2-empty">
            {t(
              "mc.taskdetail.noLearningYet",
              "No learning progress has been recorded for this task yet.",
            )}
          </div>
        )}
      </div>

      <div className="mc-v2-detail-section mc-v2-recall-section">
        <div className="mc-v2-section-header">
          <h4>{t("mc.taskdetail.searchEverything", "Search everything")}</h4>
          <span className="mc-v2-section-hint">
            {t(
              "mc.taskdetail.searchEverythingHint",
              "Tasks, messages, files, workspace notes, memory, screen context, and knowledge graph.",
            )}
          </span>
        </div>
        <form
          className="mc-v2-recall-search"
          onSubmit={(event) => {
            event.preventDefault();
            void loadRecall();
          }}
        >
          <input
            type="search"
            className="mc-v2-recall-input"
            placeholder={t(
              "mc.taskdetail.recallPlaceholder",
              "Search ThWork memory, tasks, messages, and files",
            )}
            value={recallQuery}
            onChange={(e) => setRecallQuery(e.target.value)}
          />
          <select
            className="mc-v2-recall-source"
            value={recallSource}
            onChange={(e) => setRecallSource(e.target.value as UnifiedRecallSourceType | "")}
          >
            <option value="">{t("mc.taskdetail.allSources", "All sources")}</option>
            {UNIFIED_RECALL_SOURCES.map((source) => (
              <option key={source.value} value={source.value}>
                {t(source.key, source.label)}
              </option>
            ))}
          </select>
          <button type="submit" className="mc-v2-recall-submit" disabled={recallLoading}>
            {recallLoading
              ? t("mc.taskdetail.searching", "Searching...")
              : t("mc.taskdetail.search", "Search")}
          </button>
        </form>
        {recallError && <div className="mc-v2-error">{recallError}</div>}
        {recallResults.length > 0 ? (
          <div className="mc-v2-recall-results">
            {recallResults.map((result) => (
              <article
                key={`${result.sourceType}:${result.objectId}`}
                className="mc-v2-recall-result"
              >
                <div className="mc-v2-recall-result-header">
                  <div>
                    <strong>{result.title || result.sourceLabel || result.sourceType}</strong>
                    <div className="mc-v2-recall-result-meta">
                      <span>{result.sourceLabel || result.sourceType}</span>
                      <span>{formatRelativeTime(result.timestamp)}</span>
                      {typeof result.rank === "number" && (
                        <span>
                          {t("mc.taskdetail.rank", "Rank {rank}", {
                            rank: result.rank.toFixed(2),
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="mc-v2-status-pill status-info">{result.sourceType}</span>
                </div>
                <p>{result.snippet}</p>
                {result.workspaceId && (
                  <div className="mc-v2-recall-result-foot">
                    {t("mc.taskdetail.workspaceOf", "Workspace: {name}", {
                      name: getWorkspaceName(result.workspaceId),
                    })}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="mc-v2-empty">
            {recallLoading
              ? t("mc.taskdetail.searchingMemory", "Searching ThWork memory...")
              : t(
                  "mc.taskdetail.searchEmptyHint",
                  "Search everything to pull a single unified result list across tasks, messages, files, notes, memory, screen context, and the knowledge graph.",
                )}
          </div>
        )}
      </div>

      <div className="mc-v2-detail-section">
        <h4>{agentContext.getUiCopy("mcTaskUpdatesTitle")}</h4>
        {taskWorkspaceId && (
          <ActivityFeed
            workspaceId={taskWorkspaceId}
            taskId={task.id}
            compact
            maxItems={20}
            showFilters={false}
          />
        )}
        <div className="mc-v2-comment-box">
          <textarea
            placeholder={agentContext.getUiCopy("mcTaskUpdatePlaceholder")}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            rows={3}
          />
          <button
            className="mc-v2-comment-submit"
            onClick={handlePostComment}
            disabled={postingComment || commentText.trim().length === 0}
          >
            {postingComment
              ? agentContext.getUiCopy("mcTaskPosting")
              : agentContext.getUiCopy("mcTaskPostUpdate")}
          </button>
        </div>
      </div>

      <div className="mc-v2-detail-section">
        <h4>{agentContext.getUiCopy("mcTaskMentionsTitle")}</h4>
        {taskWorkspaceId && (
          <>
            <MentionInput
              workspaceId={taskWorkspaceId}
              taskId={task.id}
              placeholder={agentContext.getUiCopy("mcTaskMentionPlaceholder")}
            />
            <MentionList workspaceId={taskWorkspaceId} taskId={task.id} />
          </>
        )}
      </div>
    </>
  );
}
