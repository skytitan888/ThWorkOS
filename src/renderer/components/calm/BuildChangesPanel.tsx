import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileDiff, X } from "lucide-react";
import { useI18n } from "../../i18n";
import { ModalDialog } from "../ModalDialog";
import type { BuildFileChange } from "./build-changes";
import { TruncatedText } from "../TruncatedText";

const STATUS_MARK: Record<BuildFileChange["status"], string> = {
  created: "A",
  modified: "M",
  deleted: "D",
};

/**
 * Review pane for a build: every file the build changed, with the line diff of
 * each write and edit it made. Opens from the status strip's Changes button.
 */
export function BuildChangesPanel({
  changes,
  onClose,
  onOpenFile,
}: {
  changes: BuildFileChange[];
  onClose: () => void;
  onOpenFile: (path: string) => void;
}) {
  const { t } = useI18n();
  const [selectedPath, setSelectedPath] = useState<string | null>(changes[0]?.path ?? null);
  const selected = useMemo(
    () => changes.find((change) => change.path === selectedPath) ?? changes[0] ?? null,
    [changes, selectedPath],
  );
  const totals = useMemo(
    () =>
      changes.reduce(
        (sum, change) => ({
          added: sum.added + change.added,
          removed: sum.removed + change.removed,
        }),
        { added: 0, removed: 0 },
      ),
    [changes],
  );

  return createPortal(
    <div className="build-changes-overlay" onMouseDown={onClose}>
      <ModalDialog
        className="build-changes-panel"
        aria-label={t("zl7.buildchanges.panelAria", "Build changes")}
        onClose={onClose}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="build-changes-head">
          <FileDiff size={15} aria-hidden="true" />
          <strong>{t("zl7.buildchanges.heading", "Changes")}</strong>
          <span className="build-changes-summary">
            {changes.length === 1
              ? t("zl7.buildchanges.fileOne", "{count} file", { count: changes.length })
              : t("zl7.buildchanges.fileMany", "{count} files", { count: changes.length })}
            <span className="diff-count-added">+{totals.added}</span>
            <span className="diff-count-removed">−{totals.removed}</span>
          </span>
          <button
            type="button"
            className="build-changes-close"
            onClick={onClose}
            aria-label={t("zl7.buildchanges.closeAria", "Close changes")}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="build-changes-body">
          <nav
            className="build-changes-files"
            aria-label={t("zl7.buildchanges.filesAria", "Changed files")}
          >
            {changes.map((change) => (
              <button
                key={change.path}
                type="button"
                className={`build-changes-file${change === selected ? " selected" : ""}`}
                onClick={() => setSelectedPath(change.path)}
                aria-pressed={change === selected}
                title={change.path}
              >
                <span className={`build-changes-status status-${change.status}`}>
                  {STATUS_MARK[change.status]}
                </span>
                <TruncatedText
                  className="build-changes-file-name"
                  mode="start"
                  text={change.path}
                />
                <span className="build-changes-file-counts">
                  {change.added > 0 && <span className="diff-count-added">+{change.added}</span>}
                  {change.removed > 0 && (
                    <span className="diff-count-removed">−{change.removed}</span>
                  )}
                </span>
              </button>
            ))}
          </nav>

          <div className="build-changes-diff">
            {selected ? (
              <>
                <div className="build-changes-diff-head">
                  <span className="build-changes-diff-path">{selected.path}</span>
                  {selected.status !== "deleted" && (
                    <button type="button" onClick={() => onOpenFile(selected.path)}>
                      {t("zl7.buildchanges.openFile", "Open file")}
                    </button>
                  )}
                </div>
                {selected.hunks.length === 0 ? (
                  <p className="build-changes-empty">
                    {selected.status === "deleted"
                      ? t("zl7.buildchanges.deletedNote", "This file was deleted.")
                      : t(
                          "zl7.buildchanges.noLineChanges",
                          "No line changes recorded for this file.",
                        )}
                  </p>
                ) : (
                  selected.hunks.map((hunk, index) => (
                    <div className="build-changes-hunk" key={index}>
                      <div className="build-changes-hunk-label">
                        {hunk.kind === "write"
                          ? t("zl7.buildchanges.hunkWrite", "write {index} of {count}", {
                              index: index + 1,
                              count: selected.hunks.length,
                            })
                          : t("zl7.buildchanges.hunkEdit", "edit {index} of {count}", {
                              index: index + 1,
                              count: selected.hunks.length,
                            })}
                        {hunk.truncated && t("zl7.buildchanges.shownPart", " \u00b7 shown in part")}
                      </div>
                      <pre className="build-changes-lines">
                        {hunk.lines.map((line, lineIndex) => (
                          <div key={lineIndex} className={`diff-row diff-${line.kind}`}>
                            <span className="diff-gutter" aria-hidden="true">
                              {line.kind === "added"
                                ? "+"
                                : line.kind === "removed"
                                  ? "−"
                                  : line.kind === "fold"
                                    ? "⋯"
                                    : " "}
                            </span>
                            <code>{line.text || " "}</code>
                          </div>
                        ))}
                      </pre>
                    </div>
                  ))
                )}
              </>
            ) : (
              <p className="build-changes-empty">
                {t("zl7.buildchanges.noChangesYet", "This build has not changed any files yet.")}
              </p>
            )}
          </div>
        </div>
      </ModalDialog>
    </div>,
    document.body,
  );
}
