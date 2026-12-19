import { useId, useMemo, useState } from "react";
import { artifactTabLabels } from "../../utils/artifact-tabs";
import { TurnChangesReview } from "../TurnChangesReview/TurnChangesReview";
import { ChevronDown, RefreshCw, RotateCcw } from "lucide-react";
import {
  artifactChecks,
  artifactReviewLabel,
  describeArtifactFinding,
  describeClearedFinding,
  hasArtifactDefect,
  reviewLimits,
  type ArtifactReview,
} from "../../../shared/artifact-review";
import { describeKeepCurrentEvery } from "../../../shared/keep-file-current";
import {
  TURN_FILE_UNDO_BLOCK_TEXT,
  type TurnChangeSet,
  type TurnChangesUndoResult,
  type TurnFileChange,
  type TurnFileDiff,
  type TurnFileRevertResult,
} from "../../../shared/turn-changes";
import { FileChipIcon } from "../markdown-components";
import { useFileActionMenu } from "../FileActionMenu";
import { useKeepFileCurrent } from "../KeepFileCurrent/keep-file-current-context";
import type { TurnOutputFile } from "./turn-outputs";
import { TruncatedText } from "../TruncatedText";
import { tr, useI18n } from "../../i18n";

const MAX_VISIBLE_FILES = 3;

function getFileName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || filePath;
}

export function describeTurnOutputs(files: TurnOutputFile[]): string {
  const count = files.length;
  const noun =
    count === 1 ? tr("zl7.turnoutputs.nounFile", "file") : tr("zl7.turnoutputs.nounFiles", "files");
  if (files.every((file) => file.action === "updated"))
    return tr("zl7.turnoutputs.updated", "Updated {count} {noun}", { count, noun });
  // A turn that both made and edited files: "Created" would call the edited ones new.
  if (files.some((file) => file.action === "updated"))
    return tr("zl7.turnoutputs.changed", "Changed {count} {noun}", { count, noun });
  return tr("zl7.turnoutputs.created", "Created {count} {noun}", { count, noun });
}

/** Lines added and removed across a turn's files, or null when none had counts. */
export function summarizeLineChanges(
  files: readonly TurnFileChange[],
): { added: number; removed: number } | null {
  let added = 0;
  let removed = 0;
  let counted = false;
  for (const file of files) {
    if (typeof file.added !== "number" || typeof file.removed !== "number") continue;
    counted = true;
    added += file.added;
    removed += file.removed;
  }
  return counted ? { added, removed } : null;
}

/** Why a turn's changes cannot be undone, naming the first file in the way, or null. */
export function describeUndoBlock(changeSet: TurnChangeSet): string | null {
  if (changeSet.undoneAt) return tr("zl7.turnoutputs.alreadyUndone", "Already undone");
  const blocked = changeSet.files.filter((file) => file.blocked);
  if (blocked.length === 0) return null;
  const first = blocked[0];
  const more =
    blocked.length > 1
      ? tr("zl7.turnoutputs.andMore", " (and {count} more)", { count: blocked.length - 1 })
      : "";
  return tr("zl7.turnoutputs.cantUndo", "Can't undo: {file} {block}{more}", {
    file: getFileName(first.displayPath),
    block: TURN_FILE_UNDO_BLOCK_TEXT[first.blocked!],
    more,
  });
}

function kindText(kind: TurnFileChange["kind"]): string {
  switch (kind) {
    case "created":
      return tr("zl7.turnoutputs.kindNew", "new");
    case "modified":
      return tr("zl7.turnoutputs.kindChanged", "changed");
    default:
      return tr("zl7.turnoutputs.kindDeleted", "deleted");
  }
}

/**
 * Confirm before putting a turn's files back: lists each file with what happens to it.
 */
