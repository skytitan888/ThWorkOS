import { useMemo, useEffect, useSyncExternalStore, useState } from "react";
import type { BotWorkItem } from "../../shared/types";
import { BotWorkResultLoader } from "../utils/bot-work-result-loader";
import { hasHostMethods } from "../host/browser-capabilities";
import { tr } from "../i18n";
/** The recorded verification verdict, in plain words. */
const verificationLabels: Record<BotWorkItem["verification"], string> = {
  passed: "Checked",
  partial: "Partly checked",
  failed: "Check failed",
  unverified: "Not checked",
};
const outputLabels = {
  matches: "Current file matches this revision",
  changed: "File changed since this revision",
  missing: "File is missing",
  unavailable: "Current file could not be checked",
  not_current: "Revision is not current",
};
/** "3h ago" for recent times, a date for older ones. */
function formatAge(time: number, now = Date.now()): string {
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return tr("zl14.botWork.justNow", "just now");
  if (minutes < 60) return tr("zl14.botWork.minutesAgo", "{n}m ago", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return tr("zl14.botWork.hoursAgo", "{n}h ago", { n: hours });
  const days = Math.round(hours / 24);
  if (days <= 30) return tr("zl14.botWork.daysAgo", "{n}d ago", { n: days });
  return new Date(time).toLocaleDateString();
}

export function BotWorkResultCard({
  item,
  workspaceId,
  botId,
  onOpenWork,
}: {
  item: BotWorkItem;
  workspaceId: string;
  botId: string;
  onOpenWork: () => void;
}) {
  const [open, setOpen] = useState(false);
  const available =
    hasHostMethods("getBotWorkResult") && typeof window.electronAPI.getBotWorkResult === "function";
  const loader = useMemo(
    () =>
      new BotWorkResultLoader((request) => window.electronAPI.getBotWorkResult(request), {
        workspaceId,
        agentRoleId: botId,
        taskId: item.taskId!,
      }),
    [workspaceId, botId, item.taskId, item.updatedAt],
  );
  const state = useSyncExternalStore(loader.subscribe, loader.getSnapshot);
  useEffect(() => {
    loader.activate();
    if (open && available) void loader.load();
    return () => loader.dispose();
  }, [loader, open, available]);
  const result =
    state.result?.request.workspaceId === workspaceId &&
    state.result.request.agentRoleId === botId &&
    state.result.request.taskId === item.taskId
      ? state.result
      : null;
  return (
    <section className="bot-result-card" aria-label={tr("zl14.botWork.result", "Result")}>
      <p>{item.resultSummary || tr("zl14.botWork.noSummaryRecorded", "No summary recorded.")}</p>
      <div className="bot-result-row">
        <span className={`bot-result-verdict ${item.verification}`}>
          {tr(
            `zl14.botWork.verification.${item.verification}`,
            verificationLabels[item.verification],
          )}
        </span>
        <button
          type="button"
          disabled={!available || !item.taskId}
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          title={
            available
              ? undefined
              : tr("zl14.botWork.detailsUnavailableTitle", "Result details are unavailable here")
          }
        >
          {open
            ? tr("zl14.botWork.hideDetails", "Hide details")
            : tr("zl14.botWork.details", "Details")}
        </button>
        {item.taskId ? (
          <button type="button" onClick={onOpenWork}>
            {tr("zl14.botWork.open", "Open")}
          </button>
        ) : null}
      </div>
      {open && (
        <div aria-live="polite">
          {state.loading && (
            <p>
              {tr("zl14.botWork.checking", "Checking saved evidence and current output files…")}
            </p>
          )}
          {state.error && <p role="alert">{state.error}</p>}
          {!state.loading && (
            <button type="button" onClick={() => void loader.load()}>
              {tr("zl14.botWork.checkAgain", "Check again")}
            </button>
          )}
          {result && (
            <>
              {result.contract ? (
                <>
                  <h4>{tr("zl14.botWork.goal", "Goal")}</h4>
                  <p>{result.contract.objective}</p>
                  <p className="bot-work-note">
                    {tr(
                      "zl14.botWork.contractRevisionNote",
                      "Saved contract revision {version} · {status}",
                      {
                        version: result.contract.version,
                        status: result.contract.status,
                      },
                    )}
                  </p>
                  <h4>{tr("zl14.botWork.checks", "Checks")}</h4>
                  <ul>
                    {result.contract.requirements.map((r) => (
                      <li key={r.id}>
                        <span>{r.description}</span>
                        <p className="bot-work-note">
                          {r.required
                            ? tr("zl14.botWork.required", "Required")
                            : tr("zl14.botWork.optional", "Optional")}{" "}
                          · {tr("zl14.botWork.recorded", "recorded")} {r.status} ·{" "}
                          {tr("zl14.botWork.currentFileEvidence", "current file evidence")}{" "}
                          {r.currentEvidence}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>
                  {tr(
                    "zl14.botWork.noOutcomeContract",
                    "No outcome contract was saved for this work.",
                  )}
                </p>
              )}
              <h4>{tr("zl14.botWork.files", "Files")}</h4>
              {result.outputs.length ? (
                <ul>
                  {result.outputs.map((o) => (
                    <li key={o.id}>
                      <strong>{o.path}</strong>
                      <p>
                        {tr("zl14.botWork.revisionOutput", "Revision {revision} · {output}", {
                          revision: o.revision,
                          output: tr(`zl14.botWork.output.${o.check}`, outputLabels[o.check]),
                        })}
                      </p>
                      <p className="bot-work-note">
                        SHA-256: <code>{o.sha256}</code>
                        {o.reason ? ` · ${o.reason}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {tr(
                    "zl14.botWork.noArtifacts",
                    "No artifact revisions were saved for this work.",
                  )}
                </p>
              )}
              <p className="bot-work-note">
                {tr(
                  "zl14.botWork.presenceCheckNote",
                  "File presence and revision checks were made at {time}. Content quality and external delivery require their own proof.",
                  { time: new Date(result.checkedAt).toLocaleString() },
                )}
              </p>
              <h4>{tr("zl14.botWork.sources", "Sources")}</h4>
              {result.evidence.length ? (
                <ul>
                  {result.evidence.map((e) => (
                    <li key={e.id}>
                      {e.claim}
                      <p className="bot-work-note">
                        {[
                          e.sourceType,
                          e.status,
                          e.basis && e.basis !== "unknown" ? e.basis : "",
                          tr("zl14.botWork.captured", "captured {time}", {
                            time: formatAge(e.capturedAt),
                          }),
                          e.dataAsOf !== undefined
                            ? tr("zl14.botWork.sourceDataUpdated", "source data updated {time}", {
                                time: formatAge(e.dataAsOf),
                              })
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{tr("zl14.botWork.noEvidence", "No evidence entries were saved.")}</p>
              )}
              {result.truncated && (
                <p className="bot-work-note">
                  {tr(
                    "zl14.botWork.truncatedNote",
                    "This bounded view omits additional evidence. Open the work item for its complete history.",
                  )}
                </p>
              )}
              {result.issues.map((issue) => (
                <p key={issue} role="status">
                  {issue}
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
