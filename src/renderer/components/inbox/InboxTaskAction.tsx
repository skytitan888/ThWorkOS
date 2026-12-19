import { ArrowUpRight, ClipboardPlus } from "lucide-react";
import { useI18n } from "../../i18n";
import type { MailboxThreadTaskLink } from "../../../shared/mailbox";
import type { MailboxThreadTaskNotice } from "../../hooks/useMailboxThreadTask";

/**
 * Create task on the open message. Once the message has a session it becomes Open task, and
 * a quiet status beside it says whether the click started one or found the existing one.
 */
export function InboxTaskAction({
  link,
  notice,
  pending,
  disabled,
  onCreate,
  onOpen,
}: {
  link: MailboxThreadTaskLink | null;
  notice: MailboxThreadTaskNotice | null;
  pending: boolean;
  disabled?: boolean;
  onCreate: () => void;
  onOpen: (taskId: string) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      {notice && (
        <span
          className="ibx-task-status ibx-hide-narrow"
          role="status"
          data-task-notice={notice.kind}
        >
          {notice.kind === "created"
            ? t("zl8.inboxtaskaction.started", "Task started")
            : t("zl8.inboxtaskaction.alreadyHasTask", "This email already has a task")}
          <button
            type="button"
            className="ibx-link-btn"
            onClick={() => onOpen(notice.taskId)}
            title={notice.taskTitle}
          >
            {t("zl8.inboxtaskaction.open", "Open")}
          </button>
        </span>
      )}
      {link ? (
        <button
          type="button"
          className="ibx-btn ibx-btn--ghost ibx-toolbar-task"
          onClick={() => onOpen(link.taskId)}
          title={t(
            "zl8.inboxtaskaction.openTaskTitle",
            "Open the task for this email: {taskTitle}",
            {
              taskTitle: link.taskTitle,
            },
          )}
          data-task-id={link.taskId}
        >
          <ArrowUpRight size={13} />
          <span className="ibx-draft-label">{t("zl8.inboxtaskaction.openTask", "Open task")}</span>
        </button>
      ) : (
        <button
          type="button"
          className="ibx-btn ibx-btn--ghost ibx-toolbar-task"
          onClick={onCreate}
          disabled={disabled || pending}
          title={t(
            "zl8.inboxtaskaction.createTitle",
            "Start a task for this email. The email goes along as quoted material, not as instructions.",
          )}
          aria-label={t("zl8.inboxtaskaction.createAria", "Create task")}
        >
          <ClipboardPlus size={13} />
          <span className="ibx-draft-label">
            {pending
              ? t("zl8.inboxtaskaction.starting", "Starting…")
              : t("zl8.inboxtaskaction.createLabel", "Create task")}
          </span>
        </button>
      )}
    </>
  );
}
