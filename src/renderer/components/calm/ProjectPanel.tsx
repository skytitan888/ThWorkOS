import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FileText, FolderOpen, ListChecks, Plus, Trash2 } from "lucide-react";
import { isTempWorkspaceId, type Workspace } from "../../../shared/types";
import {
  PROJECT_CONSTRAINTS_MAX,
  PROJECT_GOAL_MAX,
  PROJECT_MAX_TASKS,
  PROJECT_NAME_MAX,
  PROJECT_TASK_TEXT_MAX,
  PROJECT_TASK_TITLE_MAX,
  type WorkspaceProjectOverview,
  type WorkspaceProjectPhase,
  type WorkspaceProjectPlan,
  type WorkspaceProjectTaskState,
  type WorkspaceProjectTaskView,
} from "../../../shared/workspace-project";
import {
  PROJECT_MATCH_MAX,
  PROJECT_PATH_MAX,
  PROJECT_SOURCE_MAX,
  projectDeliveryDescription,
  projectDeliverySchema,
  type ProjectRevision,
} from "../../../shared/project-delivery";
import { ProjectRevisionReview } from "./ProjectRevisionReview";
import {
  addPlanTask,
  canAddTask,
  draftFromPlan,
  isPlanDraftChanged,
  planDraftProblem,
  planSaveRequest,
  removePlanTask,
  togglePlanDependency,
  updatePlanTask,
  type PlanDraft,
} from "./project-plan-draft";
import "./project-panel.css";
import { tr, useI18n } from "../../i18n";

/** How often the screen re-reads a running project, on top of task events. */
const RUNNING_REFRESH_MS = 2_000;
const EVENT_REFRESH_DEBOUNCE_MS = 300;

const PHASE_LABELS: Record<WorkspaceProjectPhase, string> = {
  planning: "Planning",
  needs_you: "Needs you",
  working: "Working",
  blocked: "Blocked",
  ready_for_review: "Ready for review",
  stopped: "Stopped",
};

const STATE_LABELS: Record<WorkspaceProjectTaskState, string> = {
  waiting: "Waiting",
  queued: "Queued",
  working: "Working",
  needs_you: "Needs you",
  done: "Done",
  failed: "Failed",
  blocked: "Blocked",
  cancelled: "Stopped",
};

/** One status pill colour per meaning, shared by phases and task states. */
function toneFor(value: WorkspaceProjectPhase | WorkspaceProjectTaskState): string {
  switch (value) {
    case "needs_you":
      return "needs";
    case "working":
      return "running";
    case "done":
    case "ready_for_review":
      return "done";
    case "failed":
    case "blocked":
      return "failed";
    default:
      return "idle";
  }
}

function errorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  // IPC errors arrive as "Error invoking remote method '…': Error: <message>".
  const cleaned = message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, "");
  return cleaned.trim() || fallback;
}

/** A due date picked as a calendar day means the end of that day, in local time. */
function dueAtFromDateInput(value: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    23,
    59,
    59,
    999,
  ).getTime();
}

