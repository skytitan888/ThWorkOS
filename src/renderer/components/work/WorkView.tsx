import { classifyRunOutcome } from "../../../shared/run-outcome";
import { describeOutcomeFollowUp } from "../../../shared/run-outcome-presentation";
import { useEffect, useMemo, useState } from "react";
import { FileText, Repeat, Search } from "lucide-react";
import {
  indexDevicesByNode,
  type AttentionDeviceRef,
  type AttentionTaskContext,
} from "../../../shared/attention";
import type { Task, Workspace } from "../../../shared/types";
import { useAttentionSnapshot } from "../../hooks/useAttentionSnapshot";
import { hasHostMethod } from "../../host/browser-capabilities";
import { formatHomeSessionTime } from "../../utils/home-sessions";
import { getFileName, resolveTaskOutputSummaryFromTask } from "../../utils/task-outputs";
import {
  DEFAULT_WORK_FILTERS,
  actorInitials,
  buildWorkModel,
  originFactLabel,
  workGroupSummary,
  type WorkFilters,
  type WorkOriginFilter,
  type WorkRow,
  type WorkStatusFilter,
} from "../../utils/work-view";
import { WorkResultMarkdown } from "./WorkResultMarkdown";
import "./work-view.css";
import { useI18n } from "../../i18n";

/** Rows shown per project before "Show all". */
const GROUP_PREVIEW_ROWS = 8;
const MAX_OUTPUTS = 6;
const LOCAL_LABEL = navigator.userAgent.includes("Mac") ? "This Mac" : "This computer";

const STATUS_TABS: Array<{ id: WorkStatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "done", label: "Done" },
  { id: "partial", label: "Partly done" },
  { id: "review", label: "Review" },
  { id: "cancelled", label: "Cancelled" },
  { id: "failed", label: "Failed" },
];

const ORIGIN_OPTIONS: Array<{ id: WorkOriginFilter; label: string }> = [
  { id: "any", label: "Anyone" },
  { id: "you", label: "You" },
  { id: "schedule", label: "A schedule" },
  { id: "event", label: "An event" },
  { id: "agent", label: "Another agent" },
  { id: "background", label: "Background work" },
  { id: "api", label: "The API" },
];

interface WorkViewProps {
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  /** Reloads the app's task lists after sessions were archived here. */
  onTasksChanged: () => void | Promise<void>;
  hasMoreTasks?: boolean;
  onLoadMoreTasks?: () => void;
}

