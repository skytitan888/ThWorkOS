import { useEffect, useRef } from "react";
import type {
  MemoryRepoHubEntry,
  MemoryRepoHubFile,
  MemoryRepoKeepTarget,
} from "../../../shared/memory-repo-types";
import { KIND_LABELS } from "./memory-knowledge-model";
import { folderFileHint } from "./memory-folder-model";
import type { MemoryHubKind } from "../../../shared/memory-hub-types";
import { useI18n } from "../../i18n";

export interface MemoryFolderKnowledgeProps {
  /** The files to show (already filtered), inbox excluded. */
  files: MemoryRepoHubFile[];
  /** `inbox.md` (filtered), shown apart as "Unreviewed". */
  inbox: MemoryRepoHubFile | null;
  /** Bots' own files (filtered), shown together under "Bots". */
  bots?: MemoryRepoHubFile[];
  /** The bot whose section to bring into view (opened from that bot). */
  focusBotId?: string;
  editing: { ref: string; draft: string } | null;
  busyRef: string | null;
  canWrite: boolean;
  canDelete: boolean;
  canOpenFile: boolean;
  onStartEdit: (entry: MemoryRepoHubEntry) => void;
  onEditDraftChange: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onPin: (entry: MemoryRepoHubEntry) => void;
  /** Keep an inbox entry as yours (absent: only "Keep and pin" is offered). */
  onKeep?: (entry: MemoryRepoHubEntry, target: MemoryRepoKeepTarget) => void;
  onDelete: (entry: MemoryRepoHubEntry) => void;
  onOpenFile: (path: string) => void;
  /** Open the task an entry was learned in (absent: the task is shown, not linked). */
  onOpenTask?: (taskId: string) => void;
}

function kindLabel(kind: string | null): string | null {
  if (!kind || kind === "identity" || kind === "preference") return null;
  return KIND_LABELS[kind as MemoryHubKind] ?? null;
}

const KEEP_ACTIONS: ReadonlyArray<{
  target: MemoryRepoKeepTarget;
  labelKey: string;
  label: string;
  titleKey: string;
  title: string;
}> = [
  {
    target: "me",
    labelKey: "mem.folder.keepMe",
    label: "Keep: about me",
    titleKey: "mem.folder.keepMeTitle",
    title: "Keep it as yours in me.md",
  },
  {
    target: "lessons",
    labelKey: "mem.folder.keepLessons",
    label: "Keep: lesson",
    titleKey: "mem.folder.keepLessonsTitle",
    title: "Keep it as yours in lessons.md",
  },
  {
    target: "workspace",
    labelKey: "mem.folder.keepWorkspace",
    label: "Keep: this workspace",
    titleKey: "mem.folder.keepWorkspaceTitle",
    title: "Keep it as yours in this workspace's file",
  },
];

function FolderEntryRow({
  entry,
  file,
  props,
}: {
  entry: MemoryRepoHubEntry;
  file: MemoryRepoHubFile;
  props: MemoryFolderKnowledgeProps;
}) {
  const { t } = useI18n();
  const editing = props.editing?.ref === entry.ref ? props.editing : null;
  const busy = props.busyRef === entry.ref;
  const kind = kindLabel(entry.kind);
  return (
    <li className="memory-knowledge-item" data-entry-ref={entry.ref}>
      {editing ? (
        <div className="memory-knowledge-edit">
          <textarea
            className="settings-input"
            aria-label={t("mem.folder.editMemory", "Edit memory")}
            value={editing.draft}
            maxLength={1000}
            onChange={(event) => props.onEditDraftChange(event.target.value)}
            disabled={busy}
          />
          <div className="memory-knowledge-actions">
            <button
              type="button"
              className="settings-button"
              onClick={props.onSaveEdit}
              disabled={busy || !editing.draft.trim()}
            >
              {busy ? t("mem.folder.saving", "Saving...") : t("mem.folder.save", "Save")}
            </button>
            <button
              type="button"
              className="memory-inline-btn"
              onClick={props.onCancelEdit}
              disabled={busy}
            >
              {t("mem.folder.cancel", "Cancel")}
            </button>
          </div>
        </div>
      ) : (
        <div className="memory-knowledge-content">{entry.text}</div>
      )}
      <div className="memory-knowledge-meta">
        <span
          className={`settings-badge settings-badge--${entry.by === "user" ? "success" : "neutral"}`}
        >
          {entry.by === "user"
            ? t("mem.folder.byYou", "By you")
            : t("mem.folder.byCoWork", "By ThWork")}
        </span>
        {entry.source === "import" && (
          <span className="settings-badge settings-badge--outline">
            {t("mem.folder.imported", "Imported")}
          </span>
        )}
        {kind && <span className="memory-knowledge-kind">{kind}</span>}
        {entry.added && <span>{t("mem.folder.added", "Added {date}", { date: entry.added })}</span>}
        {entry.taskId &&
          (props.onOpenTask ? (
            <button
              type="button"
              className="memory-inline-btn"
              onClick={() => props.onOpenTask?.(entry.taskId as string)}
            >
              {t("mem.folder.sourceTask", "Source task")}
            </button>
          ) : (
            <span>{t("mem.folder.fromTask", "From a task")}</span>
          ))}
      </div>
      {!editing && (
        <div className="memory-knowledge-actions">
          {file.role === "inbox" &&
            props.onKeep &&
            KEEP_ACTIONS.map((action) => (
              <button
                key={action.target}
                type="button"
                className="memory-inline-btn"
                onClick={() => props.onKeep?.(entry, action.target)}
                disabled={busy || !props.canWrite}
                title={t(action.titleKey, action.title)}
              >
                {t(action.labelKey, action.label)}
              </button>
            ))}
          {file.role !== "entry" && file.role !== "bot" && (
            <button
              type="button"
              className="memory-inline-btn"
              onClick={() => props.onPin(entry)}
              disabled={busy || !props.canWrite}
              title={t("mem.folder.pinTitle", "Keep it in every prompt (moves it to MEMORY.md)")}
            >
              {file.role === "inbox"
                ? t("mem.folder.keepAndPin", "Keep and pin")
                : t("mem.folder.pin", "Pin")}
            </button>
          )}
          <button
            type="button"
            className="memory-inline-btn"
            onClick={() => props.onStartEdit(entry)}
            disabled={busy || !props.canWrite}
          >
            {t("mem.folder.edit", "Edit")}
          </button>
          <button
            type="button"
            className="memory-inline-btn danger"
            onClick={() => props.onDelete(entry)}
            disabled={busy || !props.canDelete}
          >
            {t("mem.folder.delete", "Delete")}
          </button>
        </div>
      )}
    </li>
  );
}