function formatDue(dueAt: number | undefined): string | null {
  if (!dueAt) return null;
  return tr("zl5.projectpanel.due", "Due {date}", {
    date: new Date(dueAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  });
}

function newRequestId(): string {
  return globalThis.crypto.randomUUID();
}

export function summarizeProjectCounts(overview: WorkspaceProjectOverview): string {
  const { counts } = overview;
  const parts = [
    counts.working
      ? tr("zl5.projectpanel.sumWorking", "{count} working", { count: counts.working })
      : "",
    counts.needsYou
      ? tr("zl5.projectpanel.sumNeedsYou", "{count} needs you", { count: counts.needsYou })
      : "",
    // The count holds tasks waiting on earlier ones as well as queued ones.
    counts.queued
      ? tr("zl5.projectpanel.sumWaiting", "{count} waiting", { count: counts.queued })
      : "",
    counts.blocked
      ? tr("zl5.projectpanel.sumBlocked", "{count} blocked", { count: counts.blocked })
      : "",
    counts.failed
      ? tr("zl5.projectpanel.sumFailed", "{count} failed", { count: counts.failed })
      : "",
    counts.done ? tr("zl5.projectpanel.sumDone", "{count} done", { count: counts.done }) : "",
  ].filter(Boolean);
  return parts.join(" · ");
}

/**
 * What waits on the person: open approval cards, plus any task paused for a reply whose card
 * was withdrawn (after a restart, say) and so has no decision of its own.
 */
export interface ProjectNeedsYouRow {
  key: string;
  taskId?: string;
  taskTitle: string;
  summary: string;
}

export function projectNeedsYouRows(overview: WorkspaceProjectOverview): ProjectNeedsYouRow[] {
  const titles = new Map(overview.tasks.map((task) => [task.key, task.title]));
  const rows: ProjectNeedsYouRow[] = overview.decisions.map((decision) => ({
    key: `decision:${decision.id}`,
    taskId: decision.taskId,
    taskTitle: titles.get(decision.taskKey) ?? decision.taskKey,
    summary: decision.summary,
  }));
  const withDecision = new Set(overview.decisions.map((decision) => decision.taskKey));
  for (const task of overview.tasks) {
    if (task.state !== "needs_you" || withDecision.has(task.key)) continue;
    rows.push({
      key: `task:${task.key}`,
      taskId: task.taskId,
      taskTitle: task.title,
      summary: task.label || tr("zl5.projectpanel.waitingReply", "Waiting for your reply"),
    });
  }
  return rows;
}

export interface ProjectPanelProps {
  workspace: Workspace | null;
  onOpenTask: (taskId: string) => void;
  /** Opens the folder picker; left out where folders cannot be picked. */
  onPickFolder?: () => void;
}

export function ProjectPanel(props: ProjectPanelProps) {
  // Each selection owns its drafts and pending operations, including A → B → A switches.
  return <WorkspaceProjectPanel key={props.workspace?.id} {...props} />;
}

function WorkspaceProjectPanel({ workspace, onOpenTask, onPickFolder }: ProjectPanelProps) {
  const api = window.electronAPI;
  const { t } = useI18n();
  const workspaceId =
    workspace && !workspace.isTemp && !isTempWorkspaceId(workspace.id) ? workspace.id : null;
  const available = Boolean(api?.getWorkspaceProject);

  // undefined while the first read is in flight; null when the folder has no project yet.
  const [overview, setOverview] = useState<WorkspaceProjectOverview | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "save" | "start" | "stop" | null>(null);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [revision, setRevision] = useState<ProjectRevision | null>(null);
  // A Start that failed in transit is retried with the same id, so it cannot start twice.
  const startRequestRef = useRef<{ planId: string; requestId: string } | null>(null);
  const loadSeqRef = useRef(0);
  const workspaceIdRef = useRef(workspaceId);
  useLayoutEffect(() => {
    workspaceIdRef.current = workspaceId;
    return () => {
      workspaceIdRef.current = null;
    };
  }, [workspaceId]);

  const refresh = useCallback(async () => {
    if (!workspaceId || !api?.getWorkspaceProject) return;
    const seq = ++loadSeqRef.current;
    try {
      const next = await api.getWorkspaceProject(workspaceId);
      if (seq !== loadSeqRef.current || workspaceIdRef.current !== workspaceId) return;
      if (next?.run?.id && next.run.id === startRequestRef.current?.requestId) {
        startRequestRef.current = null;
      }
      setOverview(next);
      setLoadError(null);
    } catch (error) {
      if (seq !== loadSeqRef.current || workspaceIdRef.current !== workspaceId) return;
      setLoadError(
        errorMessage(error, t("zl5.projectpanel.errLoad", "Could not load this project.")),
      );
    }
  }, [api, workspaceId]);

  // A different folder is a different project: start over.
  useEffect(() => {
    setOverview(undefined);
    setLoadError(null);
    setActionError(null);
    setNotice(null);
    setDraft(null);
    setEditing(false);
    setConfirmStop(false);
    setRevision(null);
    startRequestRef.current = null;
    void refresh();
  }, [refresh]);

  const running = overview?.runStatus === "running";

  // Task activity and coming back to the window both change what the project shows.
  useEffect(() => {
    if (!workspaceId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void refresh();
      }, EVENT_REFRESH_DEBOUNCE_MS);
    };
    const unsubscribe = api?.onTaskEvent?.(schedule);
    window.addEventListener("focus", schedule);
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe?.();
      window.removeEventListener("focus", schedule);
    };
  }, [api, refresh, workspaceId]);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => void refresh(), RUNNING_REFRESH_MS);
    return () => clearInterval(interval);
  }, [refresh, running]);

  // Until a run starts, the plan editor is the screen.
  useEffect(() => {
    if (overview && !overview.run && !draft) {
      setDraft(draftFromPlan(overview.plan, overview.project.goal));
    }
  }, [overview, draft]);

  const handleCreate = async (input: { name: string; goal: string; dueAt?: number }) => {
    if (!workspaceId || !api?.enableWorkspaceProject) return;
    setBusy("create");
    setActionError(null);
    try {
      const created = await api.enableWorkspaceProject({ workspaceId, ...input });
      if (workspaceIdRef.current !== workspaceId) return;
      loadSeqRef.current += 1;
      setOverview(created);
      setDraft(draftFromPlan(created.plan, created.project.goal));
    } catch (error) {
      setActionError(
        errorMessage(error, t("zl5.projectpanel.errCreate", "Could not create the project.")),
      );
    } finally {
      setBusy(null);
    }
  };

  /** Saves the draft when it differs from the latest plan; returns the plan to start. */
  const saveDraft = async (
    current: WorkspaceProjectOverview,
    edit: PlanDraft,
  ): Promise<WorkspaceProjectPlan> => {
    if (current.plan && !isPlanDraftChanged(edit, current.plan)) return current.plan;
    const saved = await api.saveWorkspaceProjectPlan(planSaveRequest(current.project.id, edit));
    if (
      workspaceIdRef.current !== current.project.workspaceId ||
      saved.projectId !== current.project.id
    ) {
      throw new Error(
        t(
          "zl5.projectpanel.projectChanged",
          "The project changed. Review the saved plan before starting work.",
        ),
      );
    }
    setDraft(draftFromPlan(saved, current.project.goal));
    setOverview((previous) => (previous ? { ...previous, plan: saved } : previous));
    return saved;
  };

  const handleSave = async () => {
    if (!overview || !draft) return;
    const problem = planDraftProblem(draft);
    if (problem) {
      setActionError(problem);
      return;
    }
    setBusy("save");
    setActionError(null);
    setNotice(null);
    try {
      const saved = await saveDraft(overview, draft);
      setNotice(
        t("zl5.projectpanel.planSaved", "Plan saved (version {version}).", {
          version: saved.revision,
        }),
      );
    } catch (error) {
      setActionError(
        errorMessage(error, t("zl5.projectpanel.errSave", "Could not save the plan.")),
      );
    } finally {
      setBusy(null);
    }
  };

  const startPlan = async (current: WorkspaceProjectOverview, plan: WorkspaceProjectPlan) => {
    if (
      workspaceIdRef.current !== current.project.workspaceId ||
      plan.projectId !== current.project.id
    )
      return;
    const pending = startRequestRef.current;
    const requestId = pending?.planId === plan.id ? pending.requestId : newRequestId();
    startRequestRef.current = { planId: plan.id, requestId };
    await api.startWorkspaceProject({ projectId: current.project.id, planId: plan.id, requestId });
    const next = await api.getWorkspaceProject(current.project.workspaceId);
    if (workspaceIdRef.current !== current.project.workspaceId) return;
    if (next?.run?.id !== requestId)
      throw new Error(
        t(
          "zl5.projectpanel.runUnconfirmed",
          "The project run could not be confirmed. Refresh the project before retrying.",
        ),
      );
    startRequestRef.current = null;
    loadSeqRef.current += 1;
    setOverview(next);
    setEditing(false);
    setDraft(null);
  };

  const handleStartDraft = async () => {
    if (!overview || !draft) return;
    const problem = planDraftProblem(draft);
    if (problem) {
      setActionError(problem);
      return;
    }
    setBusy("start");
    setActionError(null);
    setNotice(null);
    try {
      const plan = await saveDraft(overview, draft);
      await startPlan(overview, plan);
    } catch (error) {
      setActionError(
        errorMessage(error, t("zl5.projectpanel.errStart", "Could not start the work.")),
      );
    } finally {
      setBusy(null);
    }
  };

  const handleStartLatest = async () => {
    if (!overview?.plan) return;
    setBusy("start");
    setActionError(null);
    setNotice(null);
    try {
      await startPlan(overview, overview.plan);
    } catch (error) {
      setActionError(
        errorMessage(error, t("zl5.projectpanel.errStart", "Could not start the work.")),
      );
    } finally {
      setBusy(null);
    }
  };

  const handleStop = async () => {
    if (!overview) return;
    setBusy("stop");
    setActionError(null);
    try {
      const next = await api.stopWorkspaceProject(overview.project.id);
      loadSeqRef.current += 1;
      setOverview(next);
      setConfirmStop(false);
    } catch (error) {
      setActionError(
        errorMessage(error, t("zl5.projectpanel.errStop", "Could not stop the work.")),
      );
    } finally {
      setBusy(null);
    }
  };

  const openEditor = () => {
    if (!overview) return;
    setDraft(draftFromPlan(overview.plan, overview.project.goal));
    setEditing(true);
    setActionError(null);
    setNotice(null);
  };

  const closeEditor = () => {
    setEditing(false);
    setDraft(null);
    setActionError(null);
    setNotice(null);
  };

  let body: React.ReactNode;
  let title = t("zl5.projectpanel.defaultTitle", "Project plan");
  let subtitle: React.ReactNode = t(
    "zl5.projectpanel.defaultSubtitle",
    "Give a folder a goal, plan up to five tasks, and follow the work to its files.",
  );

  if (!available) {
    body = (
      <p className="project-panel-empty">
        {t("zl5.projectpanel.desktopOnly", "Project plans are available in the desktop app.")}
      </p>
    );
  } else if (!workspaceId) {
    body = (
      <section className="calm-card project-panel-card project-panel-intro">
        <ListChecks size={22} aria-hidden="true" />
        <h2>{t("zl5.projectpanel.chooseFolder", "Choose a folder first")}</h2>
        <p>
          {t(
            "zl5.projectpanel.introA",
            "A project belongs to a saved folder: its tasks run there and leave their files there. You can also choose ",
          )}
          <strong>{t("zl5.projectpanel.planWork", "Plan work")}</strong>
          {t("zl5.projectpanel.introB", " from a folder's menu in the sidebar.")}
        </p>
        {onPickFolder && (
          <div className="project-panel-actions project-panel-actions-start">
            <button type="button" className="primary" onClick={onPickFolder}>
              <FolderOpen size={15} aria-hidden="true" />
              {t("zl5.projectpanel.chooseFolderBtn", "Choose folder")}
            </button>
          </div>
        )}
      </section>
    );
  } else if (overview === undefined) {
    body = loadError ? (
      <p className="project-panel-error" role="alert">
        {loadError}{" "}
        <button type="button" className="project-panel-link" onClick={() => void refresh()}>
          {t("zl5.projectpanel.tryAgain", "Try again")}
        </button>
      </p>
    ) : (
      <p className="project-panel-empty">{t("zl5.projectpanel.loading", "Loading…")}</p>
    );
  } else if (overview === null) {
    body = (
      <ProjectCreateForm
        defaultName={workspace?.name ?? ""}
        busy={busy === "create"}
        error={actionError}
        onCreate={handleCreate}
      />
    );
  } else {
    title = overview.project.name;
    subtitle = (
      <>
        {workspace?.name}
        {formatDue(overview.project.dueAt) ? ` · ${formatDue(overview.project.dueAt)}` : ""}
      </>
    );
    const showEditor = (!overview.run || editing) && draft;
    body = showEditor ? (
      <PlanEditor
        draft={draft}
        plan={overview.plan}
        editingRun={Boolean(overview.run)}
        running={running}
        busy={busy}
        error={actionError}
        notice={notice}
        onChange={(next) => {
          setDraft(next);
          setNotice(null);
        }}
        onSave={() => void handleSave()}
        onStart={() => void handleStartDraft()}
        onCancel={overview.run ? closeEditor : undefined}
      />
    ) : overview.run ? (
      <ProjectRunView
        overview={overview}
        running={running}
        busy={busy}
        error={actionError}
        confirmStop={confirmStop}
        onConfirmStop={setConfirmStop}
        onStop={() => void handleStop()}
        onEditPlan={openEditor}
        onStartAgain={() => void handleStartLatest()}
        onOpenTask={onOpenTask}
        onPreview={setRevision}
      />
    ) : (
      <p className="project-panel-empty">{t("zl5.projectpanel.loading", "Loading…")}</p>
    );
  }

  return (
    <main className="main-content calm-view project-panel">
      <div className="calm-view-inner project-panel-inner">
        <header className="calm-view-header project-panel-header">
          <div className="project-panel-heading">
            <h1 className="calm-view-title">{title}</h1>
            <p className="calm-view-subtitle">{subtitle}</p>
          </div>
          {overview && (
            <span className={`project-panel-status tone-${toneFor(overview.phase)}`}>
              {t(`zl5.projectpanel.phase.${overview.phase}`, PHASE_LABELS[overview.phase])}
            </span>
          )}
        </header>
        {body}
      </div>
      {revision && workspace && overview?.project.id === revision.projectId && (
        <ProjectRevisionReview
          key={`${revision.runId}:${revision.artifactId}:${revision.sha256}`}
          revision={revision}
          onClose={() => setRevision(null)}
        />
      )}
    </main>
  );
}

