import { ApprovalDraftReview } from "./ApprovalDraftReview";
import { ExportRiskReview } from "./ExportRiskReview";
export { ApprovalDraftPreviewText } from "./ApprovalDraftReview";
import {
  type ApprovalDraftPreview,
  approvalDraftPresentation,
  inlineDraftPreviews,
  MAX_APPROVAL_PREVIEW_LENGTH,
  responsibilityActionReviewPresentation,
} from "../../shared/approval-draft-presentation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import type {
  ApprovalRequest,
  ApprovalResponseAction,
  ApprovalType,
  PermissionPromptDetails,
} from "../../shared/types";
import { buildApprovalCommandPreview } from "../../shared/approval-command-preview";
import { sanitizeHistoryUrl } from "../../shared/browser-profile";
import type { MemoryHubSource } from "../../shared/memory-hub-types";
import { SOURCE_LABELS } from "./memory/memory-knowledge-model";
import { tr, useI18n } from "../i18n";

type ScopeKey = "once" | "session" | "workspace" | "recurring" | "profile";

interface ScopePair {
  scope: ScopeKey;
  label: string;
  denyAction: ApprovalResponseAction;
  allowAction: ApprovalResponseAction;
  /** What Allow covers, when it is not just this request's own scope. */
  coverage?: string;
}

const SCOPE_ORDER: ScopeKey[] = ["once", "session", "workspace", "recurring", "profile"];
function scopeLabel(scope: ScopeKey): string {
  switch (scope) {
    case "once":
      return tr("zl6.approvalDialog.scopeOnce", "Once");
    case "session":
      return tr("zl6.approvalDialog.scopeSession", "Session");
    case "workspace":
      return tr("zl6.approvalDialog.scopeWorkspace", "Workspace");
    case "recurring":
      return tr("zl6.approvalDialog.scopeRecurring", "Recurring");
    case "profile":
      return tr("zl6.approvalDialog.scopeProfile", "Profile");
  }
}

export function extractScopePairs(
  actions: { action: ApprovalResponseAction; label: string; coverage?: string }[],
): ScopePair[] | null {
  const actionSet = new Set(actions.map((a) => a.action));
  const pairs: ScopePair[] = [];

  for (const scope of SCOPE_ORDER) {
    const allow = `allow_${scope}` as ApprovalResponseAction;
    const deny = `deny_${scope}` as ApprovalResponseAction;
    if (actionSet.has(allow) || actionSet.has(deny)) {
      pairs.push({
        scope,
        label: scopeLabel(scope),
        allowAction: allow,
        denyAction: deny,
        coverage: actions.find((action) => action.action === allow)?.coverage,
      });
    }
  }

  return pairs.length >= 2 ? pairs : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatReviewedValue(value: unknown): string | null {
  if (typeof value === "string") return value.trim() ? value : null;
  if (value === undefined || value === null) return null;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return null;
  }
}

function readParamString(details: Record<string, unknown>, key: string): string | null {
  return readString(details, key) ?? readString(asRecord(details.params), key);
}

function toolNameForDetails(details: Record<string, unknown>): string | null {
  return readString(details, "tool");
}

function formatApprovalTypeLabel(type: ApprovalType, toolName?: string | null): string {
  switch (toolName) {
    case "open_application":
    case "open_url":
    case "open_path":
    case "show_in_folder":
      return tr("zl6.approvalDialog.systemAction", "system action");
    default:
      return type === "memory_delete"
        ? tr("zl6.approvalDialog.forgetMemory", "forget memory")
        : type.replace(/_/g, " ");
  }
}

function titleForApproval(type: ApprovalType, toolName?: string | null): string {
  switch (toolName) {
    case "open_application":
      return tr("zl6.approvalDialog.titleOpenApplication", "Open application");
    case "open_url":
      return tr("zl6.approvalDialog.titleOpenUrl", "Open URL");
    case "open_path":
      return tr("zl6.approvalDialog.titleOpenPath", "Open path");
    case "show_in_folder":
      return tr("zl6.approvalDialog.titleShowInFinder", "Show in Finder");
    default:
      return titleForType(type);
  }
}

