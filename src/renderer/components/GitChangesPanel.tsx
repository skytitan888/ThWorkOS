import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Check, GitBranch, RefreshCw } from "lucide-react";
import "./GitChangesPanel.css";
import type {
  BrowserGitApi,
  BrowserGitDiffSummary,
  BrowserGitFileStatus,
  BrowserGitStatusSummary,
} from "../../shared/host-api/git";
import type { Workspace } from "../../shared/types";
import { getHostCapabilityReason, hasHostCapability } from "../host/browser-capabilities";
import { tr, useI18n } from "../i18n";
import { TruncatedText } from "./TruncatedText";

interface GitChangesPanelProps {
  workspace: Workspace | null;
}

type GitDiffRequest = Parameters<BrowserGitApi["diff"]>[0];
type GitDiffState = { request: GitDiffRequest } & (
  | { result: BrowserGitDiffSummary }
  | { error: string }
);

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : tr("views.git.repoRequestFailed", "The repository request failed.");
}

function fileStatusLabel(file: BrowserGitFileStatus): string {
  if (file.conflicted) return tr("views.git.labelConflict", "Conflict");
  if (file.untracked) return tr("views.git.labelUntracked", "Untracked");
  if (file.staged && file.unstaged) return tr("views.git.labelStagedModified", "Staged + modified");
  if (file.staged) return tr("views.git.labelStaged", "Staged");
  return tr("views.git.labelModified", "Modified");
}

export function GitChangesPanel({ workspace }: GitChangesPanelProps) {
  const api = window.coworkBrowserGit;
  const { t } = useI18n();
  if (!workspace) {
    return (
      <main className="main-content git-changes-view">
        <div className="git-changes-empty">
          {t("views.git.chooseProject", "Choose a project to view its Git changes.")}
        </div>
      </main>
    );
  }
  if (!hasHostCapability("git.read") || !api) {
    return (
      <main className="main-content git-changes-view">
        <header className="git-changes-header">
          <GitBranch size={20} aria-hidden="true" />
          <div>
            <span>{t("views.git.workspaceLabel", "Workspace")}</span>
            <h1>{t("views.git.title", "Git Changes")}</h1>
          </div>
        </header>
        <div className="git-changes-empty" role="status">
          {getHostCapabilityReason("git.read") ??
            t("views.git.unavailable", "Git Changes are unavailable in this browser session.")}
        </div>
      </main>
    );
  }
  return <GitWorkspaceChanges key={workspace.id} workspace={workspace} api={api} />;
}