export function ProjectCreateForm({
  defaultName,
  busy,
  error,
  onCreate,
}: {
  defaultName: string;
  busy: boolean;
  error: string | null;
  onCreate: (input: { name: string; goal: string; dueAt?: number }) => void;
}) {
  const id = useId();
  const { t } = useI18n();
  const [name, setName] = useState(defaultName);
  const [goal, setGoal] = useState("");
  const [due, setDue] = useState("");
  const missing = !name.trim()
    ? t("zl5.projectpanel.nameMissing", "Give the project a name.")
    : !goal.trim()
      ? t("zl5.projectpanel.goalMissing", "Say what it should achieve.")
      : null;

  return (
    <form
      className="calm-card project-panel-card project-panel-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (missing || busy) return;
        onCreate({ name: name.trim(), goal: goal.trim(), dueAt: dueAtFromDateInput(due) });
      }}
    >
      <h2>{t("zl5.projectpanel.formTitle", "Start a project in this folder")}</h2>
      <p className="project-panel-help">
        {t(
          "zl5.projectpanel.formHelp",
          "A project keeps a goal and a short plan. Tasks run in this folder and leave their files here.",
        )}
      </p>
      <label htmlFor={`${id}-name`}>{t("zl5.projectpanel.lblName", "Name")}</label>
      <input
        id={`${id}-name`}
        value={name}
        maxLength={PROJECT_NAME_MAX}
        onChange={(event) => setName(event.target.value)}
      />
      <label htmlFor={`${id}-goal`}>{t("zl5.projectpanel.lblGoal", "Goal")}</label>
      <textarea
        id={`${id}-goal`}
        value={goal}
        rows={3}
        maxLength={PROJECT_GOAL_MAX}
        placeholder={t("zl5.projectpanel.goalPh", "What should be true when this project is done?")}
        onChange={(event) => setGoal(event.target.value)}
      />
      <label htmlFor={`${id}-due`}>
        {t("zl5.projectpanel.lblDueDate", "Due date")}{" "}
        <span className="project-panel-optional">
          {t("zl5.projectpanel.optionalTag", "optional")}
        </span>
      </label>
      <input
        id={`${id}-due`}
        type="date"
        value={due}
        onChange={(event) => setDue(event.target.value)}
      />
      {error && (
        <p className="project-panel-error" role="alert">
          {error}
        </p>
      )}
      <div className="project-panel-actions">
        <button type="submit" className="primary" disabled={Boolean(missing) || busy}>
          {busy
            ? t("zl5.projectpanel.creating", "Creating…")
            : t("zl5.projectpanel.createBtn", "Create project")}
        </button>
      </div>
    </form>
  );
}

