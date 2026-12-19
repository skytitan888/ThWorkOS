import { useEffect, useRef, useState } from "react";
import { ExternalLink, GitPullRequest, RefreshCw, Wrench } from "lucide-react";
import { tr, useI18n } from "../../i18n";
import {
  describeBlocker,
  pullRequestHeadline,
  pullRequestTone,
  repairChoices,
  repairMessage,
  REPAIR_LABELS,
  type PullRequestRef,
  type PullRequestRepairKind,
  type PullRequestStatus,
  type PullRequestStatusResult,
} from "../../../shared/pull-request-follow-up";
import { usePullRequestStatus } from "../../hooks/usePullRequestStatus";
import "./pull-request-follow-up.css";

function reviewText(review: NonNullable<PullRequestStatus["review"]>): string {
  switch (review) {
    case "approved":
      return tr("zl8.prchips.reviewApproved", "Approved");
    case "changes_requested":
      return tr("zl8.prchips.reviewChanges", "Changes requested");
    case "review_required":
      return tr("zl8.prchips.reviewRequired", "Waiting for review");
  }
}

/** "3 passed, 1 failing, 1 cancelled, 2 running", or "No checks". */
export function describeChecks(checks: PullRequestStatus["checks"]): string {
  const parts: string[] = [];
  if (checks.passed)
    parts.push(tr("zl8.prchips.passed", "{count} passed", { count: checks.passed }));
  if (checks.failed)
    parts.push(tr("zl8.prchips.failing", "{count} failing", { count: checks.failed }));
  if (checks.cancelled)
    parts.push(tr("zl8.prchips.cancelled", "{count} cancelled", { count: checks.cancelled }));
  if (checks.pending)
    parts.push(tr("zl8.prchips.running", "{count} running", { count: checks.pending }));
  return parts.length ? parts.join(", ") : tr("zl8.prchips.noChecks", "No checks");
}

function ago(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return tr("zl8.prchips.justNow", "just now");
  const minutes = Math.round(seconds / 60);
  return minutes === 1
    ? tr("zl8.prchips.oneMinuteAgo", "1 minute ago")
    : tr("zl8.prchips.minutesAgo", "{minutes} minutes ago", { minutes });
}

function chipText(result: PullRequestStatusResult | null, loading: boolean): string {
  if (result?.ok) return pullRequestHeadline(result.status);
  if (result && !result.ok) return tr("zl8.prchips.statusUnavailable", "Status unavailable");
  return loading ? tr("zl8.prchips.checking", "Checking…") : "";
}

function chipTone(result: PullRequestStatusResult | null): string {
  return result?.ok ? pullRequestTone(result.status) : "unknown";
}

