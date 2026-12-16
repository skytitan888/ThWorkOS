import { tr } from "../i18n";
/** Shapes notifications for the panel: cleaner copy, "needs you" first, repeats collapsed. */

export interface GroupableNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: number;
  openTarget?: string;
}

export type NotificationTone = "success" | "failure" | "warning" | "request" | "info";

export interface NotificationGroup<T extends GroupableNotification> {
  key: string;
  /** Newest notification in the group; opening the group opens this one. */
  latest: T;
  /** Every notification in the group, newest first. */
  items: T[];
  title: string;
  message: string;
  tag?: string;
  tone: NotificationTone;
  unread: boolean;
  /** Waiting on the user's reply or approval. */
  needsAction: boolean;
}

export type NotificationSectionId = "needs-you" | "today" | "yesterday" | "week" | "earlier";

export interface NotificationSection<T extends GroupableNotification> {
  id: NotificationSectionId;
  label: string;
  groups: NotificationGroup<T>[];
}

function sectionLabel(id: NotificationSectionId): string {
  switch (id) {
    case "needs-you":
      return tr("zl12.notify.sectionNeedsYou", "Needs you");
    case "today":
      return tr("zl12.notify.sectionToday", "Today");
    case "yesterday":
      return tr("zl12.notify.sectionYesterday", "Yesterday");
    case "week":
      return tr("zl12.notify.sectionWeek", "This week");
    case "earlier":
      return tr("zl12.notify.sectionEarlier", "Earlier");
  }
}

const ATTENTION_PREFIXES: Array<{ prefix: string; tag: string; i18nKey: string }> = [
  { prefix: "Quick check-in · ", tag: "Check-in", i18nKey: "zl12.notify.tagCheckin" },
  { prefix: "Approval needed · ", tag: "Approval needed", i18nKey: "zl12.notify.tagApproval" },
  { prefix: "Input needed · ", tag: "Input needed", i18nKey: "zl12.notify.tagInput" },
  { prefix: "Action needed · ", tag: "Action needed", i18nKey: "zl12.notify.tagAction" },
];

function technicalReasonLabel(code: string): string | undefined {
  switch (code) {
    case "required_decision":
      return tr("zl12.notify.reasonDecision", "Decision required");
    case "required_decision_followup":
      return tr("zl12.notify.reasonDecisionFollowup", "Follow-up decision");
    case "input_request":
      return tr("zl12.notify.tagInput", "Input needed");
    case "user_action_required_disabled":
      return tr("zl12.notify.reasonActionRequired", "Action required");
    case "user_action_required_tool":
      return tr("zl12.notify.reasonToolApproval", "Tool approval needed");
    case "shell_permission_required":
      return tr("zl12.notify.reasonAccessProfile", "Access profile needs command tools");
    case "workspace_mismatch":
      return tr("zl12.notify.reasonWorkspaceConfirm", "Workspace confirmation");
    case "workspace_required":
      return tr("zl12.notify.reasonWorkspaceNeeded", "Workspace needed");
    case "approval_requested":
      return tr("zl12.notify.tagApproval", "Approval needed");
    default:
      return undefined;
  }
}

const LEADING_SYMBOLS_RE = /^(?:[\u{1F300}-\u{1FAFF}\u{2300}-\u{27BF}][️︎]?\s*)+/u;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** Title without emoji prefixes; attention and routine prefixes become a small tag. */
export function cleanNotificationTitle(title: string): { title: string; tag?: string } {
  let text = title.replace(LEADING_SYMBOLS_RE, "").trim();
  let tag: string | undefined;
  for (const { prefix, tag: prefixTag, i18nKey } of ATTENTION_PREFIXES) {
    if (text.startsWith(prefix) && text.length > prefix.length) {
      text = text.slice(prefix.length).trim();
      tag = tr(i18nKey, prefixTag);
      break;
    }
  }
  if (!tag && /^Routine:\s+/i.test(text)) {
    text = text.replace(/^Routine:\s+/i, "");
    tag = tr("zl12.notify.tagRoutine", "Routine");
  }
  return { title: text || title.trim(), ...(tag ? { tag } : {}) };
}

