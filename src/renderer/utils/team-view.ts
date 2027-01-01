import { classifyRunOutcome } from "../../shared/run-outcome";
import { canRespondToTaskRequest } from "../../shared/run-outcome-presentation";
import {
  classifyTaskActivity,
  indexDevicesByNode,
  isLocalTaskNode,
  type AttentionItem,
} from "../../shared/attention";
import { getAccessProfileLabel } from "../../shared/access-profiles";
import { REMOTE_OFFLINE_LABEL } from "../../shared/remote-connection";
import { deriveCanonicalTaskStatus } from "../../shared/task-status";
import type { AgentAutonomyLevel, Task } from "../../shared/types";
import { tr } from "../i18n";

/**
 * The Team view: everyone and everything that works on the user's behalf, shown as
 * teammates. Agent roles and bots, scheduled tasks and automations each say what they are
 * doing, what they wait on the user for, and where to change them. Devices are the places
 * the work runs.
 *
 * Nothing here grants or changes permissions. How much a teammate may do alone is shown as
 * it is configured (access profile, autonomy level) and changed where it is set today.
 */

/** The agent role fields the Team view reads. */
export interface TeamRole {
  id: string;
  name: string;
  displayName: string;
  description?: string;
  icon?: string;
  color?: string;
  isSystem: boolean;
  isActive: boolean;
  roleKind?: string;
  sourceTemplateId?: string;
  autonomyLevel?: AgentAutonomyLevel;
  /** "May do alone": the most access this agent's work gets. */
  accessProfileId?: string;
  heartbeatEnabled?: boolean;
  pulseEveryMinutes?: number;
  heartbeatIntervalMinutes?: number;
  heartbeatStatus?: string;
  lastHeartbeatAt?: number;
  autoPausedAt?: number | null;
}

export type TeamSchedule =
  | { kind: "at"; atMs: number }
  | { kind: "every"; everyMs: number; anchorMs?: number }
  | { kind: "daily"; atMs: number }
  | { kind: "weekdays"; atMs: number }
  | { kind: "weekly"; atMs: number; weekday?: number }
  | { kind: "monthly"; atMs: number; dayOfMonth?: number }
  | { kind: "cron"; expr: string; tz?: string };

/** The scheduled-task fields the Team view reads. */
export interface TeamCronJob {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  accessProfileId?: string;
  schedule: TeamSchedule;
  workspaceId: string;
  taskPrompt: string;
  assignedAgentRoleId?: string;
  /** Set when an automation's schedule trigger compiled into this job. */
  workflowRoutineId?: string;
  state: {
    nextRunAtMs?: number;
    runningAtMs?: number;
    lastRunAtMs?: number;
    lastStatus?: string;
    lastTaskId?: string;
    runHistory?: Array<{ runAtMs: number; status: string; taskId?: string }>;
  };
}

/** The automation fields the Team view reads. */
export interface TeamRoutine {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  workspaceId: string;
  triggers?: Array<{ type: string; enabled?: boolean }>;
  updatedAt?: number;
}

export interface TeamDeviceInput {
  id: string;
  name: string;
  role: "local" | "remote";
  status: string;
  /** The node id tasks routed to the device carry. */
  taskNodeId?: string | null;
  clientId?: string;
}

export type TeamMemberKind = "bot" | "agent" | "schedule" | "automation";
export type TeamMemberState = "needs" | "running" | "idle" | "off";

export type TeamOpenTarget =
  | { type: "bots" }
  | { type: "schedules" }
  | { type: "routine"; routineId: string };

export interface TeamRecentItem {
  id: string;
  title: string;
  statusLabel: string;
  at: number;
  taskId?: string;
}

export interface TeamMember {
  id: string;
  kind: TeamMemberKind;
  kindLabel: string;
  name: string;
  /** Role colour, when the role has one. */
  color?: string;
  state: TeamMemberState;
  /** One line under the name: what it is doing or waiting for. */
  status: string;
  /** What it is responsible for, in its own description or prompt. */
  description?: string;
  /** Short labelled facts: where it works, when it runs, how much it may do alone. */
  facts: Array<{ label: string; value: string }>;
  /** Queue items waiting on the user for this teammate. */
  waiting: AttentionItem[];
  recent: TeamRecentItem[];
  open: TeamOpenTarget;
  /** Scheduled tasks can be paused and resumed from here. */
  schedule?: { cronJobId: string; enabled: boolean };
  /** Agents and bots: their "May do alone" limit, set from here; none means no limit. */
  access?: { roleId: string; profileId?: string };
  lastActiveAt: number;
}

