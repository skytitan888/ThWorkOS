import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Bell,
  Check,
  ClipboardList,
  Copy,
  MessagesSquare,
  PanelRightClose,
  Settings2,
} from "lucide-react";
import { BotWorkDialog, type BotWorkDialogTab } from "./BotWorkDialog";
import { BotComputerSection } from "./BotComputerSection";
import { BOT_PROFILE_UPDATED_EVENT } from "./BotProfileDialog";
import { normalizeBotWorksOn } from "../../shared/bot-computer";
import { BotMemorySection } from "./BotMemorySection";
import { BotCapabilitySection } from "./BotCapabilitySection";
import { BOT_NOTIFICATION_POLICY_UPDATED_EVENT } from "./BotNotificationPanel";
import { hasHostMethods } from "../host/browser-capabilities";
import { BotMascot } from "./bot-mascot/BotMascot";
import {
  mascotExpressionForConversation,
  mascotExpressionForTaskStatus,
} from "./bot-mascot/mascot-expressions";
import { resolveBotMascot } from "../../shared/bot-mascots";
import { DEFAULT_BOT_COLOR } from "../utils/bot-colors";
import { botAttentionItems, withQueueNeedsYou } from "../utils/bot-attention";
import { useAttentionSnapshot } from "../hooks/useAttentionSnapshot";
import { formatBotUsage, useBotUsage } from "../hooks/useBotUsage";
import { useBotCapabilities } from "../hooks/useBotCapabilities";
import type { BotNotificationPolicy, BotWorkView, Task, TaskStatus } from "../../shared/types";
import type { BotConversationProjection } from "../../shared/bot-lifecycle";
import type { AgentRoleData } from "../../electron/preload";
import "./BotDetailsRail.css";
import { tr, useI18n } from "../i18n";

export interface BotDetailsRailProps {
  task: Task;
  /**
   * Bot conversations have a durable collaboration projection that can be
   * ahead of the compatibility task row (for example, a completed-looking
   * row while a teammate reply is still pending). Keep the inspector on that
   * same projection as the conversation header when it is available.
   */
  conversationProjection?: Pick<
    BotConversationProjection,
    "state" | "stateLabel" | "stateDetail" | "activityLabel"
  > | null;
  onEdit?: () => void;
  onOpenHistory?: () => void;
  onClose?: () => void;
  /** Opens a task from the bot's work view. */
  onSelectTask?: (taskId: string | null) => void;
}

/**
 * The status pill used a single hard-coded green, which read as "healthy" even
 * for failures. Map each status onto a tone so the colour matches the meaning.
 */
export function getBotStatusTone(status: TaskStatus | string): "busy" | "good" | "bad" | "idle" {
  switch (status) {
    case "working":
    case "waiting":
    case "planning":
    case "executing":
      return "busy";
    case "completed":
      return "good";
    case "failed":
    case "blocked":
    case "needs_input":
    case "interrupted":
      return "bad";
    default:
      return "idle";
  }
}

export function getBotStatusLabel(status: TaskStatus | string): string {
  switch (status) {
    case "working":
      return tr("views.botsrail.statusWorkingTeam", "Working with the team");
    case "waiting":
      return tr("views.botsrail.statusWaitingTeammate", "Waiting on a teammate");
    case "needs_input":
      return tr("views.botsrail.statusNeedsInput", "Needs your input");
    case "pending":
    case "queued":
      return tr("views.botsrail.statusReady", "Ready to start");
    case "planning":
    case "executing":
      return tr("views.botsrail.statusWorking", "Working");
    case "paused":
    case "blocked":
    case "interrupted":
      return tr("views.botsrail.statusNeedsInput2", "Needs input");
    case "completed":
      return tr("views.botsrail.statusFinished", "Finished");
    case "failed":
      return tr("views.botsrail.statusFailed", "Failed");
    case "cancelled":
      return tr("views.botsrail.statusCancelled", "Cancelled");
    default:
      return tr("views.botsrail.statusIdle", "Ready");
  }
}

export function getBotConversationStatusLabel(
  taskStatus: TaskStatus | string,
  projection?:
    | (Pick<BotConversationProjection, "state" | "stateLabel"> &
        Partial<Pick<BotConversationProjection, "activityLabel">>)
    | null,
): string {
  const activityLabel = projection?.activityLabel?.trim();
  if (
    activityLabel &&
    (projection?.state === "working" ||
      projection?.state === "waiting" ||
      projection?.state === "needs_input" ||
      projection?.state === "failed")
  ) {
    return activityLabel;
  }
  return projection?.stateLabel || getBotStatusLabel(taskStatus);
}

