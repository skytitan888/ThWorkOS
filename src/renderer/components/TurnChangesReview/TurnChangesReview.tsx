import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { buildLineDiff } from "../../../shared/line-diff";
import {
  TURN_FILE_UNDO_BLOCK_TEXT,
  type TurnChangeSet,
  type TurnFileDiff,
  type TurnFileRevertResult,
} from "../../../shared/turn-changes";
import "./turn-changes-review.css";
import { TruncatedText } from "../TruncatedText";
import { useI18n } from "../../i18n";

/** One file's changes with "Revert" on each change and on the whole file. */
function FileChanges({
  diff,
  busy,
  onRevert,
}: {
  diff: TurnFileDiff;
  busy: boolean;
  onRevert: (hunk?: { index: number; key: string }) => void;
}) {
  const { t } = useI18n();
  const hasText = typeof diff.before === "string" && typeof diff.after === "string";
  const notTextMessages: Record<NonNullable<TurnFileDiff["notText"]>, string> = {
    binary: t(
      "zl7.turnchanges.notTextBinary",
      "This file isn't text, so its changes can't be shown. You can still put the whole file back.",
    ),
    too_large: t(
      "zl7.turnchanges.notTextTooLarge",
      "This file is too large to show. You can still put the whole file back.",
    ),
    not_kept: t(
      "zl7.turnchanges.notTextNotKept",
      "No copy of this file was kept, so its changes can't be shown.",
    ),
  };
  const review = useMemo(
    () => (hasText ? buildLineDiff(diff.before!, diff.after!) : null),
    [hasText, diff.before, diff.after],
  );
  const rows = review?.rows;
  const hunks = review?.hunks;
  const canRevert = !diff.blocked;
  const byHunk = Boolean(hunks && hunks.length > 1 && canRevert && diff.kind === "modified");

  return (
    <div className="tcr-file">
      <div className="tcr-file-head">
        <span className="tcr-file-name" title={diff.path}>
          {diff.displayPath}
        </span>
        <button
          type="button"
          className="tcr-revert-file"
          disabled={!canRevert || busy}
          title={
            diff.blocked
              ? `${t("zl7.turnchanges.thisFile", "This file")} ${TURN_FILE_UNDO_BLOCK_TEXT[diff.blocked]}`
              : diff.kind === "created"
                ? t(
                    "zl7.turnchanges.revertCreatedTitle",
                    "Move the file this turn created to the Trash",
                  )
                : t(
                    "zl7.turnchanges.revertModifiedTitle",
                    "Put the whole file back as it was before this turn",
                  )
          }
          onClick={() => onRevert()}
        >
          {diff.kind === "created"
            ? t("zl7.turnchanges.removeFile", "Remove file")
            : t("zl7.turnchanges.revertFile", "Revert file")}
        </button>
      </div>
      {diff.blocked && (
        <p className="tcr-note">
          {t("zl7.turnchanges.thisFile", "This file")} {TURN_FILE_UNDO_BLOCK_TEXT[diff.blocked]}.
        </p>
      )}
      {diff.notText && <p className="tcr-note">{notTextMessages[diff.notText]}</p>}
      {hasText && !rows && (
        <p className="tcr-note">
          {t("zl7.turnchanges.changedTooMuch", "This file changed too much to show line by line.")}
        </p>
      )}
      {rows && (
        <div
          className="tcr-diff"
          role="table"
          aria-label={t("zl7.turnchanges.changesIn", "Changes in {path}", {
            path: diff.displayPath,
          })}
        >
          {rows.map((row, i) => {
            if (row.kind === "fold") {
              return (
                <div key={i} className="tcr-row tcr-fold" role="row">
                  {row.count === 1
                    ? t("zl7.turnchanges.unchangedOne", "1 unchanged line")
                    : t("zl7.turnchanges.unchangedMany", "{count} unchanged lines", {
                        count: row.count,
                      })}
                </div>
              );
            }
            const startsHunk =
              byHunk &&
              row.kind !== "context" &&
              (i === 0 || rows[i - 1].kind === "context" || rows[i - 1].kind === "fold");
            const hunk = startsHunk && hunks ? hunks[row.hunk] : undefined;
            return (
              <div key={i} className={`tcr-row tcr-${row.kind}`} role="row">
                <span className="tcr-sign" aria-hidden="true">
                  {row.kind === "added" ? "+" : row.kind === "removed" ? "−" : " "}
                </span>
                <span className="tcr-text">{row.text || " "}</span>
                {hunk && (
                  <button
                    type="button"
                    className="tcr-revert-hunk"
                    disabled={busy}
                    title={t("zl7.turnchanges.revertHunkTitle", "Put back just this change")}
                    onClick={() => onRevert({ index: hunk.index, key: hunk.key })}
                  >
                    {t("zl7.turnchanges.revert", "Revert")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Review a turn's file changes and put back a single file, or a single change in a file. The
 * agent is told what you put back on its next turn.
 */
export function TurnChangesReview({
  changeSet,
  loadFileDiff,
  revertFile,
  onClose,
}: {
  changeSet: TurnChangeSet;
  loadFileDiff: (path: string) => Promise<TurnFileDiff | null>;
  revertFile: (
    path: string,
    hunk?: { index: number; key: string },
  ) => Promise<TurnFileRevertResult>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const files = changeSet.files;
  const [selected, setSelected] = useState<string | null>(files[0]?.path ?? null);
  const [diff, setDiff] = useState<TurnFileDiff | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selected && !files.some((file) => file.path === selected)) {
      setSelected(files[0]?.path ?? null);
    }
  }, [files, selected]);

  const reload = useCallback(async () => {
    if (!selected) {
      setDiff(null);
      return;
    }
    setDiff(await loadFileDiff(selected));
  }, [selected, loadFileDiff]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const revert = async (hunk?: { index: number; key: string }) => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const result = await revertFile(selected, hunk);
      if (!result.ok)
        setError(result.error || t("zl7.turnchanges.cantRevert", "That couldn't be put back."));
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="tcr-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        className="tcr-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("zl7.turnchanges.reviewChanges", "Review changes")}
      >
        <div className="tcr-header">
          <span className="tcr-title">{t("zl7.turnchanges.reviewChanges", "Review changes")}</span>
          <button
            type="button"
            className="tcr-close"
            aria-label={t("zl7.turnchanges.close", "Close")}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {files.length === 0 ? (
          <p className="tcr-empty">
            {t("zl7.turnchanges.empty", "Nothing from this turn is left to put back.")}
          </p>
        ) : (
          <div className="tcr-body">
            <ul className="tcr-files" aria-label={t("zl7.turnchanges.filesAria", "Files")}>
              {files.map((file) => (
                <li key={file.path}>
                  <button
                    type="button"
                    className={`tcr-file-item${file.path === selected ? " selected" : ""}`}
                    aria-current={file.path === selected}
                    title={file.path}
                    onClick={() => setSelected(file.path)}
                  >
                    <TruncatedText
                      className="tcr-file-item-name"
                      mode="start"
                      text={file.displayPath}
                    />
                    {typeof file.added === "number" && typeof file.removed === "number" && (
                      <span className="tcr-file-item-lines">
                        <span className="tcr-added-count">+{file.added}</span>{" "}
                        <span className="tcr-removed-count">−{file.removed}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <div className="tcr-main">
              {error && (
                <p className="tcr-error" role="alert">
                  {error}
                </p>
              )}
              {diff ? (
                <FileChanges diff={diff} busy={busy} onRevert={(hunk) => void revert(hunk)} />
              ) : (
                <p className="tcr-note">{t("zl7.turnchanges.loading", "Loading…")}</p>
              )}
            </div>
          </div>
        )}
        <p className="tcr-footer">
          {t(
            "zl7.turnchanges.footer",
            "Only changes made with CoWork's file tools are listed. The agent is told what you put back.",
          )}
        </p>
      </div>
    </div>,
    document.body,
  );
}