export interface TeamDevice {
  id: string;
  name: string;
  local: boolean;
  online: boolean;
  statusLabel: string;
  running: number;
  waiting: number;
}

export interface TeamModel {
  members: TeamMember[];
  devices: TeamDevice[];
}

const RECENT_LIMIT = 5;

const AUTONOMY_LABEL: Record<AgentAutonomyLevel, [string, string]> = {
  intern: ["zl15.team.autonomyIntern", "Intern"],
  specialist: ["zl15.team.autonomySpecialist", "Specialist"],
  lead: ["zl15.team.autonomyLead", "Lead"],
};

function autonomyLabel(level: AgentAutonomyLevel): string {
  const [key, fallback] = AUTONOMY_LABEL[level];
  return tr(key, fallback);
}

const TRIGGER_LABEL: Record<string, [string, string]> = {
  schedule: ["zl15.team.triggerSchedule", "on a schedule"],
  api: ["zl15.team.triggerApi", "when called from the API"],
  connector_event: ["zl15.team.triggerConnectorEvent", "on a connector event"],
  channel_event: ["zl15.team.triggerChannelEvent", "on a channel message"],
  mailbox_event: ["zl15.team.triggerMailboxEvent", "when mail arrives"],
  github_event: ["zl15.team.triggerGithubEvent", "on a GitHub event"],
  manual: ["zl15.team.triggerManual", "when you start it"],
};

function triggerLabel(type: string): string {
  const entry = TRIGGER_LABEL[type];
  return entry ? tr(entry[0], entry[1]) : tr("zl15.team.triggerDefault", "on an event");
}

const CRON_STATUS_LABEL: Record<string, [string, string]> = {
  ok: ["zl15.team.cronDone", "Done"],
  partial_success: ["zl15.team.cronPartlyDone", "Partly done"],
  needs_user_action: ["zl15.team.cronNeedsYou", "Needs you"],
  error: ["zl15.team.cronFailed", "Failed"],
  skipped: ["zl15.team.cronSkipped", "Skipped"],
  timeout: ["zl15.team.cronTimedOut", "Timed out"],
  cancelled: ["zl15.team.cronCancelled", "Cancelled"],
};

function cronStatusLabel(status: string): string {
  const entry = CRON_STATUS_LABEL[status];
  return entry ? tr(entry[0], entry[1]) : status;
}

function clip(text: string | undefined, max: number): string | undefined {
  const clean = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

// Reuse the locale data across roles and run histories, but pick up time zone
// changes on the next model build. Empty teams need no formatters.
function createWhenFormatter(now: number) {
  const today = new Date(now).toDateString();
  let clock: Intl.DateTimeFormat | undefined;
  let day: Intl.DateTimeFormat | undefined;
  return (timestamp: number): string => {
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime())) {
      return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
    }
    clock ??= new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
    const time = clock.format(date);
    if (today === date.toDateString()) return tr("zl15.team.todayAt", "today {time}", { time });
    day ??= new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    return `${day.format(date)} ${time}`;
  };
}

/** "Every 15 minutes", "Once, Oct 14 9:00 AM", or the cron expression. */
export function describeTeamSchedule(schedule: TeamSchedule): string {
  switch (schedule.kind) {
    case "at": {
      const when = new Date(schedule.atMs).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
      return tr("zl15.team.onceAt", "Once, {when}", { when });
    }
    case "every":
      return `${
        schedule.everyMs < 60_000
          ? tr("zl15.team.everySeconds", "Every {n} seconds", {
              n: Math.round(schedule.everyMs / 1000),
            })
          : describeEveryUnit(schedule.everyMs)
      }`;
    case "daily": {
      const time = new Date(schedule.atMs).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      return tr("zl15.team.dailyAt", "Every day at {time}", { time });
    }
    case "weekdays": {
      const time = new Date(schedule.atMs).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      return tr("zl15.team.weekdaysAt", "Weekdays at {time}", { time });
    }
    case "weekly": {
      const days = [
        tr("zl15.team.dayMon", "Mon"),
        tr("zl15.team.dayTue", "Tue"),
        tr("zl15.team.dayWed", "Wed"),
        tr("zl15.team.dayThu", "Thu"),
        tr("zl15.team.dayFri", "Fri"),
        tr("zl15.team.daySat", "Sat"),
        tr("zl15.team.daySun", "Sun"),
      ];
      const day = days[(schedule.weekday ?? 0) % 7];
      const time = new Date(schedule.atMs).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      return tr("zl15.team.weeklyAt", "Every {day} at {time}", { day, time });
    }
    case "monthly": {
      const dom = Math.min(Math.max(schedule.dayOfMonth ?? 1, 1), 28);
      const time = new Date(schedule.atMs).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      return tr("zl15.team.monthlyAt", "Monthly on day {day} at {time}", {
        day: String(dom),
        time,
      });
    }
    case "cron":
      return schedule.tz ? `Cron ${schedule.expr} (${schedule.tz})` : `Cron ${schedule.expr}`;
  }
}