function descriptionForApproval(
  description: string,
  toolName?: string | null,
  appName?: string | null,
): string {
  if (
    toolName === "open_application" &&
    /^Approve tool call:\s*open_application\b/i.test(description)
  ) {
    return appName
      ? tr("zl6.approvalDialog.allowOpenApp", "Allow CoWork OS to open {app}?", { app: appName })
      : tr("zl6.approvalDialog.allowOpenAnyApp", "Allow CoWork OS to open an application?");
  }
  return description;
}

function titleForType(type: ApprovalType): string {
  switch (type) {
    case "run_command":
      return tr("zl6.approvalDialog.typeShellCommand", "Shell command");
    case "delete_file":
      return tr("zl6.approvalDialog.typeDeleteFile", "Delete file");
    case "delete_multiple":
      return tr("zl6.approvalDialog.typeDeleteMultiple", "Delete multiple items");
    case "memory_delete":
      return tr("zl6.approvalDialog.typeForgetMemory", "Forget a memory");
    case "bulk_rename":
      return tr("zl6.approvalDialog.typeBulkRename", "Bulk rename");
    case "workspace_write":
      return tr("zl6.approvalDialog.typeWorkspaceChange", "Workspace change");
    case "network_access":
      return tr("zl6.approvalDialog.typeNetworkAccess", "Network access");
    case "data_export":
      return tr("zl6.approvalDialog.typeDataExport", "Data export");
    case "external_file_access":
      return tr("zl6.approvalDialog.typeExternalFile", "External file access");
    case "external_service":
      return tr("zl6.approvalDialog.typeExternalService", "External service");
    case "location_access":
      return tr("zl6.approvalDialog.typeLocationAccess", "Location access");
    case "risk_gate":
      return tr("zl6.approvalDialog.typeRiskReview", "Risk review");
    case "computer_use":
      return tr("zl6.approvalDialog.typeComputerUse", "Computer use");
    default:
      return tr("zl6.approvalDialog.typeDefault", "Action approval");
  }
}

interface GenericApprovalDialogProps {
  approval: ApprovalRequest;
  onRespond: (action: ApprovalResponseAction, expectedRevisionHash?: string) => void;
  onApproveAllSession?: () => void;
}