export function BotDetailsRail({
  task,
  conversationProjection,
  onEdit,
  onOpenHistory,
  onClose,
  onSelectTask,
}: BotDetailsRailProps) {
  const { t } = useI18n();
  const [role, setRole] = useState<AgentRoleData | null>(null);
  const [policy, setPolicy] = useState<BotNotificationPolicy | null>(null);
  const [policyUnavailable, setPolicyUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storeWorkCounts, setWorkCounts] = useState<Record<BotWorkView, number> | null>(null);
  const attention = useAttentionSnapshot(true);
  const [workTab, setWorkTab] = useState<BotWorkDialogTab | null>(null);
  const [workToken, setWorkToken] = useState(0);
  const copyResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roleId = task.assignedAgentRoleId || "";
  const botName = role?.displayName || task.assignedAgentRoleId || "Bot";
  const description = role?.description?.trim() || "";
  const conversationStatusLabel = getBotConversationStatusLabel(
    task.status,
    conversationProjection,
  );
  const conversationStatusTone = conversationProjection
    ? getBotStatusTone(conversationProjection.state)
    : getBotStatusTone(task.status);
  const mascot = resolveBotMascot(role?.icon);
  const mascotExpression = conversationProjection
    ? mascotExpressionForConversation(conversationProjection.state)
    : mascotExpressionForTaskStatus(task.status);
  // Only offer the expand affordance for descriptions long enough to be clamped.
  const descriptionIsLong = useMemo(() => description.length > 180, [description]);

  useEffect(() => {
    let cancelled = false;
    if (!roleId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void Promise.all([
      window.electronAPI.getAgentRole(roleId),
      window.electronAPI.getBotNotificationPolicy(roleId).catch(() => "failed" as const),
    ])
      .then(([loadedRole, loadedPolicy]) => {
        if (cancelled) return;
        setRole(loadedRole || null);
        // A failed read must not pose as the defaults: that would show switches the user
        // turned off as on, and let them be saved from a guess.
        setPolicyUnavailable(loadedPolicy === "failed");
        setPolicy(
          loadedPolicy === "failed"
            ? null
            : loadedPolicy || {
                agentRoleId: roleId,
                onFinish: true,
                onInputRequired: true,
                updatedAt: 0,
              },
        );
        setError(null);
      })
      .catch((cause) => {
        if (!cancelled)
          setError(
            cause instanceof Error
              ? cause.message
              : t("views.botsrail.loadFailed", "Could not load bot details."),
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roleId, task.id]);

  useEffect(() => {
    setDescriptionExpanded(false);
  }, [roleId]);

  // An edit in the bot dialog (such as Works on) shows here right away.
  useEffect(() => {
    const onUpdated = (event: Event) => {
      const updated = (event as CustomEvent<AgentRoleData>).detail;
      if (updated?.id === roleId) setRole(updated);
    };
    window.addEventListener(BOT_PROFILE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(BOT_PROFILE_UPDATED_EVENT, onUpdated);
  }, [roleId]);

  // The bot's work at a glance; the full view opens in the work dialog.
  const workAvailable = Boolean(onSelectTask && task.workspaceId && hasHostMethods("listBotWork"));
  const usage = useBotUsage(task.workspaceId, roleId || undefined, task.updatedAt);
  const usageLine = usage ? formatBotUsage(usage) : null;
  // What it can do: re-read after a profile edit, a closed work dialog or a finished turn.
  const capabilities = useBotCapabilities(
    task.workspaceId,
    roleId || undefined,
    `${role?.updatedAt ?? 0}:${workToken}:${task.updatedAt}`,
  );
  const [memorySaved, setMemorySaved] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!workAvailable || !roleId) return;
    let cancelled = false;
    void window.electronAPI
      .listBotWork({
        workspaceId: task.workspaceId,
        agentRoleId: roleId,
        view: "needs_you",
        limit: 1,
      })
      .then((page) => {
        if (!cancelled) setWorkCounts(page.counts);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workAvailable, roleId, task.workspaceId, task.status, workToken]);

  // "Needs you" comes from the shared queue, so it matches Bots home, Today and the bell.
  const workCounts = useMemo(
    () =>
      attention.fromQueue
        ? withQueueNeedsYou(
            storeWorkCounts,
            botAttentionItems(attention.items, { workspaceId: task.workspaceId, botId: roleId })
              .length,
          )
        : storeWorkCounts,
    [attention, roleId, storeWorkCounts, task.workspaceId],
  );

  // The Setup tab edits the same toggles; follow its changes.
  useEffect(() => {
    const onUpdated = (event: Event) => {
      const updated = (event as CustomEvent<BotNotificationPolicy>).detail;
      if (updated?.agentRoleId === roleId) setPolicy(updated);
    };
    window.addEventListener(BOT_NOTIFICATION_POLICY_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(BOT_NOTIFICATION_POLICY_UPDATED_EVENT, onUpdated);
  }, [roleId]);

  useEffect(() => {
    return () => {
      if (copyResetRef.current) clearTimeout(copyResetRef.current);
    };
  }, []);

  const updatePolicy = async (
    patch: Partial<Pick<BotNotificationPolicy, "onFinish" | "onInputRequired">>,
  ) => {
    if (!roleId || !window.electronAPI.updateBotNotificationPolicy) return;
    setSavingPolicy(true);
    try {
      const updated = await window.electronAPI.updateBotNotificationPolicy({
        agentRoleId: roleId,
        ...patch,
      });
      setPolicy(updated);
      window.dispatchEvent(
        new CustomEvent(BOT_NOTIFICATION_POLICY_UPDATED_EVENT, { detail: updated }),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("views.botsrail.saveFailed", "Could not save notification settings."),
      );
    } finally {
      setSavingPolicy(false);
    }
  };

  const copyBotLink = async () => {
    if (!roleId) return;
    try {
      await navigator.clipboard.writeText(`cowork://bots/${roleId}`);
      setCopied(true);
      if (copyResetRef.current) clearTimeout(copyResetRef.current);
      copyResetRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(t("views.botsrail.copyFailed", "Could not copy the bot link."));
    }
  };

  return (
    <aside className="bot-details-rail" aria-label={t("views.botsrail.aria", "Bot details")}>
      <header className="bot-details-rail-header">
        <span
          className="bot-details-rail-icon bot-details-rail-icon-mascot"
          /* Role colours are data, so they have to reach CSS as a variable. */
          style={{ "--bot-role-color": role?.color || DEFAULT_BOT_COLOR } as CSSProperties}
          aria-hidden="true"
        >
          <BotMascot mascot={mascot} size={34} expression={mascotExpression} />
        </span>
        <div className="bot-details-rail-heading">
          <span className="bot-details-eyebrow">{t("views.botsrail.eyebrow", "Bot")}</span>
          <h2 title={botName}>{botName}</h2>
        </div>
        <div className="bot-details-rail-header-actions">
          <button
            type="button"
            className="bot-details-icon-button"
            onClick={() => void copyBotLink()}
            aria-label={
              copied
                ? t("views.botsrail.linkCopied", "Bot link copied")
                : t("views.botsrail.copyLink", "Copy bot link")
            }
            title={
              copied
                ? t("views.botsrail.copied", "Copied")
                : t("views.botsrail.copyLink", "Copy bot link")
            }
            disabled={!roleId}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          {onEdit && (
            <button
              type="button"
              className="bot-details-icon-button"
              onClick={onEdit}
              aria-label={t("views.botsrail.edit", "Edit bot")}
              title={t("views.botsrail.edit", "Edit bot")}
            >
              <Settings2 size={14} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="bot-details-icon-button"
              onClick={onClose}
              aria-label={t("views.botsrail.hide", "Hide bot details")}
              title={t("views.botsrail.hidePanel", "Hide panel")}
            >
              <PanelRightClose size={15} />
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="bot-details-skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : null}

      {description ? (
        <div className="bot-details-description-block">
          <p className={`bot-details-description${descriptionExpanded ? " expanded" : ""}`}>
            {description}
          </p>
          {descriptionIsLong && (
            <button
              type="button"
              className="bot-details-link"
              aria-expanded={descriptionExpanded}
              onClick={() => setDescriptionExpanded((open) => !open)}
            >
              {descriptionExpanded
                ? t("views.botsrail.showLess", "Show less")
                : t("views.botsrail.showMore", "Show more")}
            </button>
          )}
        </div>
      ) : null}

      {roleId ? (
        <BotCapabilitySection
          summary={capabilities.summary}
          failed={capabilities.failed}
          memorySaved={memorySaved}
        />
      ) : null}

      {workAvailable && roleId ? (
        <section className="bot-details-section">
          <h3 className="bot-details-section-heading">
            <ClipboardList size={13} />
            <span>{t("views.botsrail.work", "Work")}</span>
          </h3>
          <div className="bot-details-work">
            {(
              [
                ["needs_you", t("views.botsrail.statNeedsYou", "Needs you")],
                ["working", t("views.botsrail.statWorking", "Working")],
                ["scheduled", t("views.botsrail.statScheduled", "Scheduled")],
              ] as const
            ).map(([view, label]) => (
              <button
                key={view}
                type="button"
                className={`bot-details-work-count${view === "needs_you" && (workCounts?.needs_you ?? 0) > 0 ? " attention" : ""}`}
                onClick={() => setWorkTab(view)}
              >
                <strong>{workCounts ? workCounts[view] : "–"}</strong>
                <span>{label}</span>
              </button>
            ))}
          </div>
          {usageLine ? (
            <p
              className="bot-details-usage"
              title={t(
                "views.botsrail.usageTitle",
                "Model calls by this bot's work in this workspace",
              )}
            >
              {t("views.botsrail.usageLine", "Last {days} days: {usage}", {
                days: String(usage?.days ?? ""),
                usage: usageLine,
              })}
            </p>
          ) : null}
          <button type="button" className="bot-details-link" onClick={() => setWorkTab("setup")}>
            {t("views.botsrail.responsibilities", "Responsibilities and setup")}
          </button>
        </section>
      ) : null}

      {roleId && role ? (
        <BotComputerSection
          taskId={task.id}
          botName={botName}
          worksOn={normalizeBotWorksOn(role.worksOn)}
          desktopHost={role.desktopHost}
          desktopGroup={role.desktopGroup}
        />
      ) : null}

      <section className="bot-details-section">
        <h3 className="bot-details-section-heading">
          <MessagesSquare size={13} />
          <span>{t("views.botsrail.conversation", "Current conversation")}</span>
        </h3>
        <div className="bot-details-conversation">
          <strong title={task.title || t("views.botsrail.conversationFallback", "Conversation")}>
            {task.title || t("views.botsrail.conversationFallback", "Conversation")}
          </strong>
          <span
            className={`bot-details-status ${conversationStatusTone}`}
            title={conversationProjection?.stateDetail}
          >
            {conversationStatusLabel}
          </span>
        </div>
        {onOpenHistory && (
          <button type="button" className="bot-details-link" onClick={onOpenHistory}>
            {t("views.botsrail.history", "View conversation history")}
          </button>
        )}
      </section>

      {roleId ? (
        <BotMemorySection
          botId={roleId}
          refreshKey={task.updatedAt}
          onCountChange={setMemorySaved}
        />
      ) : null}

      <section className="bot-details-section">
        <h3 className="bot-details-section-heading">
          <Bell size={13} />
          <span>{t("views.botsrail.notifications", "Notifications")}</span>
        </h3>
        <label className="bot-details-toggle-row">
          <span className="bot-details-toggle-copy">
            <strong>{t("views.botsrail.onFinish", "When finished")}</strong>
            <small>
              {t("views.botsrail.onFinishDesc", "Notify me when this bot completes a run.")}
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="bot-details-switch"
            checked={policy?.onFinish ?? !policyUnavailable}
            disabled={savingPolicy || !policy}
            onChange={(event) => void updatePolicy({ onFinish: event.target.checked })}
          />
        </label>
        <label className="bot-details-toggle-row">
          <span className="bot-details-toggle-copy">
            <strong>{t("views.botsrail.onInput", "Needs my input")}</strong>
            <small>
              {t(
                "views.botsrail.onInputDesc",
                "Notify me when the bot is blocked or awaiting approval.",
              )}
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="bot-details-switch"
            checked={policy?.onInputRequired ?? !policyUnavailable}
            disabled={savingPolicy || !policy}
            onChange={(event) => void updatePolicy({ onInputRequired: event.target.checked })}
          />
        </label>
        {policyUnavailable ? (
          <p className="bot-details-hint" role="status">
            {t("views.botsrail.policyLoadFailed", "Notification settings could not be loaded.")}
          </p>
        ) : null}
      </section>

      {error ? (
        <div className="bot-details-error" role="alert">
          {error}
        </div>
      ) : null}
      {workTab && onSelectTask && roleId ? (
        <BotWorkDialog
          key={`${task.workspaceId}:${roleId}`}
          workspaceId={task.workspaceId}
          botId={roleId}
          botName={botName}
          botIcon={role?.icon}
          initialTab={workTab}
          onClose={() => {
            setWorkTab(null);
            setWorkToken((value) => value + 1);
          }}
          onSelectTask={onSelectTask}
        />
      ) : null}
    </aside>
  );
}