export function PullRequestDetails({
  taskId,
  pr,
  result,
  loading,
  onRefresh,
  onClose,
}: {
  taskId: string;
  pr: PullRequestRef;
  result: PullRequestStatusResult | null;
  loading: boolean;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [sent, setSent] = useState<PullRequestRepairKind | null>(null);
  const [failed, setFailed] = useState(false);
  const status = result?.ok ? result.status : null;
  const choices = status ? repairChoices(status) : [];
  const canSend = typeof window.electronAPI?.sendMessage === "function";

  const repair = (kind: PullRequestRepairKind) => {
    setFailed(false);
    void Promise.resolve(window.electronAPI.sendMessage(taskId, repairMessage(kind, pr)))
      .then(() => {
        setSent(kind);
        onClose();
      })
      .catch(() => setFailed(true));
  };

  return (
    <div
      className="prfu-popover"
      role="dialog"
      aria-label={t("zl8.prchips.aria", "Pull request #{number}", { number: pr.number })}
    >
      <div className="prfu-popover-head">
        <span className="prfu-popover-repo">
          {pr.owner}/{pr.repo} #{pr.number}
        </span>
        {status && <span className="prfu-popover-title">{status.title}</span>}
        {status?.headBranch && (
          <span className="prfu-popover-branch">
            {status.headBranch} → {status.baseBranch}
          </span>
        )}
      </div>

      {result && !result.ok && <p className="prfu-popover-note">{result.message}</p>}

      {status && (
        <dl className="prfu-facts">
          <dt>{t("zl8.prchips.state", "State")}</dt>
          <dd>{pullRequestHeadline(status)}</dd>
          <dt>{t("zl8.prchips.checks", "Checks")}</dt>
          <dd>
            {describeChecks(status.checks)}
            {status.checks.failingNames.length > 0 && (
              <span className="prfu-check-names prfu-failing">
                {t("zl8.prchips.failingNames", "Failing: {names}", {
                  names: status.checks.failingNames.join(", "),
                })}
              </span>
            )}
            {status.checks.cancelledNames.length > 0 && (
              <span className="prfu-check-names prfu-cancelled">
                {t("zl8.prchips.cancelledNames", "Cancelled: {names}", {
                  names: status.checks.cancelledNames.join(", "),
                })}
              </span>
            )}
          </dd>
          <dt>{t("zl8.prchips.review", "Review")}</dt>
          <dd>
            {status.review ? reviewText(status.review) : t("zl8.prchips.noReview", "No review yet")}
          </dd>
          <dt>{t("zl8.prchips.comments", "Comments")}</dt>
          <dd>{status.comments}</dd>
        </dl>
      )}

      {status && status.blockers.length > 0 && (
        <div className="prfu-blockers">
          <span className="prfu-section-label">
            {t("zl8.prchips.beforeMerge", "Before it can merge")}
          </span>
          <ul>
            {status.blockers.map((blocker) => (
              <li key={blocker}>{describeBlocker(blocker)}</li>
            ))}
          </ul>
        </div>
      )}

      {canSend && choices.length > 0 && (
        <div className="prfu-repair" role="group" aria-label={t("zl8.prchips.repair", "Repair")}>
          <span className="prfu-section-label">
            <Wrench size={12} aria-hidden="true" /> {t("zl8.prchips.repairLabel", "Repair")}
          </span>
          {choices.map((kind) => (
            <button
              key={kind}
              type="button"
              className="prfu-repair-item"
              disabled={sent === kind}
              onClick={() => repair(kind)}
            >
              {REPAIR_LABELS[kind]}
            </button>
          ))}
          {failed && (
            <span className="prfu-popover-note">
              {t("zl8.prchips.sendFailed", "Couldn't send. Try again.")}
            </span>
          )}
        </div>
      )}

      <div className="prfu-popover-foot">
        <button
          type="button"
          className="prfu-link"
          onClick={() => void window.electronAPI?.openExternal?.(pr.url)}
        >
          <ExternalLink size={12} aria-hidden="true" />{" "}
          {t("zl8.prchips.openGithub", "Open on GitHub")}
        </button>
        <button type="button" className="prfu-link" disabled={loading} onClick={onRefresh}>
          <RefreshCw size={12} aria-hidden="true" className={loading ? "prfu-spin" : undefined} />{" "}
          {t("zl8.prchips.refresh", "Refresh")}
        </button>
        {status && (
          <span className="prfu-updated">
            {t("zl8.prchips.updated", "Updated {time}", {
              time: ago(status.fetchedAt, Date.now()),
            })}
          </span>
        )}
      </div>
    </div>
  );
}

function PullRequestChip({
  taskId,
  pr,
  result,
  loading,
  onRefresh,
}: {
  taskId: string;
  pr: PullRequestRef;
  result: PullRequestStatusResult | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const text = chipText(result, loading);
  return (
    <div className="prfu-chip-wrap" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className={`prfu-chip prfu-tone-${chipTone(result)}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t("zl8.prchips.title", "Pull request #{number}{suffix}", {
          number: pr.number,
          suffix: text ? `: ${text}` : "",
        })}
        onClick={() => setOpen((value) => !value)}
      >
        <GitPullRequest size={13} aria-hidden="true" />
        <span className="prfu-chip-number">#{pr.number}</span>
        {text && <span className="prfu-chip-status">{text}</span>}
      </button>
      {open && (
        <PullRequestDetails
          taskId={taskId}
          pr={pr}
          result={result}
          loading={loading}
          onRefresh={onRefresh}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

/** One chip per pull request this session opened, with live status and a Repair menu. */
export function PullRequestChips({
  taskId,
  pullRequests,
}: {
  taskId: string;
  pullRequests: readonly PullRequestRef[];
}) {
  const { t } = useI18n();
  const { entries, refresh } = usePullRequestStatus(taskId, pullRequests);
  if (pullRequests.length === 0) return null;
  return (
    <div
      className="prfu-chips"
      aria-label={t("zl8.prchips.listAria", "Pull requests this session opened")}
    >
      {pullRequests.map((pr) => (
        <PullRequestChip
          key={pr.url}
          taskId={taskId}
          pr={pr}
          result={entries[pr.url]?.result ?? null}
          loading={entries[pr.url]?.loading ?? false}
          onRefresh={() => refresh(pr)}
        />
      ))}
    </div>
  );
}