export function GenericApprovalDialog({
  approval,
  onRespond,
  onApproveAllSession,
}: GenericApprovalDialogProps) {
  const { t } = useI18n();
  const [draftPreviews, setDraftPreviews] = useState<ApprovalDraftPreview[]>([]);
  const [draftPreviewLoading, setDraftPreviewLoading] = useState(false);
  useEffect(() => {
    let current = true;
    setDraftPreviews([]);
    setDraftPreviewLoading(false);
    if (
      approval.status === "pending" &&
      approvalDraftPresentation(approval.details)?.state === "bound" &&
      typeof window !== "undefined" &&
      window.electronAPI?.getApprovalDraftPreview
    ) {
      setDraftPreviewLoading(true);
      void window.electronAPI
        .getApprovalDraftPreview(approval)
        .then((result) => {
          if (current && Array.isArray(result))
            setDraftPreviews(
              inlineDraftPreviews(result).filter((entry) => entry.text.length <= 2000),
            );
        })
        .catch(() => {
          /* Stale, denied or unavailable files remain without a preview. */
        })
        .finally(() => {
          if (current) setDraftPreviewLoading(false);
        });
    }
    return () => {
      current = false;
    };
  }, [approval.id, approval.requestedAt, approval.revisionHash, approval.details, approval.status]);
  const [selectedScope, setSelectedScope] = useState<ScopeKey>("once");
  const [showAdvancedScopes, setShowAdvancedScopes] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const details =
    approval.details && typeof approval.details === "object" && !Array.isArray(approval.details)
      ? (approval.details as Record<string, unknown>)
      : {};
  const draft = approvalDraftPresentation(details);
  const responsibilityActionReview = responsibilityActionReviewPresentation(approval.details);
  const toolName = toolNameForDetails(details);
  const externalHandoff =
    toolName === "acp_remote" ||
    (toolName === "spawn_agent" &&
      (approval.type === "data_export" || readParamString(details, "runtime") === "acpx"));
  const oneTimeReview = externalHandoff || responsibilityActionReview.state !== "absent";
  const command = typeof details.command === "string" ? details.command : null;
  const commandPreview = command ? buildApprovalCommandPreview(command) : null;
  const cwd = typeof details.cwd === "string" ? details.cwd : null;
  const timeoutMs =
    typeof details.timeout === "number" && Number.isFinite(details.timeout)
      ? details.timeout
      : null;
  const bundleScope = typeof details.bundleScope === "string" ? details.bundleScope : null;
  const path = typeof details.path === "string" ? details.path : null;
  const url = typeof details.url === "string" ? details.url : null;
  const permissionPrompt =
    details.permissionPrompt && typeof details.permissionPrompt === "object"
      ? (details.permissionPrompt as PermissionPromptDetails)
      : null;
  const appName = readParamString(details, "appName");
  const description = descriptionForApproval(approval.description, toolName, appName);
  const reviewedEffect = asRecord(details.reviewedEffect);
  const reviewedMessage = asRecord(reviewedEffect.message);
  const reviewedEvent = asRecord(reviewedEffect.event);
  const reviewedPreviousEvent = asRecord(reviewedEffect.previousEvent);
  const reviewedNotionTarget = asRecord(reviewedEffect.target);

  const rows: { label: string; value: ReactNode }[] = [];

  rows.push({
    label: t("zl6.approvalDialog.rowCategory", "Category"),
    value: formatApprovalTypeLabel(approval.type, toolName),
  });

  if (toolName) {
    rows.push({
      label: t("zl6.approvalDialog.rowTool", "Tool"),
      value: <code className="session-approval-code">{toolName}</code>,
    });
  }

  // Match the inline approval card. A handoff is a one-time decision about
  // the exact brief, even in the optional desktop approval popup.
  let canReviewBrief = true;
  if (externalHandoff) {
    const remote = toolName === "acp_remote";
    const label = remote
      ? t("zl6.approvalDialog.briefRemote", "Remote agent brief")
      : t("zl6.approvalDialog.briefExternal", "External agent brief");
    const { text } = asRecord(details.approvalPreview);
    const permissions = Array.isArray(details.approvalReviewPermissions)
      ? details.approvalReviewPermissions.filter(
          (line): line is string => typeof line === "string" && Boolean(line.trim()),
        )
      : [];
    const host = readString(details, "host");
    if (remote && host)
      rows.push({ label: t("zl6.approvalDialog.rowDestination", "Destination"), value: host });
    if (permissions.length)
      rows.push({
        label: t("zl6.approvalDialog.rowAccess", "Access"),
        value: permissions.join(" "),
      });
    if (
      typeof text === "string" &&
      text.trim() &&
      text.length <= MAX_APPROVAL_PREVIEW_LENGTH &&
      (remote ? host && details.promptChars === text.length : permissions.length > 0)
    ) {
      rows.push({
        label,
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={label}
            tabIndex={0}
          >
            <pre className="session-approval-code session-approval-code--multiline">{text}</pre>
          </div>
        ),
      });
    } else {
      canReviewBrief = false;
      rows.push({
        label,
        value: t(
          "zl6.approvalDialog.briefUnavailable",
          "The full brief or access details are unavailable. Deny this request and ask for a new handoff.",
        ),
      });
    }
  }

  // The desktop popup receives the same connector-authored preview (or argument
  // fallback) as inline approvals. Never interpret connector content as markup.
  if (!externalHandoff && readString(details, "serverName")) {
    const preview = asRecord(details.approvalPreview);
    const text = readString(preview, "text");
    if (text) {
      const label = readString(preview, "label")?.slice(0, 100) || "Connector preview";
      rows.push({
        label: "Connector preview",
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={label}
            tabIndex={0}
          >
            <strong>{label}</strong>
            <pre className="session-approval-code session-approval-code--multiline">
              {text.slice(0, MAX_APPROVAL_PREVIEW_LENGTH)}
            </pre>
            {text.length > MAX_APPROVAL_PREVIEW_LENGTH && (
              <p className="session-approval-preview-note">
                Preview truncated. Review the full request before approving.
              </p>
            )}
          </div>
        ),
      });
    }
  }

  // The desktop popup receives the same connector-authored preview (or argument
  // fallback) as inline approvals. Never interpret connector content as markup.
  if (!externalHandoff && readString(details, "serverName")) {
    const preview = asRecord(details.approvalPreview);
    const text = readString(preview, "text");
    if (text) {
      const label = readString(preview, "label")?.slice(0, 100) || "Connector preview";
      rows.push({
        label: "Connector preview",
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={label}
            tabIndex={0}
          >
            <strong>{label}</strong>
            <pre className="session-approval-code session-approval-code--multiline">
              {text.slice(0, MAX_APPROVAL_PREVIEW_LENGTH)}
            </pre>
            {text.length > MAX_APPROVAL_PREVIEW_LENGTH && (
              <p className="session-approval-preview-note">
                Preview truncated. Review the full request before approving.
              </p>
            )}
          </div>
        ),
      });
    }
  }

  if (approval.type === "memory_delete") {
    const memoryContent = readString(details, "content");
    const memorySource = readString(details, "source");
    const memoryReason = readString(details, "reason");
    if (memoryContent) {
      rows.push({ label: t("zl6.approvalDialog.rowMemory", "Memory"), value: memoryContent });
    }
    if (memorySource) {
      rows.push({
        label: t("zl6.approvalDialog.rowSource", "Source"),
        value: SOURCE_LABELS[memorySource as MemoryHubSource] ?? memorySource.replace(/_/g, " "),
      });
    }
    if (memoryReason)
      rows.push({ label: t("zl6.approvalDialog.rowWhy", "Why"), value: memoryReason });
    rows.push({
      label: t("zl6.approvalDialog.rowWhatHappens", "What happens"),
      value: t(
        "zl6.approvalDialog.memoryDeleted",
        "CoWork deletes this memory, and any synced remote copy, and stops using it in future tasks.",
      ),
    });
  }

  if (toolName === "open_application") {
    if (appName) {
      rows.push({
        label: t("zl6.approvalDialog.rowApplication", "Application"),
        value: <code className="session-approval-code">{appName}</code>,
      });
    }
    rows.push({
      label: t("zl6.approvalDialog.rowWhatHappens", "What happens"),
      value: appName
        ? t(
            "zl6.approvalDialog.openAppEffect",
            "CoWork OS launches {app} on this computer. It may open or focus a window outside the workspace.",
            { app: appName },
          )
        : t(
            "zl6.approvalDialog.openAppEffectNoName",
            "CoWork OS launches an application on this computer. It may open or focus a window outside the workspace.",
          ),
    });
  }

  if (command) {
    rows.push({
      label: t("zl6.approvalDialog.rowCommand", "Command"),
      value: (
        <>
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={t("zl6.approvalDialog.commandToApprove", "Command to approve")}
          >
            <code className="session-approval-code session-approval-code--multiline">
              {commandPreview?.text ?? command}
            </code>
          </div>
          {commandPreview?.truncated ? (
            <p className="session-approval-preview-note">
              {t(
                "zl6.approvalDialog.previewNote",
                "Preview condensed for readability. Approval still applies to the full command.",
              )}
            </p>
          ) : null}
        </>
      ),
    });
  }
  if (cwd) {
    rows.push({
      label: t("zl6.approvalDialog.rowWorkingDir", "Working directory"),
      value: <code className="session-approval-code">{cwd}</code>,
    });
  }
  if (timeoutMs !== null) {
    rows.push({
      label: t("zl6.approvalDialog.rowTimeout", "Timeout"),
      value: `${Math.max(1, Math.round(timeoutMs / 1000))}s`,
    });
  }
  if (bundleScope) {
    rows.push({
      label: t("zl6.approvalDialog.rowBundle", "Bundle"),
      value: bundleScope.replace(/_/g, " "),
    });
  }
  if (path) {
    rows.push({
      label: t("zl6.approvalDialog.rowPath", "Path"),
      value: <code className="session-approval-code">{path}</code>,
    });
  }
  if (url) {
    rows.push({
      label: t("zl6.approvalDialog.rowUrl", "URL"),
      value: (
        <code className="session-approval-code">
          {sanitizeHistoryUrl(url) ?? t("zl6.approvalDialog.urlUnavailable", "URL not available")}
        </code>
      ),
    });
  }
  if (permissionPrompt?.scopePreview) {
    rows.push({
      label: t("zl6.approvalDialog.rowScope", "Scope"),
      value: permissionPrompt.scopePreview,
    });
  }
  if (permissionPrompt?.reason?.summary) {
    rows.push({
      label: t("zl6.approvalDialog.rowReason", "Reason"),
      value: permissionPrompt.reason.summary,
    });
  }

  if (reviewedEffect.version === 1 && reviewedEffect.provider === "gmail") {
    const operation = readString(reviewedEffect, "operation");
    const emailOperation = [
      "send_draft",
      "send_email",
      "send_message",
      "reply_to_thread",
      "forward_email",
      "create_draft",
      "update_draft",
    ].includes(operation ?? "");
    const effectLabels: Record<string, string> = {
      send_draft: t("zl6.approvalDialog.effectSendDraft", "Send this existing Gmail draft"),
      send_email: t("zl6.approvalDialog.effectSendEmail", "Send this Gmail message"),
      send_message: t("zl6.approvalDialog.effectSendMessage", "Send this Gmail message"),
      reply_to_thread: t("zl6.approvalDialog.effectReplyThread", "Reply to this Gmail thread"),
      forward_email: t("zl6.approvalDialog.effectForwardEmail", "Forward this Gmail message"),
      create_draft: t("zl6.approvalDialog.effectCreateDraft", "Create a Gmail draft"),
      update_draft: t("zl6.approvalDialog.effectUpdateDraft", "Update this Gmail draft"),
      create_label: t("zl6.approvalDialog.effectCreateLabel", "Create a Gmail label"),
      apply_labels: t("zl6.approvalDialog.effectApplyLabels", "Change labels on Gmail messages"),
      bulk_label: t(
        "zl6.approvalDialog.effectBulkLabel",
        "Change labels on matching Gmail messages",
      ),
      archive_thread: t("zl6.approvalDialog.effectArchiveThread", "Archive this Gmail thread"),
      modify_thread_labels: t(
        "zl6.approvalDialog.effectModifyThreadLabels",
        "Change labels on this Gmail thread",
      ),
      batch_modify_messages: t(
        "zl6.approvalDialog.effectBatchModify",
        "Change labels on selected Gmail messages",
      ),
      trash_message: t("zl6.approvalDialog.effectTrashMessage", "Move this Gmail message to Trash"),
    };
    rows.push({
      label: t("zl6.approvalDialog.rowEffect", "Effect"),
      value:
        effectLabels[operation ?? ""] ?? t("zl6.approvalDialog.effectDefault", "Change Gmail data"),
    });
    if (emailOperation) {
      for (const [label, key] of [
        [t("zl6.approvalDialog.rowTo", "To"), "to"],
        [t("zl6.approvalDialog.rowCc", "Cc"), "cc"],
        [t("zl6.approvalDialog.rowBcc", "Bcc"), "bcc"],
        [t("zl6.approvalDialog.rowSubject", "Subject"), "subject"],
        [t("zl6.approvalDialog.rowThread", "Thread"), "threadId"],
      ]) {
        const value = formatReviewedValue(reviewedMessage[key]);
        if (value) rows.push({ label, value });
      }
      const body = formatReviewedValue(reviewedMessage.body);
      if (body) {
        rows.push({
          label: t("zl6.approvalDialog.rowMessage", "Message"),
          value: (
            <div
              className="session-approval-code-scroll"
              role="region"
              aria-label={t("zl6.approvalDialog.messageToSend", "Message to send")}
            >
              <pre className="session-approval-code session-approval-code--multiline">{body}</pre>
            </div>
          ),
        });
      }
      const attachments = reviewedMessage.attachments;
      if (Array.isArray(attachments) && attachments.length > 0) {
        rows.push({
          label: t("zl6.approvalDialog.rowAttachments", "Attachments"),
          value: formatReviewedValue(attachments),
        });
      }
      for (const [label, key] of [
        [
          t("zl6.approvalDialog.rowReviewedDraft", "Reviewed draft revision"),
          "draftRevisionSha256",
        ],
        [
          t("zl6.approvalDialog.rowSourceDraft", "Source draft revision"),
          "sourceDraftRevisionSha256",
        ],
      ]) {
        const revision = readString(reviewedEffect, key);
        if (revision) rows.push({ label, value: revision });
      }
    } else {
      const target = formatReviewedValue(reviewedEffect.target);
      const change = formatReviewedValue(reviewedEffect.change);
      if (target) rows.push({ label: t("zl6.approvalDialog.rowTarget", "Target"), value: target });
      if (change) {
        rows.push({
          label: t("zl6.approvalDialog.rowProposedChange", "Proposed change"),
          value: (
            <div
              className="session-approval-code-scroll"
              role="region"
              aria-label={t("zl6.approvalDialog.proposedGmail", "Proposed Gmail change")}
            >
              <pre className="session-approval-code session-approval-code--multiline">{change}</pre>
            </div>
          ),
        });
      }
      const query = readString(reviewedMessage, "query");
      const labelName = readString(reviewedMessage, "labelName");
      const matchCount = formatReviewedValue(reviewedMessage.matchCount);
      const messageIds = formatReviewedValue(reviewedMessage.messageIdsPreview);
      const messageIdsSha256 = readString(reviewedEffect, "messageIdsSha256");
      if (query) rows.push({ label: t("zl6.approvalDialog.rowSearch", "Search"), value: query });
      if (labelName)
        rows.push({ label: t("zl6.approvalDialog.rowLabel", "Label"), value: labelName });
      if (matchCount)
        rows.push({
          label: t("zl6.approvalDialog.rowMatchedMessages", "Matched messages"),
          value: matchCount,
        });
      if (messageIds)
        rows.push({
          label: t("zl6.approvalDialog.rowSampleIds", "Sample message IDs"),
          value: messageIds,
        });
      if (messageIdsSha256)
        rows.push({
          label: t("zl6.approvalDialog.rowMatchedSet", "Matched set revision"),
          value: messageIdsSha256,
        });
    }
  }

  if (reviewedEffect.version === 1 && reviewedEffect.provider === "google_calendar") {
    rows.push({
      label: t("zl6.approvalDialog.rowEffect", "Effect"),
      value: t("zl6.approvalDialog.calendarEffect", "Google Calendar {operation}", {
        operation: String(reviewedEffect.operation ?? "change"),
      }),
    });
    const calendarId = formatReviewedValue(reviewedEffect.calendarId);
    const eventId = formatReviewedValue(reviewedEffect.eventId);
    if (calendarId)
      rows.push({ label: t("zl6.approvalDialog.rowCalendar", "Calendar"), value: calendarId });
    if (eventId)
      rows.push({ label: t("zl6.approvalDialog.rowEventId", "Event ID"), value: eventId });
    const summary = formatReviewedValue(reviewedEvent.summary);
    const start = formatReviewedValue(reviewedEvent.start);
    const end = formatReviewedValue(reviewedEvent.end);
    const location = formatReviewedValue(reviewedEvent.location);
    const attendees = formatReviewedValue(reviewedEvent.attendees);
    const eventDescription = formatReviewedValue(reviewedEvent.description);
    if (summary) rows.push({ label: t("zl6.approvalDialog.rowEvent", "Event"), value: summary });
    if (start) rows.push({ label: t("zl6.approvalDialog.rowStarts", "Starts"), value: start });
    if (end) rows.push({ label: t("zl6.approvalDialog.rowEnds", "Ends"), value: end });
    if (location)
      rows.push({ label: t("zl6.approvalDialog.rowLocation", "Location"), value: location });
    if (attendees)
      rows.push({ label: t("zl6.approvalDialog.rowAttendees", "Attendees"), value: attendees });
    if (eventDescription)
      rows.push({
        label: t("zl6.approvalDialog.rowDescription", "Description"),
        value: eventDescription,
      });
    if (Object.keys(reviewedEvent).length > 0) {
      rows.push({
        label: t("zl6.approvalDialog.rowFullEvent", "Full event change"),
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={t("zl6.approvalDialog.rowFullEvent", "Full event change")}
          >
            <pre className="session-approval-code session-approval-code--multiline">
              {JSON.stringify(reviewedEvent, null, 2)}
            </pre>
          </div>
        ),
      });
    }
    if (Object.keys(reviewedPreviousEvent).length > 0) {
      rows.push({
        label: t("zl6.approvalDialog.rowExistingEvent", "Existing event to delete"),
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={t("zl6.approvalDialog.rowExistingEvent", "Existing event to delete")}
          >
            <pre className="session-approval-code session-approval-code--multiline">
              {JSON.stringify(reviewedPreviousEvent, null, 2)}
            </pre>
          </div>
        ),
      });
    }
  }

  if (reviewedEffect.version === 1 && reviewedEffect.provider === "notion") {
    rows.push({
      label: t("zl6.approvalDialog.rowEffect", "Effect"),
      value: t("zl6.approvalDialog.notionEffect", "Notion {operation}", {
        operation: String(reviewedEffect.operation ?? "change"),
      }),
    });
    const targetKind = readString(reviewedNotionTarget, "kind");
    const targetId = readString(reviewedNotionTarget, "id");
    const targetParent = formatReviewedValue(reviewedNotionTarget.parent);
    if (targetKind)
      rows.push({
        label: t("zl6.approvalDialog.rowResource", "Resource"),
        value: targetKind.replace(/_/g, " "),
      });
    if (targetId)
      rows.push({ label: t("zl6.approvalDialog.rowResourceId", "Resource ID"), value: targetId });
    if (targetParent)
      rows.push({ label: t("zl6.approvalDialog.rowParent", "Parent"), value: targetParent });
    const change = formatReviewedValue(reviewedEffect.change);
    if (change) {
      rows.push({
        label: t("zl6.approvalDialog.rowProposedChange", "Proposed change"),
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={t("zl6.approvalDialog.proposedNotion", "Proposed Notion change")}
          >
            <pre className="session-approval-code session-approval-code--multiline">{change}</pre>
          </div>
        ),
      });
    }
    const previousResource = formatReviewedValue(reviewedEffect.previousResource);
    if (previousResource) {
      rows.push({
        label: t("zl6.approvalDialog.rowExistingResource", "Existing resource"),
        value: (
          <div
            className="session-approval-code-scroll"
            role="region"
            aria-label={t("zl6.approvalDialog.existingNotion", "Existing Notion resource")}
          >
            <pre className="session-approval-code session-approval-code--multiline">
              {previousResource}
            </pre>
          </div>
        ),
      });
    }
  }

  const suggestedActions = oneTimeReview
    ? []
    : permissionPrompt?.suggestedActions?.length
      ? permissionPrompt.suggestedActions
      : [
          { action: "deny_once" as const, label: t("zl6.approvalDialog.denyOnce", "Deny once") },
          { action: "allow_once" as const, label: t("zl6.approvalDialog.allowOnce", "Allow once") },
        ];

  const allScopePairs = oneTimeReview ? null : extractScopePairs(suggestedActions);
  const hasAdvancedScopes = allScopePairs?.some(
    (pair) => !["once", "session"].includes(pair.scope),
  );
  const scopePairs = allScopePairs?.filter(
    (pair) => showAdvancedScopes || pair.scope === "once" || pair.scope === "session",
  );
  const activePair = scopePairs?.find((p) => p.scope === selectedScope) ?? scopePairs?.[0];

  const metaRowLabels = new Set([
    t("zl6.approvalDialog.rowCategory", "Category"),
    t("zl6.approvalDialog.rowTool", "Tool"),
    t("zl6.approvalDialog.rowWorkingDir", "Working directory"),
    t("zl6.approvalDialog.rowTimeout", "Timeout"),
    t("zl6.approvalDialog.rowBundle", "Bundle"),
    t("zl6.approvalDialog.rowScope", "Scope"),
    t("zl6.approvalDialog.rowReason", "Reason"),
  ]);
  const metaRows = rows.filter((row) => metaRowLabels.has(row.label));
  const contentRows = rows.filter(
    (row) =>
      !metaRowLabels.has(row.label) &&
      !(commandPreview && row.label === t("zl6.approvalDialog.rowCommand", "Command")),
  );
  const title = titleForApproval(approval.type, toolName);
  const summary =
    responsibilityActionReview.state !== "absent"
      ? t("zl6.approvalDialog.appliesOnly", "Applies only to the proposed write below")
      : commandPreview
        ? title
        : title !== description
          ? title
          : "";
  const advancedRules =
    !oneTimeReview && hasAdvancedScopes ? (
      <button
        type="button"
        className="session-approval-link"
        aria-expanded={showAdvancedScopes}
        onClick={() => {
          setShowAdvancedScopes(!showAdvancedScopes);
          setSelectedScope("once");
        }}
      >
        {showAdvancedScopes
          ? t("zl6.approvalDialog.hideAdvanced", "Hide advanced rules")
          : t("zl6.approvalDialog.advancedRules", "Advanced permission rules")}
      </button>
    ) : null;
  const approveAll =
    !oneTimeReview && onApproveAllSession && showAdvancedScopes && !details.accessProfile ? (
      <button type="button" className="session-approval-link" onClick={onApproveAllSession}>
        {t("zl6.approvalDialog.approveAllSession", "Approve all for this session")}
      </button>
    ) : null;

  return (
    <div className="session-approval-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className={
          commandPreview
            ? "session-approval-card session-approval-card--minimal session-approval-card--command"
            : "session-approval-card session-approval-card--minimal"
        }
      >
        {commandPreview ? (
          <div
            className="session-approval-command"
            role="region"
            aria-label={t("zl6.approvalDialog.commandToApprove", "Command to approve")}
          >
            <code>{commandPreview.text}</code>
          </div>
        ) : (
          <h3 className="session-approval-title">{description}</h3>
        )}
        {commandPreview?.truncated ? (
          <p className="session-approval-preview-note">
            {t(
              "zl6.approvalDialog.previewNote",
              "Preview condensed for readability. Approval still applies to the full command.",
            )}
          </p>
        ) : null}
        <div className="session-approval-meta">
          {summary && <span className="session-approval-summary">{summary}</span>}
          <button
            type="button"
            className="session-approval-link"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            {detailsOpen
              ? t("zl6.approvalDialog.hideDetails", "Hide details")
              : t("zl6.approvalDialog.details", "Details")}
          </button>
        </div>

        {contentRows.length > 0 && (
          <dl className="session-approval-details">
            {contentRows.map((row) => (
              <Fragment key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </Fragment>
            ))}
          </dl>
        )}

        <ExportRiskReview approval={approval} />

        <ApprovalDraftReview
          draft={draft}
          previews={draftPreviews}
          loading={draftPreviewLoading}
          responsibilityActionReview={
            responsibilityActionReview.state === "absent" ? undefined : responsibilityActionReview
          }
        />

        <div className="session-approval-details-panel" hidden={!detailsOpen}>
          {commandPreview && <p className="session-approval-prompt">{description}</p>}
          {metaRows.length > 0 && (
            <dl className="session-approval-details">
              {metaRows.map((row) => (
                <Fragment key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </Fragment>
              ))}
            </dl>
          )}
          {(advancedRules || approveAll) && (
            <div className="session-approval-details-links">
              {advancedRules}
              {approveAll}
            </div>
          )}
        </div>

        {oneTimeReview ? (
          <div className="session-approval-actions">
            <button
              type="button"
              className="session-approval-btn-deny"
              onClick={() => onRespond("deny_once", approval.revisionHash)}
            >
              {t("zl6.approvalDialog.denyOnce", "Deny once")}
            </button>
            {canReviewBrief &&
              (responsibilityActionReview.state === "valid" ||
                responsibilityActionReview.state === "absent") && (
                <button
                  type="button"
                  className="session-approval-btn-allow"
                  onClick={() => onRespond("allow_once", approval.revisionHash)}
                >
                  {t("zl6.approvalDialog.approveOnce", "Approve once")}
                </button>
              )}
          </div>
        ) : scopePairs ? (
          <div className="session-approval-actions session-approval-actions--scoped">
            {activePair?.coverage && (
              <p className="session-approval-coverage">
                Allow covers {activePair.coverage} Deny covers only this file.
              </p>
            )}
            <div className="session-approval-scope-row">
              <span className="session-approval-scope-label">
                {t("zl6.approvalDialog.rememberFor", "Remember for")}
              </span>
              <div
                className="session-approval-scope-tabs"
                role="group"
                aria-label={t("zl6.approvalDialog.permissionScope", "Permission scope")}
              >
                {scopePairs.map((pair) => (
                  <button
                    key={pair.scope}
                    type="button"
                    className={
                      pair.scope === selectedScope
                        ? "session-approval-scope-tab session-approval-scope-tab--active"
                        : "session-approval-scope-tab"
                    }
                    onClick={() => setSelectedScope(pair.scope)}
                    aria-pressed={pair.scope === selectedScope}
                  >
                    {pair.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="session-approval-btn-deny"
              onClick={() => activePair && onRespond(activePair.denyAction, approval.revisionHash)}
            >
              {t("zl6.approvalDialog.deny", "Deny")}
            </button>
            <button
              type="button"
              className="session-approval-btn-allow"
              onClick={() => activePair && onRespond(activePair.allowAction, approval.revisionHash)}
            >
              {t("zl6.approvalDialog.allow", "Allow")}
            </button>
          </div>
        ) : (
          <div className="session-approval-actions">
            {suggestedActions.map((action) => (
              <button
                key={action.action}
                type="button"
                className={
                  action.action.startsWith("allow_")
                    ? "session-approval-btn-allow"
                    : "session-approval-btn-deny"
                }
                onClick={() => onRespond(action.action, approval.revisionHash)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