function TurnUndoConfirm({
  changeSet,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  changeSet: TurnChangeSet;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="turn-undo-confirm"
      role="group"
      aria-label={t("zl7.turnoutputs.confirmAria", "Undo this turn's file changes")}
    >
      <div className="turn-undo-confirm-title">
        {changeSet.files.length === 1
          ? t("zl7.turnoutputs.undoOne", "Put this file back as it was before this turn?")
          : t(
              "zl7.turnoutputs.undoMany",
              "Put these {count} files back as they were before this turn?",
              { count: changeSet.files.length },
            )}
      </div>
      <ul className="turn-undo-files">
        {changeSet.files.map((file) => (
          <li key={file.path} className="turn-undo-file" title={file.path}>
            <TruncatedText className="turn-undo-file-name" mode="start" text={file.displayPath} />
            <span className="turn-undo-file-meta">
              {file.kind === "created"
                ? t("zl7.turnoutputs.moveToTrash", "moves to the Trash")
                : kindText(file.kind)}
              {typeof file.added === "number" && typeof file.removed === "number"
                ? ` · +${file.added} −${file.removed}`
                : ""}
              {file.blocked ? ` · ${TURN_FILE_UNDO_BLOCK_TEXT[file.blocked]}` : ""}
            </span>
          </li>
        ))}
      </ul>
      <div className="turn-undo-confirm-note">
        {t(
          "zl7.turnoutputs.notUndoneNote",
          "Changes made by commands or other apps are not undone.",
        )}
      </div>
      {error && (
        <div className="turn-undo-confirm-error" role="alert">
          {error}
        </div>
      )}
      <div className="turn-undo-confirm-actions">
        <button
          type="button"
          className="turn-undo-confirm-primary"
          onClick={onConfirm}
          disabled={busy || !changeSet.canUndo}
        >
          {busy
            ? t("zl7.turnoutputs.undoing", "Undoing\u2026")
            : t("zl7.turnoutputs.undoChanges", "Undo changes")}
        </button>
        <button
          type="button"
          className="turn-undo-confirm-cancel"
          onClick={onCancel}
          disabled={busy}
        >
          {t("zl7.turnoutputs.cancel", "Cancel")}
        </button>
      </div>
    </div>
  );
}

