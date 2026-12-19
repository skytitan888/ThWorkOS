/**
 * Memory Hub "Sources" and "Health": labels, explanations and formatting for the two
 * tabs. Kept free of React so it can be tested on its own.
 */
import type {
  MemoryHealthCheck,
  MemoryHealthReport,
  MemorySourcesReport,
} from "../../../shared/memory-health-types";
import type { MemoryHubSource } from "../../../shared/memory-hub-types";
import { tr } from "../../i18n";

export type MemoryHealthApi = {
  getMemorySources: (data: { workspaceId: string }) => Promise<MemorySourcesReport>;
  getMemoryHealth: (data: { workspaceId: string }) => Promise<MemoryHealthReport>;
};

export const MEMORY_SOURCES_METHODS = ["getMemorySources"] as const;
export const MEMORY_HEALTH_METHODS = ["getMemoryHealth"] as const;

/**
 * What each `memory_items.source` means, in plain language. The entries are getters so
 * the text is resolved when read (module-level literals would go stale after a
 * language switch, since consumers index these during render).
 */
export const SOURCE_EXPLANATIONS: Record<MemoryHubSource, string> = {
  get user_stated() {
    return tr(
      "zl13.health.srcUserStated",
      "Facts you told CoWork directly: in a task, in the Memory Hub or in a kit file.",
    );
  },
  get user_confirmed() {
    return tr("zl13.health.srcUserConfirmed", "Facts CoWork proposed and you accepted.");
  },
  get curated() {
    return tr("zl13.health.srcCurated", "Facts the agent curated into the workspace memory files.");
  },
  get inferred() {
    return tr(
      "zl13.health.srcInferred",
      "Facts CoWork inferred from your work. Dreaming may merge or archive them.",
    );
  },
  get import() {
    return tr(
      "zl13.health.srcImport",
      "Facts about you from a ChatGPT export or a pasted memory export.",
    );
  },
  get third_party() {
    return tr(
      "zl13.health.srcThirdParty",
      "Text from messages other people sent you, kept per contact.",
    );
  },
  get system() {
    return tr("zl13.health.srcSystem", "Recorded by CoWork itself rather than learned from you.");
  },
};

/** The producers behind `source_ref.store`. Unknown stores are shown by name. */
export const STORE_LABELS: Record<string, { label: string; explanation: string }> = {
  memory_hub: {
    get label() {
      return tr("zl13.health.storeMemoryHub", "Memory Hub");
    },
    get explanation() {
      return tr("zl13.health.storeMemoryHubExplain", "Added or edited by you in this Hub.");
    },
  },
  kit_file: {
    get label() {
      return tr("zl13.health.storeKitFiles", "Kit files");
    },
    get explanation() {
      return tr(
        "zl13.health.storeKitFilesExplain",
        "Written back from your edits to .cowork/USER.md or MEMORY.md.",
      );
    },
  },
  agent_tool: {
    get label() {
      return tr("zl13.health.storeAgentTool", "Agent memory tool");
    },
    get explanation() {
      return tr(
        "zl13.health.storeAgentToolExplain",
        "Saved by the agent during a task (memory_remember).",
      );
    },
  },
  core_candidate: {
    get label() {
      return tr("zl13.health.storeTaskTraces", "Task traces");
    },
    get explanation() {
      return tr(
        "zl13.health.storeTaskTracesExplain",
        "Distilled from what happened in tasks (core memory candidates).",
      );
    },
  },
  dreaming: {
    get label() {
      return tr("zl13.health.storeDreaming", "Dreaming");
    },
    get explanation() {
      return tr(
        "zl13.health.storeDreamingExplain",
        "Learned by Dreaming from outcomes that recur across tasks.",
      );
    },
  },
  import: {
    get label() {
      return tr("zl13.health.storeImports", "Imports");
    },
    get explanation() {
      return tr(
        "zl13.health.storeImportsExplain",
        "From a ChatGPT export or a pasted memory export.",
      );
    },
  },
  mailbox: {
    get label() {
      return tr("zl13.health.storeMailbox", "Mailbox");
    },
    get explanation() {
      return tr("zl13.health.storeMailboxExplain", "Taken from messages other people sent you.");
    },
  },
  awareness: {
    get label() {
      return tr("zl13.health.storeAwareness", "Awareness");
    },
    get explanation() {
      return tr("zl13.health.storeAwarenessExplain", "Inferred by ambient awareness.");
    },
  },
  adaptive_style: {
    get label() {
      return tr("zl13.health.storeAdaptiveStyle", "Adaptive style");
    },
    get explanation() {
      return tr(
        "zl13.health.storeAdaptiveStyleExplain",
        "Adapted from how you respond to answers.",
      );
    },
  },
  personality: {
    get label() {
      return tr("zl13.health.storePersonality", "Personality");
    },
    get explanation() {
      return tr("zl13.health.storePersonalityExplain", "Your name from the personality settings.");
    },
  },
  user_profile: {
    get label() {
      return tr("zl13.health.storeProfileMigrated", "Profile (migrated)");
    },
    get explanation() {
      return tr(
        "zl13.health.storeProfileMigratedExplain",
        "Profile facts moved over from the former profile store.",
      );
    },
  },
  relationship: {
    get label() {
      return tr("zl13.health.storeRelationshipMigrated", "Relationship (migrated)");
    },
    get explanation() {
      return tr(
        "zl13.health.storeRelationshipMigratedExplain",
        "Moved over from the former relationship memory.",
      );
    },
  },
  curated: {
    get label() {
      return tr("zl13.health.storeCuratedMigrated", "Curated (migrated)");
    },
    get explanation() {
      return tr(
        "zl13.health.storeCuratedMigratedExplain",
        "Moved over from the former curated memory entries.",
      );
    },
  },
  "(none)": {
    get label() {
      return tr("zl13.health.storeUnknown", "Unknown");
    },
    get explanation() {
      return tr("zl13.health.storeUnknownExplain", "No producer was recorded.");
    },
  },
};