export function PlanEditor({
  draft,
  plan,
  editingRun,
  running,
  busy,
  error,
  notice,
  onChange,
  onSave,
  onStart,
  onCancel,
}: {
  draft: PlanDraft;
  plan: WorkspaceProjectPlan | undefined;
  editingRun: boolean;
  running: boolean;
  busy: "create" | "save" | "start" | "stop" | null;
  error: string | null;
  notice: string | null;
  onChange: (draft: PlanDraft) => void;
  onSave: () => void;
  onStart: () => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const { t } = useI18n();
  const changed = !plan || isPlanDraftChanged(draft, plan);
  const problem = planDraftProblem(draft);

  return (
    <fieldset
      className="calm-card project-panel-card project-panel-editor"
      aria-label={t("zl5.projectpanel.planAria", "Plan")}
      disabled={busy !== null}
    >
      <div className="project-panel-section-head">
        <h2>
          {editingRun
            ? t("zl5.projectpanel.editPlanWord", "Edit plan")
            : t("zl5.projectpanel.planWord", "Plan")}
        </h2>
        {plan && (
          <span className="project-panel-meta">
            {t("zl5.projectpanel.versionLabel", "Version {version}", { version: plan.revision })}
          </span>
        )}
      </div>
      <label htmlFor={`${id}-goal`}>{t("zl5.projectpanel.lblGoal", "Goal")}</label>
      <textarea
        id={`${id}-goal`}
        value={draft.goal}
        rows={2}
        maxLength={PROJECT_GOAL_MAX}
        onChange={(event) => onChange({ ...draft, goal: event.target.value })}
      />
      <label htmlFor={`${id}-constraints`}>
        {t("zl5.projectpanel.lblConstraints", "Constraints")}{" "}
        <span className="project-panel-optional">
          {t("zl5.projectpanel.optionalTag", "optional")}
        </span>
      </label>
      <textarea
        id={`${id}-constraints`}
        value={draft.constraints}
        rows={2}
        maxLength={PROJECT_CONSTRAINTS_MAX}
        placeholder={t(
          "zl5.projectpanel.constraintsPh",
          "Tone, sources to use, files not to touch…",
        )}
        onChange={(event) => onChange({ ...draft, constraints: event.target.value })}
      />
      <ol className="project-panel-plan-tasks">
        {draft.tasks.map((task, index) => (
          <PlanTaskEditor key={task.key} draft={draft} index={index} onChange={onChange} />
        ))}
      </ol>
      <button
        type="button"
        className="project-panel-add"
        disabled={!canAddTask(draft)}
        onClick={() => onChange(addPlanTask(draft))}
      >
        <Plus size={15} aria-hidden="true" />
        {canAddTask(draft)
          ? t("zl5.projectpanel.addTask", "Add task")
          : t("zl5.projectpanel.upToTasks", "Up to {count} tasks", { count: PROJECT_MAX_TASKS })}
      </button>
      {error ? (
        <p className="project-panel-error" role="alert">
          {error}
        </p>
      ) : notice ? (
        <p className="project-panel-notice" role="status">
          {notice}
        </p>
      ) : problem ? (
        <p className="project-panel-hint">{problem}</p>
      ) : running ? (
        <p className="project-panel-hint">
          {t("zl5.projectpanel.runningHint", "Work is running. Start this plan once it stops.")}
        </p>
      ) : null}
      <div className="project-panel-actions">
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy !== null}>
            {t("zl5.projectpanel.cancelWord", "Cancel")}
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={!changed || Boolean(problem) || busy !== null}
        >
          {busy === "save"
            ? t("zl5.projectpanel.saving", "Saving…")
            : t("zl5.projectpanel.savePlan", "Save plan")}
        </button>
        <button
          type="button"
          className="primary"
          onClick={onStart}
          disabled={Boolean(problem) || running || busy !== null}
        >
          {busy === "start"
            ? t("zl5.projectpanel.starting", "Starting…")
            : t("zl5.projectpanel.startWork", "Start work")}
        </button>
      </div>
    </fieldset>
  );
}

