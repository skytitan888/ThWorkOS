import { classifyRunOutcome } from "../../../shared/run-outcome";
import { describeOutcomeFollowUp } from "../../../shared/run-outcome-presentation";
import { useCallback, useEffect, useState } from "react";
import type { MergeReview, MergeReviewGroup, MergeReviewTask } from "../../../shared/types";
import { useI18n } from "../../i18n";

/**
 * Build > Merge review (shared-change coordination, agent-first roadmap WP11): worktree builds
 * of this folder waiting to merge, grouped by intent. A Compare request is one group of
 * alternatives (merge one, discard the rest); different groups must combine, so the card lists
 * files more than one group changed and pairs that would conflict.
 */
export function BuildMergeReview({
  workspaceId,
  onOpenBuild,
}: {
  workspaceId: string;
  onOpenBuild?: (taskId: string) => void;
}) {
  const { t } = useI18n();
  const api = window.electronAPI;
  const [review, setReview] = useState<MergeReview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api?.getMergeReview) return;
    try {
      const next = await api.getMergeReview(workspaceId);
      if (next.workspaceId === workspaceId) setReview(next);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : t("build.merge.loadError", "Could not load the merge review."),
      );
    }
  }, [api, workspaceId, t]);

  useEffect(() => {
    setReview(null);
    setMessage(null);
    void load();
  }, [load]);

  if (!api?.getMergeReview || !review || review.groups.length === 0) return null;

  const titleOf = (taskId: string) =>
    review.groups.flatMap((group) => group.tasks).find((task) => task.taskId === taskId)?.title ??
    taskId;

  const merge = async (task: MergeReviewTask) => {
    if (busy || !classifyRunOutcome(task).canAdvance) return;
    setBusy(task.taskId);
    setMessage(null);
    try {
      const result = (await api.mergeWorktree(task.taskId)) as {
        success?: boolean;
        error?: string;
        conflictFiles?: string[];
      };
      setMessage(
        result?.success
          ? t("build.merge.merged", 'Merged "{title}".', { title: task.title })
          : result?.conflictFiles?.length
            ? t("build.merge.conflicts", '"{title}" conflicts in {files}.', {
                title: task.title,
                files: result.conflictFiles.join(", "),
              })
            : result?.error ||
              t("build.merge.mergeFailed", 'Could not merge "{title}".', { title: task.title }),
      );
      await load();
    } finally {
      setBusy(null);
    }
  };

  const discardOthers = async (group: MergeReviewGroup, keep: MergeReviewTask) => {
    if (busy) return;
    const others = group.tasks.filter((task) => task.taskId !== keep.taskId);
    const confirmed = window.confirm(
      t(
        "build.merge.confirmDiscard",
        "Remove the other {count} variant worktree{plural}? Changes in them that were not merged are lost.",
        {
          count: others.length,
          plural: others.length === 1 ? "" : "s",
        },
      ),
    );
    if (!confirmed) return;
    setBusy(keep.taskId);
    try {
      for (const task of others) await api.cleanupWorktree(task.taskId);
      setMessage(
        t("build.merge.kept", "Kept variant {variant} and removed the others.", {
          variant: keep.variant ?? "",
        }).replace("  ", " "),
      );
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      className="calm-build-recent calm-build-review"
      aria-label={t("build.merge.sectionLabel", "Merge review")}
    >
      <div className="calm-build-recent-head">
        <span>{t("build.merge.heading", "merge review")}</span>
        <button type="button" className="calm-build-review-refresh" onClick={() => void load()}>
          {t("build.merge.refresh", "refresh")}
        </button>
      </div>
      <div className="calm-build-review-body">
        {review.groups.map((group) => (
          <div key={group.compareGroupId ?? group.intent} className="calm-build-review-group">
            <div className="calm-build-review-intent">
              {group.compareGroupId
                ? t("build.merge.compareGroup", "Compare · {count} variants · {intent}", {
                    count: group.tasks.length,
                    intent: group.intent,
                  })
                : group.intent}
            </div>
            <ul>
              {group.tasks.map((task) => (
                <li key={task.taskId} className="calm-build-review-task">
                  <button
                    type="button"
                    className="calm-build-review-title"
                    onClick={() => onOpenBuild?.(task.taskId)}
                    disabled={!onOpenBuild}
                  >
                    {task.variant
                      ? t("build.merge.variant", "Variant {n}", { n: task.variant })
                      : task.title}
                  </button>
                  <span className="calm-build-review-meta">
                     {t(
                       "build.merge.meta",
                       "{branch} · {status} · +{additions} −{deletions} in {files} {plural}",
                       {
                         branch: task.branch,
                         status: classifyRunOutcome(task).label,
                         additions: task.diff.additions,
                         deletions: task.diff.deletions,
                         files: task.diff.files,
                         plural: task.diff.files === 1 ? "file" : "files",
                       },
                     )}
                  </span>
                  <span
                    className={`calm-build-review-check ${
                      task.check ? (task.check.passed ? "tone-done" : "tone-error") : ""
                    }`}
                    title={task.check?.message}
                  >
                    {task.check
                      ? task.check.passed
                        ? t("build.merge.checkPassed", "check passed")
                        : t("build.merge.checkFailed", "check failed")
                      : t("build.merge.noCheck", "no check")}
                  </span>
                  <button
                    type="button"
                    className="calm-build-review-action"
                    disabled={Boolean(busy) || !classifyRunOutcome(task).canAdvance}
                    title={
                       classifyRunOutcome(task).canAdvance
                         ? t("build.merge.hintMerge", "Merge into the base branch")
                         : describeOutcomeFollowUp(task, classifyRunOutcome(task)) ||
                           t("build.merge.hintWaiting", "Waiting for a verified build")
                    }
                    onClick={() => void merge(task)}
                  >
                    {busy === task.taskId
                      ? t("build.merge.working", "Working…")
                      : t("build.merge.action", "Merge")}
                  </button>
                  {group.compareGroupId && group.tasks.length > 1 && (
                    <button
                      type="button"
                      className="calm-build-review-action"
                      disabled={Boolean(busy)}
                      onClick={() => void discardOthers(group, task)}
                    >
                      {t("build.merge.keepOnly", "Keep only this")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {(review.checks.overlaps.length > 0 || review.checks.conflicts.length > 0) && (
          <div className="calm-build-review-checks" role="status">
            {review.checks.conflicts.map((conflict) => (
              <p key={conflict.taskIds.join(":")} className="tone-error">
                {t("build.merge.conflictNote", 'Would conflict: "{a}" and "{b}" in {files}', {
                  a: titleOf(conflict.taskIds[0]),
                  b: titleOf(conflict.taskIds[1]),
                  files: conflict.files.join(", "),
                })}
              </p>
            ))}
            {review.checks.overlaps.map((overlap) => (
              <p key={overlap.path}>
                {t("build.merge.overlapNote", "Changed by more than one build: {path} ({names})", {
                  path: overlap.path,
                  names: overlap.taskIds.map(titleOf).join(", "),
                })}
              </p>
            ))}
          </div>
        )}
        {!review.checks.conflictCheckAvailable && (
          <p className="calm-build-review-note">
            {t(
              "build.merge.gitNote",
              "The conflict check needs Git 2.38 or later; only overlapping files are shown.",
            )}
          </p>
        )}
        {message && (
          <p className="calm-build-review-note" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
