/**
 * The Inbox list's triage tabs, Unread only switch and Filter menu, as plain data and pure
 * functions. The tabs themselves are defined in the main process on existing mailbox state
 * (see `MailboxTriageTab`); this module maps the list's controls onto a thread query.
 */
import type {
  MailboxListThreadsInput,
  MailboxQueuedAction,
  MailboxThreadMailboxView,
  MailboxTriageCounts,
  MailboxTriageTab,
} from "../../../shared/mailbox";
import { tr } from "../../i18n";

export type InboxCategory =
  | "all"
  | "priority"
  | "calendar"
  | "follow_up"
  | "promotions"
  | "updates";
export type InboxFocus = "needsReply" | "queue" | "commitments" | null;
export type InboxDomain = NonNullable<MailboxListThreadsInput["domainCategory"]>;
export type InboxSort = "recent" | "priority";
export type InboxLayout = "classic" | "today";

/** Filters that narrow the list. They live behind the Filter control and Clear resets them. */
export interface InboxListFilters {
  category: InboxCategory;
  focus: InboxFocus;
  domain: InboxDomain;
}

export const DEFAULT_INBOX_LIST_FILTERS: Readonly<InboxListFilters> = {
  category: "all",
  focus: null,
  domain: "all",
};

export const INBOX_TRIAGE_TAB_OPTIONS: ReadonlyArray<{
  id: MailboxTriageTab;
  label: string;
  i18nKey: string;
  description: string;
}> = [
  {
    id: "primary",
    label: "Primary",
    i18nKey: "zl15.inbox.tabPrimary",
    description: "Mail that still needs your attention",
  },
  {
    id: "later",
    label: "Later",
    i18nKey: "zl15.inbox.tabLater",
    description: "Snoozed mail; it comes back to Primary when the snooze ends",
  },
  {
    id: "archived",
    label: "Archived",
    i18nKey: "zl15.inbox.tabArchived",
    description: "Mail you archived or marked done; a new reply brings it back",
  },
];

export const INBOX_CATEGORY_OPTIONS: ReadonlyArray<{
  id: InboxCategory;
  label: string;
  i18nKey: string;
}> = [
  { id: "all", label: "All", i18nKey: "zl15.inbox.categoryAll" },
  { id: "priority", label: "Priority", i18nKey: "zl15.inbox.categoryPriority" },
  { id: "calendar", label: "Calendar", i18nKey: "zl15.inbox.categoryCalendar" },
  { id: "follow_up", label: "Follow-up", i18nKey: "zl15.inbox.categoryFollowUp" },
  { id: "promotions", label: "Promo", i18nKey: "zl15.inbox.categoryPromo" },
  { id: "updates", label: "Updates", i18nKey: "zl15.inbox.categoryUpdates" },
];

export const INBOX_FOCUS_OPTIONS: ReadonlyArray<{
  id: Exclude<InboxFocus, null>;
  label: string;
  i18nKey: string;
}> = [
  { id: "needsReply", label: "Needs reply", i18nKey: "zl15.inbox.focusNeedsReply" },
  { id: "queue", label: "Suggested actions", i18nKey: "zl15.inbox.focusSuggestedActions" },
  { id: "commitments", label: "Open commitments", i18nKey: "zl15.inbox.focusOpenCommitments" },
];

export const INBOX_DOMAIN_OPTIONS: ReadonlyArray<{
  id: InboxDomain;
  label: string;
  i18nKey: string;
}> = [
  { id: "all", label: "Any", i18nKey: "zl15.inbox.domainAny" },
  { id: "travel", label: "Travel", i18nKey: "zl15.inbox.domainTravel" },
  { id: "packages", label: "Packages", i18nKey: "zl15.inbox.domainPackages" },
  { id: "receipts", label: "Receipts", i18nKey: "zl15.inbox.domainReceipts" },
  { id: "bills", label: "Bills", i18nKey: "zl15.inbox.domainBills" },
  { id: "newsletters", label: "Newsletters", i18nKey: "zl15.inbox.domainNewsletters" },
  { id: "shopping", label: "Shopping", i18nKey: "zl15.inbox.domainShopping" },
  { id: "work", label: "Work", i18nKey: "zl15.inbox.domainWork" },
];

/** Triage tabs belong to received mail: Sent has no triage state and All mail shows it all. */
export function triageTabsApply(view: MailboxThreadMailboxView): boolean {
  return view === "inbox";
}