function GitWorkspaceChanges({ workspace, api }: { workspace: Workspace; api: BrowserGitApi }) {
  const workspaceId = workspace.id;
  const { t } = useI18n();
  const [status, setStatus] = useState<BrowserGitStatusSummary | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [showStagedDiff, setShowStagedDiff] = useState(false);
  const [diff, setDiff] = useState<GitDiffState | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [commitMessage, setCommitMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const statusRequestId = useRef(0);
  const active = useRef(false);

  const writeAvailable = hasHostCapability("git.write") && workspace.permissions.write === true;
  const writeReason =
    workspace.permissions.write === true
      ? getHostCapabilityReason("git.write")
      : t("views.git.readOnly", "This workspace is read-only.");

  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      statusRequestId.current++;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!active.current) return;
    const requestId = ++statusRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const next = await api.status(workspaceId);
      if (next.workspaceId !== workspaceId)
        throw new Error(
          t("views.git.hostWorkspaceMismatch", "The host returned another workspace."),
        );
      if (requestId !== statusRequestId.current) return;
      setStatus(next);
      setSelectedPath((current) =>
        next.files.some((file) => file.path === current) ? current : (next.files[0]?.path ?? null),
      );
    } catch (refreshError) {
      if (requestId === statusRequestId.current) setError(errorMessage(refreshError));
    } finally {
      if (requestId === statusRequestId.current) setLoading(false);
    }
  }, [api, workspaceId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedFile = useMemo(
    () => status?.files.find((file) => file.path === selectedPath) ?? null,
    [selectedPath, status?.files],
  );
  const diffRequest = useMemo(
    () =>
      selectedFile && (!selectedFile.untracked || showStagedDiff)
        ? { workspaceId, relativePath: selectedFile.path, staged: showStagedDiff }
        : null,
    [selectedFile, showStagedDiff, workspaceId],
  );
  const selectedDiff = diff?.request === diffRequest ? diff : null;

  useEffect(() => {
    if (!diffRequest) return;
    let current = true;
    void api
      .diff(diffRequest)
      .then((result) => {
        if (current) setDiff({ request: diffRequest, result });
      })
      .catch((diffError: unknown) => {
        if (current) setDiff({ request: diffRequest, error: errorMessage(diffError) });
      });
    return () => {
      current = false;
    };
  }, [api, diffRequest]);

  const mutateFile = async (action: "stage" | "unstage", file: BrowserGitFileStatus) => {
    if (!status?.revision || !writeAvailable || busyPath !== null || committing) return;
    setBusyPath(file.path);
    setError(null);
    setNotice(null);
    try {
      await api[action]({
        workspaceId,
        expectedRevision: status.revision,
        relativePaths: [file.path],
      });
      if (!active.current) return;
      setNotice(
        action === "stage"
          ? t("views.git.stagedNotice", "{path} staged.", { path: file.path })
          : t("views.git.unstagedNotice", "{path} unstaged.", { path: file.path }),
      );
      await refresh();
    } catch (mutationError) {
      if (!active.current) return;
      setError(errorMessage(mutationError));
      if (/repository changed|refresh git changes/i.test(errorMessage(mutationError))) {
        await refresh();
      }
    } finally {
      if (active.current) setBusyPath(null);
    }
  };

  const commit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!status?.revision || !writeAvailable || committing || busyPath !== null) return;
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.commit({
        workspaceId,
        expectedRevision: status.revision,
        message: commitMessage.trim(),
      });
      if (!active.current) return;
      setCommitMessage("");
      setNotice(
        result.commitSha
          ? t("views.git.commitCreated", "Created commit {sha}.", {
              sha: result.commitSha.slice(0, 8),
            })
          : t("views.git.commitCompleted", "Commit completed."),
      );
      await refresh();
    } catch (commitError) {
      if (!active.current) return;
      setError(errorMessage(commitError));
      if (/repository changed|refresh git changes/i.test(errorMessage(commitError))) {
        await refresh();
      }
    } finally {
      if (active.current) setCommitting(false);
    }
  };

  const stagedFiles = status?.files.filter((file) => file.staged) ?? [];
  const commitDisabled =
    !writeAvailable ||
    committing ||
    busyPath !== null ||
    !commitMessage.trim() ||
    !status?.stagedChanges ||
    Boolean(status.filesTruncated) ||
    Boolean(status.conflictedFiles);

  return (
    <main className="main-content git-changes-view">
      <header className="git-changes-header">
        <GitBranch size={20} aria-hidden="true" />
        <div>
          <span>{workspace.name}</span>
          <h1>{t("views.git.title", "Git Changes")}</h1>
        </div>
        {status?.branch && <code className="git-changes-branch">{status.branch}</code>}
        <button
          type="button"
          className="git-refresh-button"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "spinning" : ""} aria-hidden="true" />
          {t("views.git.refresh", "Refresh")}
        </button>
      </header>

      {error && (
        <div className="git-changes-message error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="git-changes-message success" role="status">
          {notice}
        </div>
      )}
      {writeReason && (
        <div className="git-changes-message muted" role="status">
          {writeReason}
        </div>
      )}
      {status?.filesTruncated && (
        <div className="git-changes-message muted" role="status">
          {t(
            "views.git.filesTruncated",
            "Showing the first {count} changed files. Refresh after reducing the change set to commit safely.",
            { count: status.files.length },
          )}
        </div>
      )}

      {status && !status.isRepository ? (
        <section className="git-changes-empty" role="status">
          <GitBranch size={22} aria-hidden="true" />
          <strong>{t("views.git.notRepo", "This project is not a Git repository.")}</strong>
          <span>
            {t(
              "views.git.notRepoHint",
              "Open a Git-backed project to review and commit changes here.",
            )}
          </span>
        </section>
      ) : (
        <div className="git-changes-layout">
          <section
            className="git-changes-files"
            aria-label={t("views.git.changedFilesAria", "Changed files")}
          >
            <div className="git-changes-section-title">
              <h2>{t("views.git.changes", "Changes")}</h2>
              <span>{status?.changedFiles ?? 0}</span>
            </div>
            {loading && !status ? (
              <div className="git-changes-empty">
                {t("views.git.loadingRepo", "Loading repository…")}
              </div>
            ) : !status ? (
              <div className="git-changes-empty">
                {error
                  ? t("views.git.statusFailed", "Git status could not be loaded.")
                  : t("views.git.loadingRepo", "Loading repository…")}
              </div>
            ) : status.files.length ? (
              <ul>
                {status.files.map((file) => (
                  <li key={`${file.path}:${file.status}`}>
                    <button
                      type="button"
                      className={`git-changes-file${selectedPath === file.path ? " selected" : ""}`}
                      onClick={() => setSelectedPath(file.path)}
                      aria-pressed={selectedPath === file.path}
                      title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
                    >
                      <span className="git-changes-file-state" aria-hidden="true">
                        {file.status.trim() || "?"}
                      </span>
                      <TruncatedText
                        className="git-changes-file-name"
                        mode="start"
                        text={file.path}
                      />
                      <span className="git-changes-file-label">{fileStatusLabel(file)}</span>
                    </button>
                    {file.conflicted ? (
                      <span
                        className="git-changes-action-reason"
                        title={t(
                          "views.git.resolveTitle",
                          "Resolve conflicts in the desktop app first",
                        )}
                      >
                        {t("views.git.resolveDesktop", "Resolve in desktop")}
                      </span>
                    ) : file.staged ? (
                      <button
                        type="button"
                        className="git-changes-inline-action"
                        onClick={() => void mutateFile("unstage", file)}
                        disabled={!writeAvailable || committing || busyPath !== null}
                        title={writeReason ?? t("views.git.unstageTitle", "Unstage this file")}
                      >
                        {busyPath === file.path
                          ? t("views.git.working", "Working…")
                          : t("views.git.unstage", "Unstage")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="git-changes-inline-action"
                        onClick={() => void mutateFile("stage", file)}
                        disabled={!writeAvailable || committing || busyPath !== null}
                        title={writeReason ?? t("views.git.stageTitle", "Stage this file")}
                      >
                        {busyPath === file.path
                          ? t("views.git.working", "Working…")
                          : t("views.git.stage", "Stage")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="git-changes-empty">{t("views.git.clean", "Working tree clean.")}</div>
            )}
          </section>

          <section
            className="git-changes-detail"
            aria-label={t("views.git.selectedChangeAria", "Selected change")}
          >
            {selectedFile ? (
              <>
                <div className="git-changes-detail-header">
                  <div>
                    <span>{fileStatusLabel(selectedFile)}</span>
                    <h2>{selectedFile.path}</h2>
                  </div>
                  <div
                    className="git-changes-diff-tabs"
                    role="tablist"
                    aria-label={t("views.git.diffVersionAria", "Diff version")}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!showStagedDiff}
                      onClick={() => setShowStagedDiff(false)}
                    >
                      {t("views.git.workingTree", "Working tree")}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={showStagedDiff}
                      onClick={() => setShowStagedDiff(true)}
                    >
                      {t("views.git.staged", "Staged")}
                    </button>
                  </div>
                </div>
                {selectedFile.untracked && !showStagedDiff ? (
                  <pre className="git-changes-diff-empty">
                    {t("views.git.stageNewFile", "Stage this new file to review its diff.")}
                  </pre>
                ) : selectedDiff && "error" in selectedDiff ? (
                  <div className="git-changes-message error" role="alert">
                    {selectedDiff.error}
                  </div>
                ) : selectedDiff ? (
                  <pre className="git-changes-diff">
                    {selectedDiff.result.diff || t("views.git.noDiff", "No changes in this diff.")}
                  </pre>
                ) : (
                  <pre className="git-changes-diff-empty">
                    {t("views.git.loadingDiff", "Loading diff…")}
                  </pre>
                )}
              </>
            ) : (
              <div className="git-changes-empty">
                <Check size={20} aria-hidden="true" />
                {t("views.git.selectFile", "Select a file to inspect its diff.")}
              </div>
            )}
          </section>

          <form className="git-changes-commit" onSubmit={(event) => void commit(event)}>
            <div className="git-changes-section-title">
              <h2>{t("views.git.commitStaged", "Commit staged changes")}</h2>
              <span>
                {t("views.git.filesCount", "{count} files", { count: status?.stagedChanges ?? 0 })}
              </span>
            </div>
            <label htmlFor="git-commit-message">
              {t("views.git.commitMessageLabel", "Commit message")}
            </label>
            <textarea
              id="git-commit-message"
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.target.value)}
              maxLength={4000}
              placeholder={t("views.git.describeChange", "Describe this change")}
              disabled={!writeAvailable || committing}
            />
            <button type="submit" disabled={commitDisabled} title={writeReason}>
              {committing
                ? t("views.git.committing", "Committing…")
                : t("views.git.commitStaged", "Commit staged changes")}
            </button>
            {stagedFiles.length > 0 && (
              <small>{t("views.git.onlyStaged", "Only staged files will be included.")}</small>
            )}
            {status?.conflictedFiles ? (
              <small>
                {t("views.git.resolveConflicts", "Resolve merge conflicts before committing.")}
              </small>
            ) : null}
          </form>
        </div>
      )}
    </main>
  );
}