function FolderFileSection({
  file,
  props,
}: {
  file: MemoryRepoHubFile;
  props: MemoryFolderKnowledgeProps;
}) {
  const { t } = useI18n();
  return (
    <>
      <h4>
        {file.title} <span className="memory-knowledge-count">{file.entries.length}</span>
        {file.botDeleted && (
          <span className="settings-badge settings-badge--outline">
            {t("mem.folder.botDeleted", "Bot deleted")}
          </span>
        )}
        <span className="memory-knowledge-file-path">
          {file.path} · {folderFileHint(file)}
        </span>
        {props.canOpenFile && (
          <button
            type="button"
            className="memory-inline-btn"
            onClick={() => props.onOpenFile(file.path)}
          >
            {t("mem.folder.openFile", "Open file")}
          </button>
        )}
      </h4>
      <ul className="memory-knowledge-list">
        {file.entries.map((entry) => (
          <FolderEntryRow key={entry.ref} entry={entry} file={file} props={props} />
        ))}
      </ul>
      {file.truncated && (
        <p className="settings-form-hint">
          {t("mem.folder.moreEntries", "More entries are in the file; open it to see them all.")}
        </p>
      )}
    </>
  );
}

/** The memory folder part of "What CoWork knows": one section per file, the inbox apart. */
export function MemoryFolderKnowledge(props: MemoryFolderKnowledgeProps) {
  const { t } = useI18n();
  const botsRef = useRef<HTMLElement | null>(null);
  const bots = props.bots ?? [];
  const focusVisible = Boolean(
    props.focusBotId && bots.some((file) => file.botId === props.focusBotId),
  );
  useEffect(() => {
    if (!focusVisible || !props.focusBotId) return;
    const section = botsRef.current?.querySelector<HTMLElement>(
      `[data-bot-id="${CSS.escape(props.focusBotId)}"]`,
    );
    section?.scrollIntoView?.({ block: "start" });
  }, [focusVisible, props.focusBotId]);
  return (
    <div className="memory-folder-knowledge" data-section="memory-folder">
      {props.files.map((file) => (
        <section
          key={file.path}
          className="memory-knowledge-group"
          aria-label={file.title}
          data-file={file.path}
        >
          <FolderFileSection file={file} props={props} />
        </section>
      ))}
      {bots.length > 0 && (
        <section
          ref={botsRef}
          className="memory-knowledge-group"
          aria-label={t("mem.folder.bots", "Bots")}
          data-group="bots"
        >
          <h3 className="memory-knowledge-bots-heading">{t("mem.folder.bots", "Bots")}</h3>
          <p className="settings-form-hint">
            {t(
              "mem.folder.botsHint",
              "What each bot saved about its job and what you want from it. A bot uses only its own memory, in its own conversations.",
            )}
          </p>
          {bots.map((file) => (
            <div
              key={file.path}
              className={`memory-knowledge-bot${file.botId && file.botId === props.focusBotId ? " focused" : ""}`}
              data-file={file.path}
              data-bot-id={file.botId}
            >
              <FolderFileSection file={file} props={props} />
            </div>
          ))}
        </section>
      )}
      {props.inbox && props.inbox.entries.length > 0 && (
        <details
          className="memory-knowledge-group memory-knowledge-others"
          data-file={props.inbox.path}
          data-group="unreviewed"
        >
          <summary>
            {t("mem.folder.unreviewed", "Unreviewed")}{" "}
            <span className="memory-knowledge-count">{props.inbox.entries.length}</span>
          </summary>
          <p className="settings-form-hint">
            {t(
              "mem.folder.unreviewedHint",
              "Saved by ThWork after reading untrusted content, or imported from a folder. Not used in replies until you keep it.",
            )}
          </p>
          <FolderFileSection file={props.inbox} props={props} />
        </details>
      )}
    </div>
  );
}
