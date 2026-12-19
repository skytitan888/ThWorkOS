import { classifyRunOutcome, type RunSnapshot } from "../../shared/run-outcome";
import { Archive, Check, Clock3, MessageCircle, Plus } from "lucide-react";
import { BotGlyph } from "./BotGlyph";
import type { Task } from "../../shared/types";
import type { BotConversationProjection } from "../../shared/bot-lifecycle";
import { isBotConversation, isBotConversationSeedPrompt } from "../utils/bot-conversations";
import { tr, useI18n } from "../i18n";
import "./BotConversationHistory.css";

type BotConversationHistoryProjection = Pick<BotConversationProjection, "state"> &
  Partial<Pick<BotConversationProjection, "activityLabel" | "lastActivityAt">>;

export interface BotConversationHistoryProps {
  botName: string;
  botRoleId?: string;
  selectedConversationId?: string | null;
  conversations: Task[];
  loading?: boolean;
  selectedConversationProjection?: BotConversationHistoryProjection | null;
  onSelectConversation?: (conversationId: string) => void | Promise<void>;
  onNewConversation?: (botRoleId: string) => void | Promise<void>;
}

function isArchived(task: Task): boolean {
  return task.sessionArchived === true;
}

export function getBotConversationTitle(task: Task, index: number, botName: string): string {
  const title = String(task.title || "").trim();
  const genericTitle = !title || title.toLocaleLowerCase() === botName.trim().toLocaleLowerCase();
  if (!genericTitle && !isBotConversationSeedPrompt(title)) return title;
  const firstMessage = [task.userPrompt, task.sidebarPromptPreview, task.rawPrompt, task.prompt]
    .map((value) =>
      String(value || "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .find((value) => value && !isBotConversationSeedPrompt(value));
  if (firstMessage) {
    return firstMessage.length > 58 ? `${firstMessage.slice(0, 57).trimEnd()}…` : firstMessage;
  }
  if (/^reopened bot conversation$/i.test(task.branchLabel || "")) {
    return tr("bots.history.reopened", "Reopened conversation");
  }
  if (/^repaired bot conversation$/i.test(task.branchLabel || "")) {
    return tr("bots.history.repaired", "Repaired conversation");
  }
  return index === 0
    ? tr("bots.history.newConversation", "New conversation")
    : tr("bots.history.numbered", "Conversation {index}", { index: index + 1 });
}

function formatConversationDate(timestamp?: number): string {
  if (!timestamp) return "";
  try {
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
      new Date(timestamp),
    );
  } catch {
    return "";
  }
}

export function getBotConversationHistoryStatusLabel(
  task: RunSnapshot & Pick<Task, "status" | "error"> & Partial<Pick<Task, "resultSummary">>,
  projection?: BotConversationHistoryProjection | null,
): string {
  const result = classifyRunOutcome(task);
  if (result.exitCode !== null || task.terminalStatus === "awaiting_verification")
    return result.label;
  const activityLabel = projection?.activityLabel?.trim();
  if (projection?.state === "working")
    return activityLabel || tr("bots.history.working", "Working on latest message");
  if (projection?.state === "waiting")
    return activityLabel || tr("bots.history.waiting", "Waiting on a teammate");
  if (projection?.state === "needs_input")
    return activityLabel || tr("bots.history.needsAttention", "Needs attention");
  if (projection?.state === "failed")
    return activityLabel || tr("bots.history.unavailable", "Unavailable — reopen to retry");
  if (projection?.state === "completed") return tr("bots.history.completed", "Completed");
  if (task.status === "completed") return tr("bots.history.completed", "Completed");
  if (task.status === "cancelled" && task.resultSummary?.trim())
    return tr("bots.history.completed", "Completed");
  if (task.status === "failed" || task.status === "cancelled") {
    return tr("bots.history.unavailable", "Unavailable — reopen to retry");
  }
  if (task.status === "pending" || task.status === "queued") {
    return tr("bots.history.ready", "Ready for another message");
  }
  if (task.status === "planning" || task.status === "executing") {
    return tr("bots.history.working", "Working on latest message");
  }
  if (
    (task.status === "blocked" || task.status === "paused" || task.status === "interrupted") &&
    /^waiting for .+? to reply(?: before finishing this conversation)?\.?$/i.test(
      String(task.error || "")
        .replace(/\s+/g, " ")
        .trim(),
    )
  ) {
    return tr("bots.history.waiting", "Waiting on a teammate");
  }
  if (task.status === "blocked" || task.status === "paused" || task.status === "interrupted") {
    return tr("bots.history.needsAttention", "Needs attention");
  }
  return tr("bots.history.ready", "Ready for another message");
}

export function getBotConversationHistoryTimestamp(
  task: Pick<Task, "id" | "updatedAt" | "createdAt">,
  selectedConversationId?: string | null,
  selectedConversationProjection?: Partial<
    Pick<BotConversationProjection, "lastActivityAt">
  > | null,
): number {
  const taskTimestamp = task.updatedAt || task.createdAt;
  if (task.id !== selectedConversationId) return taskTimestamp;
  return Math.max(taskTimestamp, selectedConversationProjection?.lastActivityAt || 0);
}

export function BotConversationHistory({
  botName,
  botRoleId,
  selectedConversationId,
  conversations,
  loading = false,
  selectedConversationProjection,
  onSelectConversation,
  onNewConversation,
}: BotConversationHistoryProps) {
  const { t } = useI18n();
  const visible = conversations
    .filter(
      (task) =>
        isBotConversation(task) &&
        task.source !== "side_chat" &&
        (!botRoleId || task.assignedAgentRoleId === botRoleId),
    )
    .sort(
      (a, b) =>
        getBotConversationHistoryTimestamp(
          b,
          selectedConversationId,
          selectedConversationProjection,
        ) -
          getBotConversationHistoryTimestamp(
            a,
            selectedConversationId,
            selectedConversationProjection,
          ) || b.createdAt - a.createdAt,
    );

  return (
    <section
      className="bot-conversation-history"
      aria-label={t("bots.history.aria", "{name} conversation history", { name: botName })}
    >
      <div className="bot-conversation-history-heading">
        <h2 className="bot-conversation-history-title">
          {t("bots.history.title", "Conversation history")}
          {visible.length > 0 ? (
            <span className="bot-conversation-history-count">{visible.length}</span>
          ) : null}
        </h2>
        {botRoleId && onNewConversation && (
          <button
            type="button"
            className="bot-conversation-new-button"
            onClick={() => void onNewConversation(botRoleId)}
          >
            <Plus size={14} strokeWidth={2.4} /> {t("bots.history.new", "New")}
          </button>
        )}
      </div>
      {loading ? (
        <div className="bot-conversation-history-empty" aria-busy="true">
          {t("bots.history.loading", "Loading conversations…")}
        </div>
      ) : visible.length === 0 ? (
        <div className="bot-conversation-history-empty">
          <span className="bot-conversation-history-empty-icon" aria-hidden="true">
            <BotGlyph size={20} />
          </span>
          <span>
            {t(
              "bots.history.empty",
              "No conversations yet. Start one to keep this bot’s work together.",
            )}
          </span>
        </div>
      ) : (
        <ul className="bot-conversation-history-list">
          {visible.map((conversation, index) => {
            const archived = isArchived(conversation);
            const selected = conversation.id === selectedConversationId;
            const projection = selected ? selectedConversationProjection : null;
            const date = formatConversationDate(
              getBotConversationHistoryTimestamp(conversation, selectedConversationId, projection),
            );
            const running =
              !archived &&
              (projection
                ? projection.state === "working"
                : conversation.status === "executing" || conversation.status === "planning");
            return (
              <li key={conversation.id}>
                <button
                  type="button"
                  className={`bot-conversation-history-row ${selected ? "selected" : ""} ${archived ? "archived" : ""}`}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => void onSelectConversation?.(conversation.id)}
                >
                  <span className="bot-conversation-history-row-icon" aria-hidden="true">
                    {archived ? (
                      <Archive size={15} />
                    ) : selected ? (
                      <Check size={15} />
                    ) : (
                      <MessageCircle size={15} />
                    )}
                  </span>
                  <span className="bot-conversation-history-row-copy">
                    <strong>{getBotConversationTitle(conversation, index, botName)}</strong>
                    <span>
                      {archived
                        ? t("bots.history.archived", "Archived")
                        : getBotConversationHistoryStatusLabel(conversation, projection)}
                      {date ? ` · ${date}` : ""}
                    </span>
                  </span>
                  {running ? (
                    <Clock3
                      className="bot-conversation-history-running"
                      size={14}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