function taskStatusLabel(task: Task, waiting: boolean): string {
  const snapshot = { ...task, status: deriveCanonicalTaskStatus(task) };
  const outcome = classifyRunOutcome(snapshot);
  if (outcome.exitCode !== null) return outcome.label;
  if (waiting && canRespondToTaskRequest(snapshot)) return tr("zl15.common.needsYou", "Needs you");
  return classifyTaskActivity(task)?.label ?? outcome.label;
}

/** A user-made bot, as opposed to a built-in or template-backed role. */
function isBotRole(role: TeamRole): boolean {
  return (
    role.isSystem !== true &&
    role.roleKind !== "system" &&
    role.roleKind !== "persona_template" &&
    !role.sourceTemplateId
  );
}

function plural(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many;
}
function describeEveryUnit(everyMs: number): string {
  const units: Array<[number, [string, string]]> = [
    [86_400_000, ["zl15.team.unitDay", "day"]],
    [3_600_000, ["zl15.team.unitHour", "hour"]],
    [60_000, ["zl15.team.unitMinute", "minute"]],
  ];
  const unit = units.find(([size]) => everyMs >= size);
  if (unit) {
    const [size, [key, fallback]] = unit;
    const count = Math.round(everyMs / size);
    const name = tr(key, fallback);
    return count <= 1
      ? tr("zl15.team.everyUnit", "Every {unit}", { unit: name })
      : tr("zl15.team.everyUnits", "Every {n} {unit}s", { n: String(count), unit: name });
  }
  return tr("zl15.team.everySeconds", "Every {n} seconds", {
    n: Math.max(1, Math.round(everyMs / 1000)),
  });
}
export function buildTeamModel(input: {
  roles: readonly TeamRole[];
  cronJobs: readonly TeamCronJob[];
  routines: readonly TeamRoutine[];
  devices: readonly TeamDeviceInput[];
  tasks: readonly Task[];
  attention: readonly AttentionItem[];
  workspaceNames: ReadonlyMap<string, string>;
  localLabel: string;
  now: number;
}): TeamModel {
  const formatWhen = createWhenFormatter(input.now);
  const roots = input.tasks.filter((task) => !task.parentTaskId);
  const tasksById = new Map(input.tasks.map((task) => [task.id, task]));
  const attention = input.attention.filter((item) => {
    if (!item.taskId || (item.kind !== "approval" && item.kind !== "question")) return true;
    const task = tasksById.get(item.taskId);
    return !task || canRespondToTaskRequest(task);
  });
  const tasksByRole = new Map<string, Task[]>();
  for (const task of roots) {
    const roleId = task.assignedAgentRoleId;
    if (roleId == null) continue;
    const tasks = tasksByRole.get(roleId) ?? [];
    tasks.push(task);
    tasksByRole.set(roleId, tasks);
  }
  const waitingByTask = new Map<string, AttentionItem[]>();
  const waitingByRole = new Map<string, AttentionItem[]>();
  for (const item of attention) {
    if (item.taskId) {
      const waiting = waitingByTask.get(item.taskId) ?? [];
      waiting.push(item);
      waitingByTask.set(item.taskId, waiting);
    }
    // Explicit owners include delegating roles. Only an absent owner list
    // falls back to the session's own assignee.
    const assignee = item.taskId ? tasksById.get(item.taskId)?.assignedAgentRoleId : undefined;
    const owners = item.ownerAgentRoleIds ? new Set(item.ownerAgentRoleIds) : [assignee];
    for (const roleId of owners) {
      if (roleId == null) continue;
      const waiting = waitingByRole.get(roleId) ?? [];
      waiting.push(item);
      waitingByRole.set(roleId, waiting);
    }
  }
  const project = (workspaceId: string) =>
    input.workspaceNames.get(workspaceId) ?? tr("zl15.common.noProject", "No project");

  const members: TeamMember[] = [];

  // Agent roles: bots you made, plus built-in agents that have work or check in on their own.
  for (const role of input.roles) {
    if (!role.isActive) continue;
    const roleTasks = (tasksByRole.get(role.id) ?? []).sort(
      (a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt),
    );
    const bot = isBotRole(role);
    if (!bot && !role.heartbeatEnabled && roleTasks.length === 0) continue;

    const waiting = waitingByRole.get(role.id) ?? [];
    const running = roleTasks.find((task) => classifyTaskActivity(task)?.category === "running");
    const lastWorkAt = roleTasks[0]?.updatedAt || 0;
    const lastCheckInAt = role.lastHeartbeatAt || 0;
    const lastActiveAt = Math.max(lastWorkAt, lastCheckInAt);
    let state: TeamMemberState = "idle";
    // A Heartbeat check-in is not work; say which one happened last.
    let status = lastWorkAt
      ? tr("zl15.team.lastActive", "Last active {when}", { when: formatWhen(lastWorkAt) })
      : lastCheckInAt
        ? tr("zl15.team.lastCheckedIn", "Last checked in {when}", {
            when: formatWhen(lastCheckInAt),
          })
        : tr("zl15.team.noWorkYet", "No work yet");
    if (role.autoPausedAt) {
      state = "off";
      status = tr("zl15.team.pausedBudget", "Paused: monthly budget reached");
    } else if (waiting.length > 0) {
      state = "needs";
      status = tr("zl15.team.waitingOnYou", "Waiting on you · {n} {labels}", {
        n: String(waiting.length),
        labels: plural(waiting.length, "decision"),
      });
    } else if (running) {
      state = "running";
      status = tr("zl15.team.runningTitle", "Running {title}", {
        title: clip(running.title, 60) ?? tr("zl15.team.aSession", "a session"),
      });
    } else if (role.heartbeatStatus === "running") {
      state = "running";
      status = tr("zl15.team.checkingInNow", "Checking in now");
    }

    const facts: TeamMember["facts"] = [];
    if (role.autonomyLevel) {
      // The level sets check-in pacing and who leads shared work; it grants no access. What an
      // agent may do alone is its access limit, set in the panel.
      facts.push({
        label: tr("zl15.team.factSeniority", "Seniority"),
        value: autonomyLabel(role.autonomyLevel),
      });
    }
    if (role.heartbeatEnabled) {
      const minutes = role.pulseEveryMinutes || role.heartbeatIntervalMinutes || 15;
      facts.push({
        label: tr("zl15.team.factChecksIn", "Checks in"),
        value: describeEveryUnit(minutes * 60_000),
      });
    }

    members.push({
      id: `role:${role.id}`,
      kind: bot ? "bot" : "agent",
      kindLabel: bot ? tr("zl15.team.kindBot", "Bot") : tr("zl15.team.kindAgent", "Agent"),
      name: role.displayName || role.name,
      color: role.color,
      state,
      status,
      description: clip(role.description, 280),
      facts,
      waiting,
      recent: roleTasks.slice(0, RECENT_LIMIT).map((task) => ({
        id: task.id,
        taskId: task.id,
        title: clip(task.title, 90) ?? tr("zl15.team.session", "Session"),
        statusLabel: taskStatusLabel(task, waitingByTask.has(task.id)),
        at: task.updatedAt || task.createdAt,
      })),
      open: { type: "bots" },
      access: {
        roleId: role.id,
        ...(role.accessProfileId ? { profileId: role.accessProfileId } : {}),
      },
      lastActiveAt,
    });
  }

  // Scheduled tasks. Jobs compiled from an automation's schedule belong to that automation.
  const agentNames = new Map(input.roles.map((role) => [role.id, role.displayName || role.name]));
  for (const job of input.cronJobs) {
    if (job.workflowRoutineId) continue;
    const history = job.state.runHistory ?? [];
    const waiting: AttentionItem[] = [];
    const seen = new Set<string>();
    for (const entry of history) {
      if (!entry.taskId) continue;
      for (const item of waitingByTask.get(entry.taskId) ?? []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        waiting.push(item);
      }
    }
    let state: TeamMemberState = "idle";
    let status = job.state.nextRunAtMs
      ? tr("zl15.team.nextRun", "Next run {when}", { when: formatWhen(job.state.nextRunAtMs) })
      : tr("zl15.team.noRunScheduled", "No run scheduled");
    if (!job.enabled) {
      state = "off";
      status = tr("zl15.team.paused", "Paused");
    } else if (waiting.length > 0 || job.state.lastStatus === "needs_user_action") {
      state = "needs";
      status =
        waiting.length > 0
          ? tr("zl15.team.waitingOnYou", "Waiting on you · {n} {labels}", {
              n: String(waiting.length),
              labels: plural(waiting.length, "decision"),
            })
          : tr("zl15.team.lastRunNeedsYou", "Last run needs you");
    } else if (job.state.runningAtMs) {
      state = "running";
      status = tr("zl15.team.runningNow", "Running now");
    }

    const facts: TeamMember["facts"] = [
      { label: tr("zl15.team.factRuns", "Runs"), value: describeTeamSchedule(job.schedule) },
      { label: tr("zl15.team.factProject", "Project"), value: project(job.workspaceId) },
      {
        label: tr("zl15.team.factMayDoAlone", "May do alone"),
        value: getAccessProfileLabel(job.accessProfileId),
      },
    ];
    const owner = job.assignedAgentRoleId ? agentNames.get(job.assignedAgentRoleId) : undefined;
    if (owner) facts.push({ label: tr("zl15.team.factDoneBy", "Done by"), value: owner });

    members.push({
      id: `cron:${job.id}`,
      kind: "schedule",
      kindLabel: tr("zl15.team.kindSchedule", "Schedule"),
      name: job.name,
      state,
      status,
      description: clip(job.description || job.taskPrompt, 280),
      facts,
      waiting,
      recent: history.slice(0, RECENT_LIMIT).map((entry, index) => ({
        id: `${job.id}:${entry.runAtMs}:${index}`,
        taskId: entry.taskId,
        title: formatWhen(entry.runAtMs),
        statusLabel: cronStatusLabel(entry.status),
        at: entry.runAtMs,
      })),
      open: { type: "schedules" },
      schedule: { cronJobId: job.id, enabled: job.enabled },
      lastActiveAt: Math.max(job.state.lastRunAtMs || 0, job.state.runningAtMs || 0),
    });
  }

  // Automations (Automation Studio flows and prompt routines).
  for (const routine of input.routines) {
    const triggers = (routine.triggers ?? []).filter((trigger) => trigger.enabled !== false);
    const when = [...new Set(triggers.map((trigger) => triggerLabel(trigger.type)))];
    members.push({
      id: `routine:${routine.id}`,
      kind: "automation",
      kindLabel: tr("zl15.team.kindAutomation", "Automation"),
      name: routine.name,
      state: routine.enabled ? "idle" : "off",
      status: routine.enabled
        ? when.length > 0
          ? tr("zl15.team.runsWhen", "Runs {when}", { when: when.join(", ") })
          : tr("zl15.team.runsWhenYouStartIt", "Runs when you start it")
        : tr("zl15.team.off", "Off"),
      description: clip(routine.description, 280),
      facts: [
        { label: tr("zl15.team.factProject", "Project"), value: project(routine.workspaceId) },
      ],
      waiting: [],
      recent: [],
      open: { type: "routine", routineId: routine.id },
      lastActiveAt: routine.updatedAt || 0,
    });
  }

  const STATE_ORDER: Record<TeamMemberState, number> = { needs: 0, running: 1, idle: 2, off: 3 };
  members.sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      b.lastActiveAt - a.lastActiveAt ||
      a.name.localeCompare(b.name),
  );

  // Devices: this machine, then every remote device the app manages. Tasks name their device
  // by node id, which differs from the device id.
  const devicesByNode = indexDevicesByNode(
    input.devices.filter((device) => device.role === "remote"),
  );
  const deviceOf = (task: Task) =>
    isLocalTaskNode(task.targetNodeId)
      ? undefined
      : (devicesByNode.get(task.targetNodeId as string)?.id ?? task.targetNodeId);
  const running = (deviceId?: string) =>
    roots.filter(
      (task) => deviceOf(task) === deviceId && classifyTaskActivity(task)?.category === "running",
    ).length;
  const waiting = (deviceId?: string) =>
    attention.filter((item) =>
      deviceId ? item.place.deviceId === deviceId : item.place.kind === "local" && item.taskId,
    ).length;
  const devices: TeamDevice[] = [
    {
      id: "local",
      name: input.localLabel,
      local: true,
      online: true,
      statusLabel: tr("zl15.team.thisDevice", "This device"),
      running: running(undefined),
      waiting: waiting(undefined),
    },
    ...input.devices
      .filter((device) => device.role === "remote")
      .map((device) => {
        const online = device.status === "connected";
        const statusLabel = online
          ? tr("zl15.team.online", "Online")
          : device.status === "disconnected"
            ? tr("zl15.team.offline", "Offline")
            : device.status === "error"
              ? "Connection problem"
              : device.status === "reconnecting"
                ? REMOTE_OFFLINE_LABEL
                : "Connecting";
        return {
          id: device.id,
          name: device.name,
          local: false,
          online,
          statusLabel,
          running: running(device.id),
          waiting: waiting(device.id),
        };
      }),
  ];

  return { members, devices };
}

/** "OB" for "Ops bot", "W" for "Weekly". */
export function teamInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0][0] : words[0][0] + words[1][0];
  return letters.toLocaleUpperCase();
}