/** Message without internal ids; snake_case reason codes read as plain words. */
export function cleanNotificationMessage(message: string): string {
  const trimmed = message.trim();
  if (/^[a-z][a-z0-9_]*$/.test(trimmed) && trimmed.includes("_")) {
    return (
      technicalReasonLabel(trimmed) ??
      trimmed.replace(/_/g, " ").replace(/^\w/, (first) => first.toUpperCase())
    );
  }
  return (
    trimmed
      .replace(/\s*Created task\s+[0-9a-f-]{8,}[^\s.]*\.?/gi, "")
      .replace(UUID_RE, "")
      // A raw JSON error body after the summary adds nothing readable.
      .replace(/:\s*[{[][\s\S]*$/, "")
      .replace(/\s*Next:\s*$/i, "")
      .replace(/\(\s*\)/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
  );
}

export function getNotificationTone(type: string): NotificationTone {
  switch (type) {
    case "task_completed":
      return "success";
    case "task_failed":
    case "error":
      return "failure";
    case "warning":
      return "warning";
    case "input_required":
      return "request";
    default:
      return "info";
  }
}

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function getDaySection(createdAt: number, now: number): NotificationSectionId {
  const today = startOfDay(now);
  const day = 24 * 60 * 60 * 1000;
  if (createdAt >= today) return "today";
  if (createdAt >= today - day) return "yesterday";
  if (createdAt >= today - 6 * day) return "week";
  return "earlier";
}

function buildGroup<T extends GroupableNotification>(
  key: string,
  items: T[],
): NotificationGroup<T> {
  const sorted = [...items].sort((a, b) => b.createdAt - a.createdAt);
  const latest = sorted[0];
  const { title, tag } = cleanNotificationTitle(latest.title);
  const needsAction = latest.type === "input_required" && sorted.some((item) => !item.read);
  return {
    key,
    latest,
    items: sorted,
    title,
    message: cleanNotificationMessage(latest.message),
    ...(tag ? { tag } : {}),
    tone: getNotificationTone(latest.type),
    unread: sorted.some((item) => !item.read),
    needsAction,
  };
}

/**
 * Unread requests for input or approval come first, one row each. Everything else is split
 * by day, and notifications with the same kind and title on the same day collapse into one
 * row (a routine that reported twelve times reads as one line with a count).
 *
 * With `needsYouFromQueue`, the shared queue owns "Needs you": requests here stay in their
 * day, as the record of what was asked, instead of a second "Needs you" list.
 */
export function groupNotifications<T extends GroupableNotification>(
  notifications: T[],
  now: number = Date.now(),
  options: { needsYouFromQueue?: boolean } = {},
): NotificationSection<T>[] {
  const needsYou: NotificationGroup<T>[] = [];
  const buckets = new Map<NotificationSectionId, Map<string, T[]>>();
  for (const notification of notifications) {
    if (
      !options.needsYouFromQueue &&
      notification.type === "input_required" &&
      !notification.read
    ) {
      needsYou.push(buildGroup(`needs-you:${notification.id}`, [notification]));
      continue;
    }
    const sectionId = getDaySection(notification.createdAt, now);
    const collapseKey =
      notification.openTarget === "personal_app_record"
        ? `personal-app-record:${notification.id}`
        : `${notification.type}:${cleanNotificationTitle(notification.title).title}`;
    const section = buckets.get(sectionId) ?? new Map<string, T[]>();
    section.set(collapseKey, [...(section.get(collapseKey) ?? []), notification]);
    buckets.set(sectionId, section);
  }

  const sections: NotificationSection<T>[] = [];
  if (needsYou.length > 0) {
    sections.push({
      id: "needs-you",
      label: sectionLabel("needs-you"),
      groups: needsYou.sort((a, b) => b.latest.createdAt - a.latest.createdAt),
    });
  }
  for (const sectionId of ["today", "yesterday", "week", "earlier"] as const) {
    const section = buckets.get(sectionId);
    if (!section) continue;
    const groups = [...section.entries()]
      .map(([key, items]) => buildGroup(`${sectionId}:${key}`, items))
      .sort((a, b) => b.latest.createdAt - a.latest.createdAt);
    sections.push({ id: sectionId, label: sectionLabel(sectionId), groups });
  }
  return sections;
}