export function storeLabel(store: string): { label: string; explanation: string } {
  return STORE_LABELS[store] ?? { label: store, explanation: "" };
}

/** What a capture origin of the archive means. */
export const ORIGIN_LABELS: Record<string, string> = {
  get task() {
    return tr("zl13.health.originTask", "Task outcomes");
  },
  get heartbeat() {
    return tr("zl13.health.originHeartbeat", "Heartbeat");
  },
  get tool() {
    return tr("zl13.health.originTool", "Agent notes");
  },
  get chronicle() {
    return tr("zl13.health.originChronicle", "Screen context (Chronicle)");
  },
  get playbook() {
    return tr("zl13.health.originPlaybook", "Playbook");
  },
  get proactive() {
    return tr("zl13.health.originProactive", "Suggestions");
  },
  get import() {
    return tr("zl13.health.originImport", "Imports");
  },
  get system() {
    return tr("zl13.health.originSystem", "System");
  },
  get unknown() {
    return tr("zl13.health.originUnknown", "Not classified");
  },
};

export const HEALTH_STATUS_LABELS: Record<MemoryHealthCheck["status"], string> = {
  pass: "PASS",
  warn: "WARN",
  skip: "SKIP",
  info: "INFO",
};

export function healthStatusTone(
  status: MemoryHealthCheck["status"],
): "success" | "warning" | "neutral" {
  if (status === "pass") return "success";
  if (status === "warn") return "warning";
  return "neutral";
}

function formatNumber(value: number, unit: MemoryHealthCheck["unit"]): string {
  switch (unit) {
    case "ratio":
      return `${(value * 100).toFixed(1)}%`;
    case "mib":
      return `${value.toLocaleString()} MiB`;
    case "tokens":
      return `${value.toLocaleString()} ${tr("zl13.health.unitTokens", "tokens")}`;
    case "bytes":
      return value >= 1024 ? `${(value / 1024).toFixed(1)} KB` : `${value.toLocaleString()} B`;
    default:
      return value.toLocaleString();
  }
}

/** The value column of a check ("-" when unavailable). */
export function formatHealthValue(check: MemoryHealthCheck): string {
  if (check.value === null) return "-";
  return formatNumber(check.value, check.unit);
}

/** The threshold column, e.g. "at most 5.0%"; empty for informational rows. */
export function formatHealthThreshold(check: MemoryHealthCheck): string {
  if (check.threshold === undefined || !check.op) return "";
  const unit = check.unit === "tokens" ? "count" : check.unit;
  const bound =
    check.op === "<=" ? tr("zl13.health.atMost", "at most") : tr("zl13.health.atLeast", "at least");
  return `${bound} ${formatNumber(check.threshold, unit)}`;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
