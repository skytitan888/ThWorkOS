/**
 * Dreams over the memory folder as the Memory Hub shows them (docs/memory-repo-phase2-design.md
 * §7): the preload methods, and the text of the Dreaming row's hints and last-dream line and
 * the "Dream now" result. Pure functions, tested directly.
 */
import type {
  MemoryRepoDreamActionResult,
  MemoryRepoDreamNowResult,
  MemoryRepoDreamPart,
  MemoryRepoDreamSummary,
  MemoryRepoDreamsReport,
} from "../../../shared/memory-repo-types";
import { tr } from "../../i18n";
import { formatRelative } from "./memory-knowledge-model";

/** The preload methods of the dream review surface (injected in tests). */
export type MemoryRepoDreamsApi = {
  getMemoryRepoDreams: () => Promise<MemoryRepoDreamsReport>;
  getMemoryRepoDreamDiff: (id: string, part: MemoryRepoDreamPart) => Promise<string>;
  acceptMemoryRepoDream: (id: string) => Promise<MemoryRepoDreamActionResult>;
  rejectMemoryRepoDream: (id: string) => Promise<MemoryRepoDreamActionResult>;
  undoMemoryRepoDream: (id: string) => Promise<MemoryRepoDreamActionResult>;
};

export const MEMORY_REPO_DREAM_METHODS = [
  "getMemoryRepoDreams",
  "getMemoryRepoDreamDiff",
  "acceptMemoryRepoDream",
  "rejectMemoryRepoDream",
  "undoMemoryRepoDream",
] as const;

const SKIP_REASONS: Record<string, string> = {
  get budget() {
    return tr("zl13.dream.skipBudget", "skipped, today's token budget is used up");
  },
  get unavailable() {
    return tr("zl13.dream.skipUnavailable", "the memory folder is not available");
  },
  get no_git() {
    return tr("zl13.dream.skipNoGit", "git was not found");
  },
  get disabled() {
    return tr("zl13.dream.skipDisabled", "dreaming is off");
  },
  get not_due() {
    return tr("zl13.dream.skipNotDue", "not due yet");
  },
  get nothing_new() {
    return tr("zl13.dream.skipNothingNew", "nothing new since the last dream");
  },
  get busy() {
    return tr("zl13.dream.skipBusy", "another dream is running");
  },
  failed: "failed",
};

export function dreamSkipReason(reason: string | undefined): string {
  return (reason && SKIP_REASONS[reason]) || reason || "skipped";
}

/** The hint of the Dreaming row: how often it runs, what it may cost and today's use. */
export function dreamScheduleHint(
  dailyBudget: number,
  report: MemoryRepoDreamsReport | null,
): string {
  const used = report
    ? tr("zl13.dream.scheduleUsed", ", {count} used in the last 24 hours", {
        count: report.tokensUsedToday.toLocaleString("en-US"),
      })
    : "";
  return tr(
    "zl13.dream.scheduleHint",
    "About once a day with your model provider: up to {budget} tokens/day{used}.",
    {
      budget: dailyBudget.toLocaleString("en-US"),
      used,
    },
  );
}

/** The second line of the Dreaming row: it depends on Background upkeep (Advanced). */
export function dreamUpkeepHint(backgroundUpkeepOn: boolean): string {
  return backgroundUpkeepOn
    ? tr(
        "zl13.dream.upkeepPausedWhileOff",
        "Scheduled dreams and commitment closing pause while Background upkeep (Advanced) is off.",
      )
    : tr(
        "zl13.dream.upkeepPaused",
        "Paused: Background upkeep (Advanced) is off, so scheduled dreams and commitment closing don't run.",
      );
}

/** What one dream did, after its time: applied and waiting counts, or why it did nothing. */
export function dreamOutcomeText(dream: MemoryRepoDreamSummary): string {
  if (dream.status === "failed")
    return tr("zl13.dream.failedWith", "failed: {error}", {
      error: dream.error || tr("zl13.dream.unknownError", "unknown error"),
    });
  if (dream.status === "skipped") return dreamSkipReason(dream.skipReason);
  const parts = [tr("zl13.dream.appliedCount", "{count} applied", { count: dream.autoCount })];
  if (dream.reviewStatus === "pending")
    parts.push(
      tr("zl13.dream.waitingReview", "{count} waiting for review", { count: dream.reviewCount }),
    );
  else if (dream.reviewCount > 0 && dream.reviewStatus) {
    parts.push(
      dream.reviewStatus === "stale"
        ? tr("zl13.dream.outOfDate", "{count} out of date", { count: dream.reviewCount })
        : dream.reviewStatus,
    );
  }
  if (dream.undone) parts.push(tr("zl13.dream.undone", "undone"));
  return parts.join(", ");
}

/** "Last dream 2h ago: 3 applied, 2 waiting for review", or that none ran yet. */
export function dreamLastLine(report: MemoryRepoDreamsReport | null): string {
  const last = report?.dreams[0];
  if (!last) return tr("zl13.dream.noDreamYet", "No dream yet.");
  return tr("zl13.dream.lastLine", "Last dream {when}: {outcome}.", {
    when: formatRelative(last.startedAt),
    outcome: dreamOutcomeText(last),
  });
}

/** The message after "Dream now". */
export function dreamNowMessage(result: MemoryRepoDreamNowResult): {
  tone: "success" | "error";
  text: string;
} {
  if (result.ran && result.dream) {
    const dream = result.dream;
    const text =
      dream.autoCount === 0 && dream.reviewCount === 0
        ? tr("zl13.dream.nowNothing", "Dream finished: nothing to change.")
        : dream.autoCount === 1
          ? tr(
              "zl13.dream.nowOne",
              "Dream finished: 1 change applied, {review} waiting for review in the Review tab.",
              { review: dream.reviewCount },
            )
          : tr(
              "zl13.dream.nowMany",
              "Dream finished: {count} changes applied, {review} waiting for review in the Review tab.",
              { count: dream.autoCount, review: dream.reviewCount },
            );
    return { tone: "success", text };
  }
  if (result.reason === "failed") {
    return {
      tone: "error",
      text: tr("zl13.dream.nowFailed", "Dream failed: {error}", {
        error:
          result.error || result.dream?.error || tr("zl13.dream.unknownError", "unknown error"),
      }),
    };
  }
  return {
    tone: "error",
    text: tr("zl13.dream.nowNotRan", "No dream ran: {reason}.", {
      reason: dreamSkipReason(result.reason),
    }),
  };
}

/** The CSS modifier of one diff line. */
export function dreamDiffLineKind(line: string): "add" | "del" | "meta" | "context" {
  if (line.startsWith("+++") || line.startsWith("---")) return "meta";
  if (line.startsWith("diff ") || line.startsWith("index ") || line.startsWith("@@")) return "meta";
  if (line.startsWith("+")) return "add";
  if (line.startsWith("-")) return "del";
  return "context";
}

/** Pending review proposals and automatic changes, as the Review tab lists them. */
export function splitDreams(report: MemoryRepoDreamsReport | null): {
  pending: MemoryRepoDreamSummary[];
  automatic: MemoryRepoDreamSummary[];
} {
  const dreams = report?.dreams ?? [];
  return {
    pending: dreams.filter((dream) => dream.reviewStatus === "pending"),
    automatic: dreams.filter((dream) => dream.autoCount > 0).slice(0, 10),
  };
}

/** The message of an error from main, without Electron's "Error invoking remote method" prefix. */
export function dreamErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const cleaned = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, "").trim();
  return cleaned || fallback;
}