function formatDateTime(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Names the queue items use for agents and remote devices, loaded once per visit. */
function useWorkContext(): { context: AttentionTaskContext; workspaces: Workspace[] } {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [agentNames, setAgentNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [devicesByNode, setDevicesByNode] = useState<ReadonlyMap<string, AttentionDeviceRef>>(
    new Map(),
  );

  useEffect(() => {
    let cancelled = false;
    const api = window.electronAPI;
    void api
      .listWorkspaces()
      .then((list) => !cancelled && setWorkspaces(Array.isArray(list) ? list : []))
      .catch(() => undefined);
    void api
      .getAgentRoles(true)
      .then(
        (roles) =>
          !cancelled &&
          setAgentNames(
            new Map(
              (Array.isArray(roles) ? roles : []).map((role) => [
                role.id,
                role.displayName || role.name,
              ]),
            ),
          ),
      )
      .catch(() => undefined);
    if (typeof api.listManagedDevices === "function") {
      void api
        .listManagedDevices()
        .then(
          (result) =>
            !cancelled &&
            setDevicesByNode(
              indexDevicesByNode(
                (result?.devices ?? []).filter((device) => device.role === "remote"),
              ),
            ),
        )
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const context = useMemo(
    () => ({ agentNames, devicesByNode, localLabel: LOCAL_LABEL }),
    [agentNames, devicesByNode],
  );
  return { context, workspaces };
}

/**
 * Work: every session you or your agents started, grouped by project, with repeated runs
 * collapsed. Pick a row to see who owns it, what started it, where it runs, its next
 * decision, outputs and runs.
 */
export function WorkView({
  tasks,
  onOpenTask,
  onTasksChanged,
  hasMoreTasks,
  onLoadMoreTasks,
}: WorkViewProps) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<WorkFilters>(DEFAULT_WORK_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(() => new Set());
  const [archiveConfirmation, setArchiveConfirmation] = useState<string | null>(null);
  const [archivingRowId, setArchivingRowId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<{ rowId: string; message: string } | null>(null);
  const attention = useAttentionSnapshot(true);
  const { context, workspaces } = useWorkContext();
  const now = Date.now();

  const model = useMemo(
    () =>
      buildWorkModel({
        tasks,
        workspaces,
        attention: attention.items,
        context,
        filters,
      }),
    [tasks, workspaces, attention.items, context, filters],
  );

  const visibleGroups = useMemo(
    () =>
      model.groups.map((group) => {
        const expanded = expandedGroups.has(group.id);
        return {
          group,
          expanded,
          rows: expanded ? group.rows : group.rows.slice(0, GROUP_PREVIEW_ROWS),
        };
      }),
    [expandedGroups, model.groups],
  );
  const selectedGroup =
    visibleGroups.find(({ group }) => group.rows.some((row) => row.id === selectedId)) ??
    visibleGroups[0];
  const selected =
    selectedGroup?.rows.find((row) => row.id === selectedId) ?? selectedGroup?.rows[0];
  const archiveMethod = window.electronAPI?.archiveTask;
  const canArchive = hasHostMethod("archiveTask") && typeof archiveMethod === "function";
  const archiveBatch =
    canArchive && selected?.archivableTaskIds.length
      ? JSON.stringify([
          selected.id,
          selected.task.sessionId || selected.task.id,
          selected.archivableTaskIds,
        ])
      : null;
  const confirmArchive = archiveBatch !== null && archiveConfirmation === archiveBatch;

  useEffect(() => {
    setArchiveConfirmation(null);
  }, [archiveBatch]);

  const setFilter = <K extends keyof WorkFilters>(key: K, value: WorkFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const archiveOtherSessions = async (row: WorkRow) => {
    if (!confirmArchive || !archiveMethod || archivingRowId !== null) return;
    setArchivingRowId(row.id);
    setArchiveError(null);
    try {
      const results = await Promise.allSettled(
        row.archivableTaskIds.map(async (taskId) => archiveMethod(taskId)),
      );
      if (results.some((result) => result.status === "rejected")) {
        setArchiveError({
          rowId: row.id,
          message: t("views.work.archivePartial", "Some sessions could not be archived."),
        });
      }
      await onTasksChanged();
    } catch {
      setArchiveError({
        rowId: row.id,
        message: t("views.work.archiveRefreshFailed", "The session list could not be refreshed."),
      });
    } finally {
      setArchiveConfirmation(null);
      setArchivingRowId(null);
    }
  };

  const isFiltered =
    filters.query.trim() !== "" ||
    filters.origin !== "any" ||
    filters.actor !== "anyone" ||
    filters.status !== "all";

  return (
    <main className="main-content calm-view work-view">
      <div className="calm-view-inner work-view-inner">
        <header className="calm-view-header">
          <h1 className="calm-view-title">{t("views.work.title", "Work")}</h1>
          <p className="calm-view-subtitle">
            {t(
              "views.work.subtitle",
              "Everything you and your agents are doing, grouped by project.",
            )}
          </p>
        </header>

        <div className="work-view-toolbar">
          <div
            className="work-view-tabs"
            role="group"
            aria-label={t("views.work.statusAria", "Status")}
          >
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`work-view-tab${filters.status === tab.id ? " active" : ""}`}
                aria-pressed={filters.status === tab.id}
                onClick={() => setFilter("status", tab.id)}
              >
                {t(`views.work.status.${tab.id}`, tab.label)}
                <span className="work-view-tab-count">{model.counts[tab.id]}</span>
              </button>
            ))}
          </div>
          <div className="work-view-filters">
            <label className="work-view-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder={t("views.work.searchPlaceholder", "Search work")}
                aria-label={t("views.work.searchAria", "Search work")}
                value={filters.query}
                onChange={(event) => setFilter("query", event.target.value)}
              />
            </label>
            <label className="work-view-select">
              <span>{t("views.work.startedBy", "Started by")}</span>
              <select
                value={filters.origin}
                onChange={(event) => setFilter("origin", event.target.value as WorkOriginFilter)}
              >
                {ORIGIN_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {t(`views.work.origin.${option.id}`, option.label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="work-view-select">
              <span>{t("views.work.owner", "Owner")}</span>
              <select
                value={filters.actor}
                onChange={(event) => setFilter("actor", event.target.value)}
              >
                <option value="anyone">{t("views.work.everyone", "Everyone")}</option>
                {model.actors.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="work-view-body">
          <div className="work-view-list">
            {model.groups.length === 0 && (
              <p className="work-view-empty">
                {isFiltered
                  ? t("views.work.emptyFiltered", "No work matches these filters.")
                  : t(
                      "views.work.empty",
                      "Nothing here yet. Sessions you or your agents start show up here.",
                    )}
              </p>
            )}
            {visibleGroups.map(({ group, expanded, rows }) => {
              const canExpand = group.rows.length > GROUP_PREVIEW_ROWS;
              return (
                <section key={group.id} className="work-view-group" aria-label={group.label}>
                  <div className="work-view-group-header">
                    <h2>{group.label}</h2>
                    <span>{workGroupSummary(group)}</span>
                    {canExpand && (
                      <button
                        type="button"
                        className="work-view-more"
                        aria-expanded={expanded}
                        aria-label={
                          expanded
                            ? t("views.work.fewerSessions", "Show fewer sessions in {group}", {
                                group: group.label,
                              })
                            : t("views.work.allSessions", "Show all {count} sessions in {group}", {
                                count: group.rows.length,
                                group: group.label,
                              })
                        }
                        onClick={() =>
                          setExpandedGroups((current) => {
                            const next = new Set(current);
                            if (expanded) next.delete(group.id);
                            else next.add(group.id);
                            return next;
                          })
                        }
                      >
                        {expanded
                          ? t("views.work.showFewer", "Show fewer")
                          : t("views.work.showAll", "Show all {count}", {
                              count: group.rows.length,
                            })}
                      </button>
                    )}
                  </div>
                  <ul className="work-view-rows">
                    {rows.map((row) => (
                      <li key={row.id}>
                        <button
                          type="button"
                          className={`work-view-row${selected?.id === row.id ? " selected" : ""}`}
                          aria-pressed={selected?.id === row.id}
                          onClick={() => setSelectedId(row.id)}
                        >
                          <span className={`work-view-status status-${row.status}`}>
                            {row.statusLabel}
                          </span>
                          <span className="work-view-row-title">
                            <span>{row.title}</span>
                            {row.runs.length > 1 && (
                              <span
                                className="work-view-runs"
                                title={t("views.work.runsTitle", "Repeated runs of this work")}
                              >
                                <Repeat size={11} aria-hidden="true" />
                                {t("views.work.runs", "{count} runs", { count: row.runs.length })}
                              </span>
                            )}
                          </span>
                          <span className="work-view-actor">
                            <span
                              className={`work-view-avatar actor-${row.actor.kind}`}
                              aria-hidden="true"
                            >
                              {actorInitials(row.actor.name)}
                            </span>
                            {row.actor.name}
                          </span>
                          {row.origin.kind !== "you" && (
                            <span className="work-view-chip">{row.origin.label}</span>
                          )}
                          {row.place.kind === "remote" && (
                            <span className="work-view-chip">{row.place.label}</span>
                          )}
                          <span className="work-view-time">
                            {formatHomeSessionTime(row.at, now)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {hasMoreTasks && onLoadMoreTasks && (
              <button type="button" className="work-view-more" onClick={onLoadMoreTasks}>
                {t("views.work.loadOlder", "Load older sessions")}
              </button>
            )}
          </div>

          {selected && (
            <WorkDetail
              row={selected}
              projectLabel={selectedGroup.group.label}
              now={now}
              confirmArchive={confirmArchive}
              archiveCount={canArchive ? selected.archivableTaskIds.length : 0}
              archivePending={archivingRowId !== null}
              archiveError={archiveError?.rowId === selected.id ? archiveError.message : null}
              onOpenTask={onOpenTask}
              onAskArchive={() => setArchiveConfirmation(archiveBatch)}
              onCancelArchive={() => setArchiveConfirmation(null)}
              onArchive={() => void archiveOtherSessions(selected)}
            />
          )}
        </div>
      </div>
    </main>
  );
}

interface WorkDetailProps {
  row: WorkRow;
  projectLabel: string;
  now: number;
  confirmArchive: boolean;
  archiveCount: number;
  archivePending: boolean;
  archiveError: string | null;
  onOpenTask: (taskId: string) => void;
  onAskArchive: () => void;
  onCancelArchive: () => void;
  onArchive: () => void;
}

function WorkDetail({
  row,
  projectLabel,
  now,
  confirmArchive,
  archiveCount,
  archivePending,
  archiveError,
  onOpenTask,
  onAskArchive,
  onCancelArchive,
  onArchive,
}: WorkDetailProps) {
  const { t } = useI18n();
  const task = row.task;
  const outputs = resolveTaskOutputSummaryFromTask(task);
  const outputPaths = outputs ? [...new Set(outputs.created)].slice(0, MAX_OUTPUTS) : [];
  const result = (task.resultSummary || task.semanticSummary || "").trim();
  const outcome = classifyRunOutcome(task);
  const guidance = outcome.exitCode !== null ? describeOutcomeFollowUp(task, outcome) : "";
  const otherSessions =
    archiveCount === 1
      ? t("views.work.otherSessionsOne", "1 other session")
      : t("views.work.otherSessionsMany", "{count} other sessions", { count: archiveCount });

  return (
    <aside className="work-view-detail" aria-label={t("views.work.selectedAria", "Selected work")}>
      <div className="work-view-detail-head">
        <span className={`work-view-status status-${row.status}`}>{row.statusLabel}</span>
        <h2>{row.title}</h2>
        <span className="work-view-detail-project">{projectLabel}</span>
      </div>

      {guidance && (
        <div className="work-view-decision">
          <span className="work-view-decision-label">Next step</span>
          <p>{guidance}</p>
          <button type="button" onClick={() => onOpenTask(task.id)}>
            Review session
          </button>
        </div>
      )}
      {row.decision && (
        <div className="work-view-decision">
          <span className="work-view-decision-label">
            {t("views.work.nextDecision", "Next decision")}
          </span>
          <p>{row.decision.title}</p>
          <button type="button" onClick={() => onOpenTask(task.id)}>
            {t("views.work.decide", "Decide in the session")}
          </button>
        </div>
      )}

      <dl className="work-view-facts">
        <div>
          <dt>{t("views.work.owner", "Owner")}</dt>
          <dd>{row.actor.name}</dd>
        </div>
        <div>
          <dt>{t("views.work.startedBy", "Started by")}</dt>
          <dd>{originFactLabel(row.origin)}</dd>
        </div>
        <div>
          <dt>{t("views.work.runsOn", "Runs on")}</dt>
          <dd>{row.place.label}</dd>
        </div>
        <div>
          <dt>{t("views.work.lastActivity", "Last activity")}</dt>
          <dd>{formatDateTime(row.at)}</dd>
        </div>
      </dl>

      {result && (
        <section className="work-view-section">
          <h3>{t("views.work.result", "Result")}</h3>
          <WorkResultMarkdown className="work-view-result" text={result} />
        </section>
      )}

      {outputPaths.length > 0 && (
        <section className="work-view-section">
          <h3>{t("views.work.outputs", "Outputs")}</h3>
          <ul className="work-view-outputs">
            {outputPaths.map((path) => (
              <li key={path} title={path}>
                <FileText size={14} aria-hidden="true" />
                {getFileName(path)}
              </li>
            ))}
          </ul>
          {outputs && outputs.outputCount > outputPaths.length && (
            <span className="work-view-note">
              {t("views.work.more", "{count} more", {
                count: outputs.outputCount - outputPaths.length,
              })}
            </span>
          )}
        </section>
      )}

      {row.runs.length > 1 && (
        <section className="work-view-section">
          <h3>{t("views.work.runs", "{count} runs", { count: row.runs.length })}</h3>
          <ul className="work-view-run-list">
            {row.runs.map((run) => (
              <li key={run.task.id}>
                <button type="button" onClick={() => onOpenTask(run.task.id)}>
                  <span className={`work-view-status status-${run.status}`}>{run.statusLabel}</span>
                  <span className="work-view-run-time">{formatHomeSessionTime(run.at, now)}</span>
                  {run.task.id === task.id && (
                    <span className="work-view-note">{t("views.work.shown", "Shown")}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {archiveError && (
        <p className="work-view-error" role="alert">
          {archiveError}
        </p>
      )}
      <div className="work-view-actions">
        <button type="button" className="primary" onClick={() => onOpenTask(task.id)}>
          {t("views.work.openSession", "Open session")}
        </button>
        {archiveCount > 0 && !confirmArchive && (
          <button type="button" disabled={archivePending} onClick={onAskArchive}>
            {t("views.work.archiveOther", "Archive {sessions}", { sessions: otherSessions })}
          </button>
        )}
        {archiveCount > 0 && confirmArchive && (
          <span className="work-view-confirm">
            <span>
              {t("views.work.archiveConfirm", "Keep the shown session and archive {sessions}?", {
                sessions: otherSessions,
              })}
            </span>
            <button type="button" className="danger" disabled={archivePending} onClick={onArchive}>
              {archivePending
                ? t("views.work.archiving", "Archiving…")
                : t("views.work.archiveWord", "Archive")}
            </button>
            <button type="button" disabled={archivePending} onClick={onCancelArchive}>
              {t("views.work.cancel", "Cancel")}
            </button>
          </span>
        )}
      </div>
    </aside>
  );
}
