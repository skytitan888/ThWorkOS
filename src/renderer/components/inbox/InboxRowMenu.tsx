import { CheckSquare, ClipboardPlus, Clock, MoreHorizontal, Undo2 } from "lucide-react";
import type { MailboxTriageTab } from "../../../shared/mailbox";
import { useI18n } from "../../i18n";
import { MenuItem, Popover } from "./InboxMenu";

export type InboxRowMove = "later" | "archived" | "primary";

/** A thread row's menu: Create task and the triage moves for the tab it is in. */
export function InboxRowMenu({
  tab,
  disabled,
  onCreateTask,
  onMove,
}: {
  /** The tab the row is listed under; undefined outside the Inbox view. */
  tab?: MailboxTriageTab;
  disabled?: boolean;
  /** Left out where sessions can't be started from a message (the browser app). */
  onCreateTask?: () => void;
  onMove: (move: InboxRowMove) => void;
}) {
  const { t } = useI18n();
  return (
    // The row opens its thread on click; nothing in this menu should do that.
    <div
      className="ibx-row-menu"
      role="presentation"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Popover
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className={["ibx-row-menu-btn", open ? "is-open" : ""].filter(Boolean).join(" ")}
            onClick={toggle}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={t("zl7.inboxmenu.threadActions", "Thread actions")}
            title={t("zl7.inboxmenu.threadActions", "Thread actions")}
          >
            <MoreHorizontal size={14} />
          </button>
        )}
      >
        {(close) => {
          const pick = (run: () => void) => () => {
            close();
            run();
          };
          return (
            <div className="ibx-pop-section" role="menu">
              {onCreateTask && (
                <MenuItem
                  label={t("zl7.inboxmenu.createTask", "Create task")}
                  icon={<ClipboardPlus size={14} />}
                  disabled={disabled}
                  onSelect={pick(onCreateTask)}
                />
              )}
              {tab === "primary" && (
                <MenuItem
                  label={t("zl7.inboxmenu.snoozeTomorrow", "Snooze until tomorrow")}
                  icon={<Clock size={14} />}
                  disabled={disabled}
                  onSelect={pick(() => onMove("later"))}
                />
              )}
              {(tab === "primary" || tab === "later") && (
                <MenuItem
                  label={t("zl7.inboxmenu.markDone", "Mark done")}
                  icon={<CheckSquare size={14} />}
                  disabled={disabled}
                  onSelect={pick(() => onMove("archived"))}
                />
              )}
              {(tab === "later" || tab === "archived") && (
                <MenuItem
                  label={t("zl7.inboxmenu.movePrimary", "Move to Primary")}
                  icon={<Undo2 size={14} />}
                  disabled={disabled}
                  onSelect={pick(() => onMove("primary"))}
                />
              )}
            </div>
          );
        }}
      </Popover>
    </div>
  );
}