export interface InboxListQueryState extends InboxListFilters {
  query: string;
  mailboxView: MailboxThreadMailboxView;
  /** Undefined for all accounts. */
  accountId?: string;
  triageTab: MailboxTriageTab;
  unreadOnly: boolean;
  sort: InboxSort;
}

export function buildThreadListInput(
  state: InboxListQueryState,
  limit = 40,
): MailboxListThreadsInput {
  return {
    accountId: state.accountId,
    query: state.query,
    category: state.category,
    domainCategory: state.domain,
    mailboxView: state.mailboxView,
    triageTab: triageTabsApply(state.mailboxView) ? state.triageTab : undefined,
    unreadOnly: state.unreadOnly ? true : undefined,
    needsReply: state.focus === "needsReply" ? true : undefined,
    hasSuggestedProposal: state.focus === "queue" ? true : undefined,
    hasOpenCommitment: state.focus === "commitments" ? true : undefined,
    sortBy: state.sort,
    limit,
  };
}

/** Labels of the filters that narrow the list now, in menu order. */
export function activeFilterLabels(filters: InboxListFilters): string[] {
  const labels: string[] = [];
  if (filters.category !== "all") {
    const option = INBOX_CATEGORY_OPTIONS.find((entry) => entry.id === filters.category);
    labels.push(option ? tr(option.i18nKey, option.label) : filters.category);
  }
  if (filters.focus) {
    const option = INBOX_FOCUS_OPTIONS.find((entry) => entry.id === filters.focus);
    labels.push(option ? tr(option.i18nKey, option.label) : filters.focus);
  }
  if (filters.domain !== "all") {
    const option = INBOX_DOMAIN_OPTIONS.find((entry) => entry.id === filters.domain);
    labels.push(option ? tr(option.i18nKey, option.label) : filters.domain);
  }
  return labels;
}

export function activeFilterCount(filters: InboxListFilters): number {
  return activeFilterLabels(filters).length;
}

export function filterButtonTitle(filters: InboxListFilters): string {
  const labels = activeFilterLabels(filters);
  return labels.length
    ? tr("zl15.inbox.filterTitle", "Filter: {labels}", { labels: labels.join(", ") })
    : tr("zl15.inbox.filterButtonTitle", "Filter, sort and layout");
}

/** Tab counts are capped for display so the tab row keeps its width. */
export function formatTriageCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  return count > 999 ? "999+" : String(Math.floor(count));
}

/** The snooze that keeps this thread in Later now, if any; undoing it brings it back. */
export function pendingSnoozeForThread(
  actions: readonly MailboxQueuedAction[],
  threadId: string,
  now: number,
): MailboxQueuedAction | null {
  return (
    actions
      .filter(
        (action) =>
          action.threadId === threadId &&
          action.type === "snooze" &&
          action.status === "queued" &&
          typeof action.nextAttemptAt === "number" &&
          action.nextAttemptAt > now,
      )
      .sort((a, b) => (b.nextAttemptAt || 0) - (a.nextAttemptAt || 0))[0] || null
  );
}

/** Snooze until 9:00 tomorrow, local time. */
export function nextSnoozeTime(now: Date): number {
  const until = new Date(now.getTime());
  until.setDate(until.getDate() + 1);
  until.setHours(9, 0, 0, 0);
  return until.getTime();
}

/** Counts after moving one thread between tabs, shown until the next reload. */
export function moveTriageCount(
  counts: MailboxTriageCounts,
  from: MailboxTriageTab,
  to: MailboxTriageTab,
): MailboxTriageCounts {
  if (from === to) return counts;
  return {
    ...counts,
    [from]: Math.max(0, counts[from] - 1),
    [to]: counts[to] + 1,
  };
}

/** The empty-list message for a tab when nothing else narrows the list. */
export function emptyTriageMessage(tab: MailboxTriageTab): { title: string; text: string } {
  switch (tab) {
    case "later":
      return {
        title: tr("zl15.inbox.nothingSnoozed", "Nothing snoozed"),
        text: tr(
          "zl15.inbox.nothingSnoozedText",
          "Snooze a message to put it off until tomorrow morning.",
        ),
      };
    case "archived":
      return {
        title: tr("zl15.inbox.nothingArchived", "Nothing archived"),
        text: tr(
          "zl15.inbox.nothingArchivedText",
          "Messages you archive or mark done show up here.",
        ),
      };
    default:
      return {
        title: tr("zl15.inbox.allCaughtUp", "You're all caught up"),
        text: tr("zl15.inbox.allCaughtUpText", "No threads yet. Sync to pull in new mail."),
      };
  }
}