export function FileChecks({
  reviews,
  id,
  fileCount = reviews.length,
}: {
  reviews: ArtifactReview[];
  id: string;
  fileCount?: number;
}) {
  return (
    <div id={id} className="turn-file-checks" role="region" aria-label="File checks at delivery">
      {fileCount > reviews.length && (
        <p>
          Checks available for {reviews.length} of {fileCount} files
        </p>
      )}
      {reviews.map((review) => (
        <section key={review.path}>
          <div className="turn-check-heading">
            <strong>{review.path}</strong>
            {review.sha256 && (
              <span title={`SHA-256 at delivery · ${review.sha256}`}>
                At delivery · {review.sha256.slice(0, 8)}
              </span>
            )}
          </div>
          <p>{review.scope}</p>
          {review.findings.map((item) => (
            <p key={item.code} className="turn-check-finding">
              <strong>{describeArtifactFinding(item)}</strong> {artifactChecks[item.code][2]}
            </p>
          ))}
          {review.limit && <p className="turn-check-finding">{reviewLimits[review.limit]}</p>}
          {review.resolved && (
            <div className="turn-check-resolved">
              <strong>Cleared on recheck</strong>
              {review.resolved.findings.map((item) => (
                <p key={item.code}>{describeClearedFinding(item)}</p>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * The single end-of-turn line listing the files a turn wrote. Each file opens in the side
 * panel (right-click for other apps or Finder). The session list spans all turns.
 */
export function TurnOutputsRow({
  files,
  workspacePath,
  onOpenFile,
  onViewAll,
  changeSet,
  onUndo,
  onLoadFileDiff,
  onRevertFile,
}: {
  files: TurnOutputFile[];
  workspacePath: string;
  onOpenFile: (path: string) => void;
  onViewAll?: (primaryPath: string) => void;
  /** What the turn changed through the file tools, when recorded; enables Undo. */
  changeSet?: TurnChangeSet;
  onUndo?: () => Promise<TurnChangesUndoResult>;
  /** Review the turn's changes file by file and put back one file or one change. */
  onLoadFileDiff?: (path: string) => Promise<TurnFileDiff | null>;
  onRevertFile?: (
    path: string,
    hunk?: { index: number; key: string },
  ) => Promise<TurnFileRevertResult>;
}) {
  const { t } = useI18n();
  const { openFileActionMenu, menu } = useFileActionMenu({
    workspacePath,
    onOpenInPanel: onOpenFile,
  });
  const keepCurrent = useKeepFileCurrent();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // The turn as it was when Review opened stays the frame if every change gets put back.
  const [reviewTurnKey, setReviewTurnKey] = useState<string | null>(null);
  const [showChecks, setShowChecks] = useState(false);
  const checksId = useId();
  const reviews = changeSet?.undoneAt
    ? []
    : files.flatMap((file) => (file.review ? [file.review] : []));
  const labels = useMemo(() => artifactTabLabels(files), [files]);
  if (files.length === 0) return null;
  const lineChanges = changeSet ? summarizeLineChanges(changeSet.files) : null;
  const undoBlock = changeSet ? describeUndoBlock(changeSet) : null;
  const confirmUndo = async () => {
    if (!onUndo) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onUndo();
      if (result.ok) setConfirming(false);
      else
        setError(
          result.error || t("zl7.turnoutputs.undoFailed", "These changes could not be undone."),
        );
    } finally {
      setBusy(false);
    }
  };
  const visibleFiles = files.slice(0, MAX_VISIBLE_FILES);
  const hiddenCount = Math.max(0, files.length - MAX_VISIBLE_FILES);

  return (
    <div
      className="turn-outputs"
      role="group"
      aria-label={t("zl7.turnoutputs.regionAria", "Files from this turn")}
    >
      <span className="turn-outputs-label">{describeTurnOutputs(files)}</span>
      <span className="turn-outputs-files">
        {visibleFiles.map((file) => {
          const kept = keepCurrent?.keptCurrent(file.path);
          const keptText = kept?.enabled
            ? `${tr("zl7.turnoutputs.keptPrefix", "Kept current. ")}${describeKeepCurrentEvery(kept.settings)}`
            : "";
          return (
            <button
              key={file.path}
              type="button"
              className="turn-outputs-file"
              onClick={() => onOpenFile(file.path)}
              onContextMenu={(event) => openFileActionMenu(event, file.path)}
              title={`${file.path}${keptText ? `\n${keptText}` : ""}\n\n${t("zl7.turnoutputs.openHint", "Click to open - Right-click for more options")}`}
            >
              <FileChipIcon filePath={file.path} />
              <TruncatedText
                className="turn-outputs-file-name"
                mode="middle"
                text={labels.get(file.path) ?? getFileName(file.path)}
                title={null}
              />
              {keptText && (
                <RefreshCw size={11} className="turn-outputs-file-kept" aria-label={keptText} />
              )}
            </button>
          );
        })}
        {hiddenCount > 0 && (
          <span className="turn-outputs-more">
            {t("zl7.turnoutputs.more", "+{count} more", { count: hiddenCount })}
          </span>
        )}
      </span>
      {lineChanges && (
        <span
          className="turn-outputs-lines"
          aria-label={t("zl7.turnoutputs.linesAria", "Lines added and removed")}
        >
          <span className="turn-outputs-lines-added">+{lineChanges.added}</span>{" "}
          <span className="turn-outputs-lines-removed">−{lineChanges.removed}</span>
        </span>
      )}
      {reviews.length > 0 && (
        <button
          type="button"
          className="turn-check-toggle"
          data-attention={reviews.some(hasArtifactDefect)}
          aria-expanded={showChecks}
          aria-controls={showChecks ? checksId : undefined}
          title="See which checks ran on the files at delivery"
          onClick={() => setShowChecks(!showChecks)}
        >
          {artifactReviewLabel(reviews)}
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      )}
      {onViewAll && (
        <button
          type="button"
          className="turn-outputs-view-all"
          onClick={() => onViewAll(files[0].path)}
        >
          {t("zl7.turnoutputs.viewAll", "View all")}
        </button>
      )}
      {changeSet && !changeSet.undoneAt && onLoadFileDiff && onRevertFile && (
        <button
          type="button"
          className="turn-outputs-review"
          title={t(
            "zl7.turnoutputs.reviewTitle",
            "See each change and put back one file or one change",
          )}
          onClick={() => {
            setReviewTurnKey(changeSet.turnKey);
            setReviewing(true);
          }}
        >
          {t("zl7.turnoutputs.review", "Review")}
        </button>
      )}
      {reviewing && reviewTurnKey && onLoadFileDiff && onRevertFile && (
        <TurnChangesReview
          changeSet={changeSet ?? { turnKey: reviewTurnKey, files: [], canUndo: false }}
          loadFileDiff={onLoadFileDiff}
          revertFile={onRevertFile}
          onClose={() => setReviewing(false)}
        />
      )}
      {changeSet?.undoneAt ? (
        <span className="turn-outputs-undone">{t("zl7.turnoutputs.undone", "Undone")}</span>
      ) : changeSet && onUndo ? (
        <button
          type="button"
          className="turn-outputs-undo"
          aria-expanded={confirming}
          title={
            undoBlock ??
            t("zl7.turnoutputs.undoTitle", "Put the files this turn changed back as they were")
          }
          onClick={() => {
            setError(null);
            setConfirming((open) => !open);
          }}
        >
          <RotateCcw size={12} aria-hidden="true" />
          {t("zl7.turnoutputs.undo", "Undo")}
        </button>
      ) : null}
      {showChecks && reviews.length > 0 && (
        <FileChecks reviews={reviews} id={checksId} fileCount={files.length} />
      )}
      {confirming && changeSet && !changeSet.undoneAt && (
        <TurnUndoConfirm
          changeSet={changeSet}
          busy={busy}
          error={error ?? undoBlock}
          onConfirm={() => void confirmUndo()}
          onCancel={() => setConfirming(false)}
        />
      )}
      {menu}
    </div>
  );
}
