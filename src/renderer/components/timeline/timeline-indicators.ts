import type { TaskEvent } from "../../../shared/types";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Bot,
  Check,
  Circle,
  FileOutput,
  FileText,
  Link2,
  ListTree,
  Loader2,
  Package,
  Play,
  RotateCcw,
  Search,
  Shield,
  Terminal,
  Wrench,
} from "lucide-react";
import { getEffectiveTaskEventType } from "../../utils/task-event-compat";
import { isSkillToolName } from "../../utils/timeline-tool-labels";
import { tr } from "../../i18n";

export type TimelineIndicatorTone = "neutral" | "active" | "success" | "warning" | "error";

export interface TimelineIndicatorSpec {
  icon: LucideIcon;
  tone: TimelineIndicatorTone;
  spin?: boolean;
  label: string;
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function resolveStage(payload: unknown): string {
  const obj = asObject(payload);
  const raw = typeof obj.stage === "string" ? obj.stage.trim().toUpperCase() : "";
  return raw;
}

function resolveGroupLabel(payload: unknown): string {
  const obj = asObject(payload);
  const raw = typeof obj.groupLabel === "string" ? obj.groupLabel.trim() : "";
  return raw;
}

function isSkillReadToolEvent(event: TaskEvent): boolean {
  const effectiveType = getEffectiveTaskEventType(event);
  if (effectiveType !== "tool_call" && effectiveType !== "tool_result") return false;

  const payload = asObject(event.payload);
  const tool = typeof payload.tool === "string" ? payload.tool.trim() : "";
  if (isSkillToolName(tool)) return true;

  if (tool !== "read_file" && tool !== "read_files") return false;
  const input = asObject(payload.input);
  const result = asObject(payload.result);
  const path =
    (typeof input.path === "string" && input.path.trim()) ||
    (typeof result.path === "string" && result.path.trim()) ||
    "";
  if (/\/?SKILL\.md$/i.test(path)) return true;

  if (Array.isArray(result.files)) {
    return result.files.some((entry) => {
      const obj = asObject(entry);
      return typeof obj.path === "string" && /\/?SKILL\.md$/i.test(obj.path.trim());
    });
  }

  return false;
}

export function resolveTimelineGroupId(event: TaskEvent): string | null {
  if (typeof event.groupId === "string" && event.groupId.trim().length > 0) {
    return event.groupId.trim();
  }
  const payload = asObject(event.payload);
  if (typeof payload.groupId === "string" && payload.groupId.trim().length > 0) {
    return payload.groupId.trim();
  }
  return null;
}

export function shouldShowTimelineBranchStub(event: TaskEvent): boolean {
  const groupId = resolveTimelineGroupId(event);
  if (!groupId) return false;
  return !groupId.toLowerCase().startsWith("stage:");
}

export interface ResolveTimelineIndicatorOptions {
  /** When true, past progress events show as completed (no spinner) instead of in-progress */
  isTaskCompleted?: boolean;
}

export function resolveTimelineIndicator(
  event: TaskEvent,
  options?: ResolveTimelineIndicatorOptions,
): TimelineIndicatorSpec {
  const effectiveType = getEffectiveTaskEventType(event);
  const isTaskCompleted = options?.isTaskCompleted ?? false;

  if (event.type === "timeline_group_started") {
    if (isTaskCompleted) {
      return {
        icon: Check,
        tone: "success",
        label: tr("zl12.timeline.stageCompleted", "Stage completed"),
      };
    }
    const stage = resolveStage(event.payload);
    const groupLabel = resolveGroupLabel(event.payload);
    const isSubStage = groupLabel && groupLabel.toUpperCase() !== stage;
    const subStageLabel = isSubStage ? groupLabel : null;
    switch (stage) {
      case "DISCOVER":
        return {
          icon: Search,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.discoverStage", "Discover stage started"),
        };
      case "BUILD":
        return {
          icon: Terminal,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.buildStage", "Build stage started"),
        };
      case "VERIFY":
        return {
          icon: Shield,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.verifyStage", "Verify stage started"),
        };
      case "FIX":
        return {
          icon: Wrench,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.fixStage", "Fix stage started"),
        };
      case "DELIVER":
        return {
          icon: Package,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.deliverStage", "Deliver stage started"),
        };
      default:
        return {
          icon: Play,
          tone: "active",
          label: subStageLabel ?? tr("zl12.timeline.groupStarted", "Group started"),
        };
    }
  }

  if (event.type === "timeline_group_finished") {
    const payload = asObject(event.payload);
    const status = event.status ?? payload.status;
    if (status === "cancelled") {
      return {
        icon: AlertTriangle,
        tone: "error",
        label: tr("zl12.timeline.groupCancelled", "Group cancelled"),
      };
    }
    if (status === "failed" || status === "blocked") {
      return {
        icon: AlertTriangle,
        tone: "error",
        label: tr("zl12.timeline.groupFailed", "Group failed"),
      };
    }
    return {
      icon: Check,
      tone: "success",
      label: tr("zl12.timeline.groupFinished", "Group finished"),
    };
  }

  if (event.type === "timeline_error") {
    const payload = asObject(event.payload);
    const legacyType =
      typeof event.legacyType === "string"
        ? event.legacyType
        : typeof payload.legacyType === "string"
          ? payload.legacyType
          : "";
    // A write that timed out or lost its connection may have taken effect: not a plain failure.
    if (legacyType === "tool_error" && payload.outcome === "unknown") {
      return {
        icon: AlertTriangle,
        tone: "warning",
        label: tr("zl12.timeline.outcomeUnknown", "Outcome unknown"),
      };
    }
    return {
      icon: AlertTriangle,
      tone: "error",
      label:
        legacyType === "tool_error"
          ? tr("zl12.timeline.toolError", "Tool error")
          : tr("zl12.timeline.error", "Error"),
    };
  }

  if (effectiveType === "verification_started") {
    return {
      icon: Shield,
      tone: "active",
      label: tr("zl12.timeline.verificationStarted", "Verification started"),
    };
  }

  if (effectiveType === "verification_passed") {
    return {
      icon: Shield,
      tone: "success",
      label: tr("zl12.timeline.verificationPassed", "Verification passed"),
    };
  }

  if (
    effectiveType === "verification_failed" ||
    effectiveType === "verification_pending_user_action"
  ) {
    return {
      icon: Shield,
      tone: "warning",
      label: tr("zl12.timeline.verificationNeedsAttention", "Verification requires attention"),
    };
  }

  if (effectiveType === "approval_requested") {
    return {
      icon: Shield,
      tone: "warning",
      label: tr("zl12.timeline.approvalRequested", "Approval requested"),
    };
  }

  if (effectiveType === "retry_started") {
    return {
      icon: RotateCcw,
      tone: "active",
      label: tr("zl12.timeline.retryStarted", "Retry started"),
    };
  }

  if (effectiveType === "context_compaction_started") {
    return {
      icon: ListTree,
      tone: "active",
      spin: true,
      label: tr("zl12.timeline.contextCompacting", "Context automatically compacting"),
    };
  }

  if (effectiveType === "context_compaction_completed" || effectiveType === "context_summarized") {
    return {
      icon: ListTree,
      tone: "success",
      label: tr("zl12.timeline.contextCompacted", "Context automatically compacted"),
    };
  }

  if (effectiveType === "context_compaction_failed") {
    return {
      icon: ListTree,
      tone: "error",
      label: tr("zl12.timeline.contextCompactionFailed", "Context compaction failed"),
    };
  }

  if (isSkillReadToolEvent(event)) {
    const completed = effectiveType === "tool_result" || isTaskCompleted;
    return {
      icon: Package,
      tone: completed ? "success" : "active",
      label: completed
        ? tr("zl12.timeline.skillRead", "Skill read")
        : tr("zl12.timeline.readingSkill", "Reading skill"),
    };
  }

  if (
    event.type === "timeline_step_finished" &&
    (event.status === "failed" || event.status === "blocked")
  ) {
    return {
      icon: AlertTriangle,
      tone: "error",
      label: tr("zl12.timeline.stepFailed", "Step failed"),
    };
  }

  if (event.type === "timeline_step_finished" && event.status === "cancelled") {
    return {
      icon: AlertTriangle,
      tone: "error",
      label: tr("zl12.timeline.stepCancelled", "Step cancelled"),
    };
  }

  if (effectiveType === "step_failed" || effectiveType === "error") {
    return { icon: AlertTriangle, tone: "error", label: tr("zl12.timeline.error", "Error") };
  }

  if (
    event.type === "timeline_step_finished" &&
    (event.status === "completed" || event.status === "skipped")
  ) {
    return {
      icon: Check,
      tone: "success",
      label: tr("zl12.timeline.stepCompleted", "Step completed"),
    };
  }

  if (effectiveType === "step_completed" || effectiveType === "task_completed") {
    return { icon: Check, tone: "success", label: tr("zl12.timeline.completed", "Completed") };
  }

  if (
    event.type === "timeline_step_updated" ||
    effectiveType === "progress_update" ||
    effectiveType === "executing"
  ) {
    if (isTaskCompleted) {
      return { icon: Check, tone: "success", label: tr("zl12.timeline.completed", "Completed") };
    }
    return {
      icon: Loader2,
      tone: "active",
      spin: true,
      label: tr("zl12.timeline.inProgress", "In progress"),
    };
  }

  if (event.type === "timeline_step_started" || effectiveType === "step_started") {
    if (isTaskCompleted) {
      return {
        icon: Check,
        tone: "success",
        label: tr("zl12.timeline.stepCompleted", "Step completed"),
      };
    }
    return { icon: Play, tone: "active", label: tr("zl12.timeline.stepStarted", "Step started") };
  }

  if (event.type === "timeline_evidence_attached" || effectiveType === "citations_collected") {
    return {
      icon: Link2,
      tone: "neutral",
      label: tr("zl12.timeline.evidenceAttached", "Evidence attached"),
    };
  }

  if (effectiveType === "artifact_created") {
    return {
      icon: FileOutput,
      tone: "neutral",
      label: tr("zl12.timeline.fileCreated", "File created"),
    };
  }

  if (
    effectiveType === "file_created" ||
    effectiveType === "file_modified" ||
    effectiveType === "file_deleted"
  ) {
    return {
      icon: FileText,
      tone: "neutral",
      label: tr("zl12.timeline.fileChange", "File change"),
    };
  }

  if (effectiveType === "agent_spawn_requested") {
    return {
      icon: Bot,
      tone: "active",
      label: tr("zl12.timeline.agentCreating", "Creating an agent"),
    };
  }

  if (effectiveType === "agent_spawned") {
    return {
      icon: Bot,
      tone: "neutral",
      label: tr("zl12.timeline.agentCreated", "Created an agent"),
    };
  }

  if (effectiveType === "agent_failed") {
    return { icon: Bot, tone: "error", label: tr("zl12.timeline.agentFailed", "Agent failed") };
  }

  if (effectiveType === "agent_completed") {
    return {
      icon: Bot,
      tone: "success",
      label: tr("zl12.timeline.agentFinished", "Agent finished"),
    };
  }

  if (
    effectiveType === "agent_message" ||
    effectiveType === "agent_follow_up_scheduled" ||
    effectiveType === "agent_follow_up_started"
  ) {
    return { icon: Bot, tone: "neutral", label: tr("zl12.timeline.agentMessage", "Agent message") };
  }

  if (
    effectiveType === "agent_interrupt_requested" ||
    effectiveType === "agent_interrupt_confirmed"
  ) {
    return {
      icon: Bot,
      tone: "warning",
      label: tr("zl12.timeline.agentInterruption", "Agent interruption"),
    };
  }

  return { icon: Circle, tone: "neutral", label: tr("zl12.timeline.event", "Event") };
}