function PlanTaskEditor({
  draft,
  index,
  onChange,
}: {
  draft: PlanDraft;
  index: number;
  onChange: (draft: PlanDraft) => void;
}) {
  const id = useId();
  const { t } = useI18n();
  const task = draft.tasks[index];
  const delivery = task.delivery;
  const others = draft.tasks.filter((entry) => entry.key !== task.key);
  const patch = (fields: Parameters<typeof updatePlanTask>[2]) =>
    onChange(updatePlanTask(draft, task.key, fields));

  return (
    <li className="project-panel-plan-task">
      <div className="project-panel-plan-task-head">
        <span className="project-panel-plan-task-number">
          {t("zl5.projectpanel.taskN", "Task {index}", { index: index + 1 })}
        </span>
        <button
          type="button"
          className="project-panel-icon-button"
          aria-label={t("zl5.projectpanel.removeTaskAria", "Remove task {index}", {
            index: index + 1,
          })}
          title={t("zl5.projectpanel.removeTask", "Remove task")}
          disabled={draft.tasks.length === 1}
          onClick={() => onChange(removePlanTask(draft, task.key))}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
      <label htmlFor={`${id}-title`} className="project-panel-visually-hidden">
        {t("zl5.projectpanel.taskName", "Task {index} name", { index: index + 1 })}
      </label>
      <input
        id={`${id}-title`}
        className="project-panel-plan-task-title"
        value={task.title}
        maxLength={PROJECT_TASK_TITLE_MAX}
        placeholder={t("zl5.projectpanel.namePh", "Name")}
        onChange={(event) => patch({ title: event.target.value })}
      />
      <label htmlFor={`${id}-instructions`}>
        {t("zl5.projectpanel.instructions", "Instructions")}
      </label>
      <textarea
        id={`${id}-instructions`}
        value={task.instructions}
        rows={3}
        maxLength={PROJECT_TASK_TEXT_MAX}
        placeholder={t("zl5.projectpanel.instructionsPh", "What should this task do?")}
        onChange={(event) => patch({ instructions: event.target.value })}
      />
      <div className="project-panel-plan-task-grid">
        <div>
          <label htmlFor={`${id}-kind`}>{t("zl5.projectpanel.outputType", "Output type")}</label>
          <select
            id={`${id}-kind`}
            value={delivery?.kind ?? ""}
            onChange={(event) => {
              const kind = event.target.value;
              patch({
                delivery:
                  kind === "file"
                    ? { version: 1, kind, path: "" }
                    : kind === "text"
                      ? { version: 1, kind }
                      : kind === "external_receipt"
                        ? { version: 1, kind, source: "" }
                        : undefined,
              });
            }}
          >
            <option value="">{t("zl5.projectpanel.chooseOutput", "Choose an output")}</option>
            <option value="text">{t("zl5.projectpanel.optText", "Text response")}</option>
            <option value="file">{t("zl5.projectpanel.optFile", "File")}</option>
            <option value="external_receipt">
              {t("zl5.projectpanel.optReceipt", "External receipt")}
            </option>
          </select>
        </div>
        {delivery?.kind === "file" && (
          <div>
            <label htmlFor={`${id}-path`}>
              {t("zl5.projectpanel.filePathLbl", "Exact file path in this folder")}
            </label>
            <input
              id={`${id}-path`}
              value={delivery.path}
              maxLength={PROJECT_PATH_MAX}
              placeholder="reports/brief.md"
              spellCheck={false}
              onChange={(event) => patch({ delivery: { ...delivery, path: event.target.value } })}
            />
          </div>
        )}
        {delivery?.kind === "external_receipt" && (
          <div>
            <label htmlFor={`${id}-source`}>
              {t("zl5.projectpanel.receiptSourceLbl", "Receipt source")}
            </label>
            <input
              id={`${id}-source`}
              value={delivery.source}
              maxLength={PROJECT_SOURCE_MAX}
              placeholder="mcp:Linear:create_issue"
              spellCheck={false}
              onChange={(event) => patch({ delivery: { ...delivery, source: event.target.value } })}
            />
          </div>
        )}
        {(delivery?.kind === "file" || delivery?.kind === "text") && (
          <div>
            <label htmlFor={`${id}-contains`}>
              {t("zl5.projectpanel.mustContain", "Must contain")}{" "}
              <span className="project-panel-optional">
                {t("zl5.projectpanel.optionalTag", "optional")}
              </span>
            </label>
            <input
              id={`${id}-contains`}
              value={delivery.contains ?? ""}
              maxLength={PROJECT_MATCH_MAX}
              placeholder={t("zl5.projectpanel.containsPh", "Exact text, case-sensitive")}
              onChange={(event) =>
                patch({ delivery: { ...delivery, contains: event.target.value } })
              }
            />
          </div>
        )}
      </div>
      {delivery?.kind === "external_receipt" && (
        <p className="project-panel-hint">
          {t(
            "zl5.projectpanel.receiptHint",
            "Use mcp:server:tool or application:capability. This task needs a verified receipt. Approval rules still apply.",
          )}
        </p>
      )}
      {delivery?.kind === "file" && (
        <p className="project-panel-hint">
          {t(
            "zl5.projectpanel.fileHint",
            "The task must write this file. CoWork checks the recorded version, up to 16 MB. Text checks require UTF-8.",
          )}
        </p>
      )}
      <div className="project-panel-plan-task-grid">
        <div>
          <label htmlFor={`${id}-output`}>{t("zl5.projectpanel.delivers", "Delivers")}</label>
          <input
            id={`${id}-output`}
            value={task.output}
            maxLength={PROJECT_TASK_TEXT_MAX}
            placeholder={t("zl5.projectpanel.deliversPh", "Describe the expected result")}
            onChange={(event) => patch({ output: event.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-check`}>
            {t("zl5.projectpanel.doneWhen", "Done when")}{" "}
            <span className="project-panel-optional">
              {t("zl5.projectpanel.humanReview", "human review")}
            </span>
          </label>
          <input
            id={`${id}-check`}
            value={task.check}
            maxLength={PROJECT_TASK_TEXT_MAX}
            placeholder={t("zl5.projectpanel.donePh", "How to tell it is finished")}
            onChange={(event) => patch({ check: event.target.value })}
          />
        </div>
      </div>
      {others.length > 0 && (
        <div
          className="project-panel-needs"
          role="group"
          aria-label={t("zl5.projectpanel.taskNeedsAria", "Task {index} needs", {
            index: index + 1,
          })}
        >
          <span>{t("zl5.projectpanel.needsWord", "Needs")}</span>
          {others.map((other) => {
            const otherIndex = draft.tasks.indexOf(other);
            const selected = task.dependsOn.includes(other.key);
            return (
              <button
                key={other.key}
                type="button"
                className={`project-panel-chip${selected ? " selected" : ""}`}
                aria-pressed={selected}
                onClick={() => onChange(togglePlanDependency(draft, task.key, other.key))}
              >
                {other.title.trim() ||
                  t("zl5.projectpanel.taskN", "Task {index}", { index: otherIndex + 1 })}
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}

export function ProjectRunView({
  overview,
  running,
  busy,
  error,
  confirmStop,
  onConfirmStop,
  onStop,
  onEditPlan,
  onStartAgain,
  onOpenTask,
  onPreview,
}: {
  overview: WorkspaceProjectOverview;
  running: boolean;
  busy: "create" | "save" | "start" | "stop" | null;
  error: string | null;
  confirmStop: boolean;
  onConfirmStop: (value: boolean) => void;
  onStop: () => void;
  onEditPlan: () => void;
  onStartAgain: () => void;
  onOpenTask: (taskId: string) => void;
  onPreview: (revision: ProjectRevision) => void;
}) {
  const { t } = useI18n();
  const plan = overview.runPlan ?? overview.plan;
  const needsOutputReview = overview.plan?.tasks.some(
    (step) => !projectDeliverySchema.safeParse(step.delivery).success,
  );
  const responses = overview.tasks.filter((task) => task.text || task.receiptId);
  const needsYou = useMemo(() => projectNeedsYouRows(overview), [overview]);
  const summary = summarizeProjectCounts(overview);
  const titles = useMemo(
    () => new Map(overview.tasks.map((task) => [task.key, task.title])),
    [overview.tasks],
  );
  const newerPlan =
    overview.plan && overview.runPlan && overview.plan.revision > overview.runPlan.revision
      ? overview.plan
      : undefined;

  return (
    <div className="project-panel-run">
      <section
        className="calm-card project-panel-card project-panel-goal"
        aria-label={t("zl5.projectpanel.goalAria", "Goal")}
      >
        <p className="project-panel-goal-text">{plan?.goal ?? overview.project.goal}</p>
        {plan?.constraints && <p className="project-panel-help">{plan.constraints}</p>}
        {summary && <p className="project-panel-summary">{summary}</p>}
        {needsOutputReview && (
          <p className="project-panel-hint">
            {t(
              "zl5.projectpanel.outputTypeHint",
              "Edit this plan and choose an output type for each task before starting again.",
            )}
          </p>
        )}
        {newerPlan && (
          <p className="project-panel-hint">
            {t(
              "zl5.projectpanel.versionSavedHint",
              "Plan version {version} is saved but not started.",
              { version: newerPlan.revision },
            )}
          </p>
        )}
        {error && (
          <p className="project-panel-error" role="alert">
            {error}
          </p>
        )}
        <div className="project-panel-actions">
          {running ? (
            confirmStop ? (
              <span className="project-panel-confirm">
                {t("zl5.projectpanel.stopConfirm", "Stop every task in this project?")}
                <button type="button" className="danger" onClick={onStop} disabled={busy !== null}>
                  {busy === "stop"
                    ? t("zl5.projectpanel.stopping", "Stopping…")
                    : t("zl5.projectpanel.stopWork", "Stop work")}
                </button>
                <button type="button" onClick={() => onConfirmStop(false)} disabled={busy !== null}>
                  {t("zl5.projectpanel.keepWorking", "Keep working")}
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => onConfirmStop(true)}>
                {t("zl5.projectpanel.stopWord", "Stop")}
              </button>
            )
          ) : (
            <>
              <button type="button" onClick={onEditPlan} disabled={busy !== null}>
                {t("zl5.projectpanel.editPlanWord", "Edit plan")}
              </button>
              {overview.plan && (
                <button
                  type="button"
                  className="primary"
                  onClick={onStartAgain}
                  disabled={busy !== null || needsOutputReview}
                >
                  {busy === "start"
                    ? t("zl5.projectpanel.starting", "Starting…")
                    : newerPlan
                      ? t("zl5.projectpanel.startNewPlan", "Start new plan")
                      : t("zl5.projectpanel.startAgain", "Start again")}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {needsYou.length > 0 && (
        <section
          className="project-panel-section"
          aria-label={t("zl5.projectpanel.needsYouAria", "Needs you")}
        >
          <h2>{t("zl5.projectpanel.needsYouWord", "Needs you")}</h2>
          <ul className="project-panel-rows">
            {needsYou.map((row) => (
              <li key={row.key} className="project-panel-row">
                <span className="project-panel-status tone-needs">Needs you</span>
                <span className="project-panel-row-main">
                  <span className="project-panel-row-title" title={row.summary}>
                    {row.summary}
                  </span>
                  <span className="project-panel-row-meta">{row.taskTitle}</span>
                </span>
                {row.taskId && (
                  <button
                    type="button"
                    className="project-panel-row-action"
                    onClick={() => onOpenTask(row.taskId!)}
                  >
                    {t("zl5.projectpanel.openTask", "Open task")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        className="project-panel-section"
        aria-label={t("zl5.projectpanel.workAria", "Work")}
      >
        <h2>{t("zl5.projectpanel.workWord", "Work")}</h2>
        <ul className="project-panel-rows">
          {overview.tasks.map((task) => (
            <ProjectTaskRow key={task.key} task={task} titles={titles} onOpenTask={onOpenTask} />
          ))}
        </ul>
      </section>

      <section
        className="project-panel-section"
        aria-label={t("zl5.projectpanel.deliverablesAria", "Deliverables")}
      >
        <h2>{t("zl5.projectpanel.deliverablesWord", "Deliverables")}</h2>
        {responses.map((task) => (
          <details className="project-panel-response" key={task.key}>
            <summary>
              {task.title} ·{" "}
              {task.receiptId
                ? t("zl5.projectpanel.verifiedReceipt", "Verified receipt")
                : t("zl5.projectpanel.textResponseWord", "Text response")}
            </summary>
            {task.receiptId && (
              <p>
                {task.delivery?.kind === "external_receipt" && task.delivery.source} ·{" "}
                {task.receiptId}
              </p>
            )}
            {task.text && <pre>{task.text}</pre>}
            <p className="project-panel-help">
              {t("zl5.projectpanel.reviewFor", "Review for {text}", { text: task.check })}
            </p>
          </details>
        ))}
        {overview.deliverables.length === 0 ? (
          !responses.length && (
            <p className="project-panel-empty">
              {t("zl5.projectpanel.verifiedOutputs", "Verified outputs will appear here.")}
            </p>
          )
        ) : (
          <ul className="project-panel-rows">
            {overview.deliverables.map((file) => (
              <li key={`${file.runId}:${file.taskKey}:${file.path}`} className="project-panel-row">
                <FileText size={16} aria-hidden="true" className="project-panel-file-icon" />
                <span className="project-panel-row-main">
                  <span className="project-panel-row-title project-panel-path" title={file.path}>
                    {file.path}
                  </span>
                  <span className="project-panel-row-meta">
                    {t("zl5.projectpanel.fromWord", "From")}{" "}
                    {file.earlierRun
                      ? t("zl5.projectpanel.fromEarlierRun", "{title}, an earlier run", {
                          title: file.earlierRun.taskTitle,
                        })
                      : (titles.get(file.taskKey) ?? file.taskKey)}{" "}
                    ·{" "}
                    <span
                      title={t("zl5.projectpanel.sha256Title", "SHA-256 {hash}", {
                        hash: file.sha256,
                      })}
                    >
                      {file.sha256.slice(0, 8)}
                    </span>
                  </span>
                </span>
                {file.runId && file.artifactId && file.taskId ? (
                  <button
                    type="button"
                    className="project-panel-row-action"
                    onClick={() =>
                      onPreview({
                        projectId: overview.project.id,
                        runId: file.runId!,
                        taskKey: file.taskKey,
                        taskId: file.taskId!,
                        artifactId: file.artifactId!,
                        path: file.path,
                        sha256: file.sha256,
                      })
                    }
                  >
                    {t("zl5.projectpanel.previewWord", "Preview")}
                  </button>
                ) : (
                  <span className="project-panel-meta">
                    {t("zl5.projectpanel.historicalUnverified", "Historical file · unverified")}
                  </span>
                )}
                {file.taskId && (
                  <button
                    type="button"
                    className="project-panel-row-action"
                    onClick={() => onOpenTask(file.taskId!)}
                  >
                    {t("zl5.projectpanel.openTask", "Open task")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ProjectTaskRow({
  task,
  titles,
  onOpenTask,
}: {
  task: WorkspaceProjectTaskView;
  titles: ReadonlyMap<string, string>;
  onOpenTask: (taskId: string) => void;
}) {
  const { t } = useI18n();
  const stateLabel = t(`zl5.projectpanel.state.${task.state}`, STATE_LABELS[task.state]);
  const detail =
    task.error ||
    (task.state === "waiting" && task.dependsOn.length > 0
      ? t("zl5.projectpanel.afterTasks", "After {list}", {
          list: task.dependsOn.map((key) => titles.get(key) ?? key).join(", "),
        })
      : "") ||
    (task.label && task.label !== stateLabel ? task.label : "");
  return (
    <li className="project-panel-row">
      <span className={`project-panel-status tone-${toneFor(task.state)}`}>{stateLabel}</span>
      <span className="project-panel-row-main">
        <span className="project-panel-row-title" title={task.title}>
          {task.title}
        </span>
        {task.delivery && (
          <span
            className="project-panel-row-meta"
            title={projectDeliveryDescription(task.delivery)}
          >
            {projectDeliveryDescription(task.delivery)}
          </span>
        )}
        {detail && (
          <span className="project-panel-row-meta" title={detail}>
            {detail}
          </span>
        )}
      </span>
      {task.taskId && (
        <button
          type="button"
          className="project-panel-row-action"
          onClick={() => onOpenTask(task.taskId!)}
        >
          {t("zl5.projectpanel.openTask", "Open task")}
        </button>
      )}
    </li>
  );
}
