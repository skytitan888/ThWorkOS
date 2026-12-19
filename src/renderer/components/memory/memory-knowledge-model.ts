/**
 * Memory Hub "What CoWork knows": grouping, labels and the IPC flows behind the tab.
 * Kept free of React so the flows can be tested with a mocked API.
 */
import type {
  MemoryHubAddableKind,
  MemoryHubItem,
  MemoryHubKind,
  MemoryHubListRequest,
  MemoryHubListResult,
  MemoryHubMutationResult,
  MemoryHubSource,
  MemoryHubWhy,
} from "../../../shared/memory-hub-types";

import { tr } from "../../i18n";
export type MemoryKnowledgeApi = {
  listMemoryItems: (data: MemoryHubListRequest) => Promise<MemoryHubListResult>;
  addMemoryItem: (data: {
    workspaceId: string;
    content: string;
    kind: MemoryHubAddableKind;
    scope: "global" | "workspace";
    pinned?: boolean;
  }) => Promise<MemoryHubMutationResult>;
  updateMemoryItem: (data: {
    workspaceId: string;
    id: string;
    content: string;
  }) => Promise<MemoryHubMutationResult>;
  setMemoryItemPinned: (data: {
    workspaceId: string;
    id: string;
    pinned: boolean;
  }) => Promise<MemoryHubMutationResult>;
  deleteMemoryItem: (data: { workspaceId: string; id: string }) => Promise<MemoryHubMutationResult>;
  getMemoryItemWhy: (data: { workspaceId: string; id: string }) => Promise<MemoryHubWhy>;
  clearGlobalMemoryItems: (data: {
    workspaceId: string;
    confirm: true;
  }) => Promise<{ success: boolean; deleted: number }>;
};

export const MEMORY_KNOWLEDGE_PAGE_SIZE = 100;

export interface KnowledgeGroup {
  id: string;
  title: string;
  kinds: MemoryHubKind[];
  items: MemoryHubItem[];
}

const GROUPS: Array<Omit<KnowledgeGroup, "items">> = [
  {
    id: "identity",
    get title() {
      return tr("zl13.knowledge.groupIdentity", "Identity");
    },
    kinds: ["identity"],
  },
  {
    id: "preferences",
    get title() {
      return tr("zl13.knowledge.groupPreferences", "Preferences");
    },
    kinds: ["preference"],
  },
  {
    id: "rules",
    get title() {
      return tr("zl13.knowledge.groupRules", "Rules");
    },
    kinds: ["rule"],
  },
  {
    id: "project_facts",
    get title() {
      return tr("zl13.knowledge.groupProjectFacts", "Project facts");
    },
    kinds: ["project_fact"],
  },
  {
    id: "commitments",
    get title() {
      return tr("zl13.knowledge.groupCommitments", "Commitments");
    },
    kinds: ["commitment"],
  },
  {
    id: "corrections",
    get title() {
      return tr("zl13.knowledge.groupCorrections", "Corrections");
    },
    kinds: ["correction"],
  },
  {
    id: "decisions",
    get title() {
      return tr("zl13.knowledge.groupDecisions", "Decisions and insights");
    },
    kinds: ["decision", "insight", "outcome"],
  },
];

export const KIND_LABELS: Record<MemoryHubKind, string> = {
  get identity() {
    return tr("zl13.knowledge.kindIdentity", "Identity");
  },
  get preference() {
    return tr("zl13.knowledge.kindPreference", "Preference");
  },
  get rule() {
    return tr("zl13.knowledge.kindRule", "Rule");
  },
  get project_fact() {
    return tr("zl13.knowledge.kindProjectFact", "Project fact");
  },
  get commitment() {
    return tr("zl13.knowledge.kindCommitment", "Commitment");
  },
  get correction() {
    return tr("zl13.knowledge.kindCorrection", "Correction");
  },
  get decision() {
    return tr("zl13.knowledge.kindDecision", "Decision");
  },
  get insight() {
    return tr("zl13.knowledge.kindInsight", "Insight");
  },
  get outcome() {
    return tr("zl13.knowledge.kindOutcome", "Outcome");
  },
};

export const SOURCE_LABELS: Record<MemoryHubSource, string> = {
  get user_stated() {
    return tr("zl13.knowledge.srcYouSaid", "You said");
  },
  get user_confirmed() {
    return tr("zl13.knowledge.srcYouConfirmed", "You confirmed");
  },
  get curated() {
    return tr("zl13.knowledge.srcCurated", "Curated");
  },
  get inferred() {
    return tr("zl13.knowledge.srcInferred", "Inferred");
  },
  get third_party() {
    return tr("zl13.knowledge.srcThirdParty", "Third-party");
  },
  get import() {
    return tr("zl13.knowledge.srcImported", "Imported");
  },
  get system() {
    return tr("zl13.knowledge.srcInferred", "Inferred");
  },
};

export type SourceTone = "success" | "neutral" | "warning";

export function sourceTone(source: MemoryHubSource): SourceTone {
  if (source === "user_stated" || source === "user_confirmed") return "success";
  if (source === "third_party") return "warning";
  return "neutral";
}

export function scopeLabel(item: Pick<MemoryHubItem, "scope">): string {
  switch (item.scope) {
    case "global":
      return tr("zl13.knowledge.scopeGlobal", "Global");
    case "workspace":
      return tr("zl13.knowledge.scopeThisWorkspace", "This workspace");
    case "contact":
      return tr("zl13.knowledge.scopeContact", "Contact");
    case "task":
      return tr("zl13.knowledge.scopeTask", "Task");
    default:
      return item.scope;
  }
}

/** Text written by or about other people (mail, contacts): kept apart from facts about you. */
export function isFromOtherPeople(item: Pick<MemoryHubItem, "scope" | "source">): boolean {
  return item.scope === "contact" || item.source === "third_party";
}

export function groupKnowledge(items: MemoryHubItem[]): {
  groups: KnowledgeGroup[];
  fromOthers: MemoryHubItem[];
} {
  const fromOthers: MemoryHubItem[] = [];
  const groups = GROUPS.map((group) => ({ ...group, items: [] as MemoryHubItem[] }));
  for (const item of items) {
    if (isFromOtherPeople(item)) {
      fromOthers.push(item);
      continue;
    }
    const group =
      groups.find((entry) => entry.kinds.includes(item.kind)) ?? groups[groups.length - 1];
    group.items.push(item);
  }
  return { groups: groups.filter((group) => group.items.length > 0), fromOthers };
}

export function formatRelative(timestamp: number | null | undefined, now = Date.now()): string {
  if (!timestamp) return "never";
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  if (minutes < 1) return tr("zl13.knowledge.justNow", "just now");
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 60) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function formatPercent(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export interface KnowledgeFlowResult {
  items: MemoryHubItem[];
  error?: string;
  notice?: string;
  cancelled?: boolean;
}

/** Edit: the new revision replaces the edited item in place. */
export async function editKnowledgeItem(
  api: MemoryKnowledgeApi,
  workspaceId: string,
  items: MemoryHubItem[],
  id: string,
  content: string,
): Promise<KnowledgeFlowResult> {
  const text = content.trim();
  if (!text) return { items, error: tr("zl13.mem.emptyError", "A memory cannot be empty.") };
  try {
    const result = await api.updateMemoryItem({ workspaceId, id, content: text });
    if (!result.success) return { items, error: result.error };
    const next = result.item;
    if (!next)
      return {
        items: items.filter((item) => item.id !== id),
        notice: tr("zl13.mem.updated", "Memory updated."),
      };
    const withoutDuplicate = items.filter((item) => item.id === id || item.id !== next.id);
    return {
      items: withoutDuplicate.map((item) => (item.id === id ? next : item)),
      notice: tr("zl13.mem.updated", "Memory updated."),
    };
  } catch (error) {
    return {
      items,
      error: errorMessage(error, tr("zl13.mem.updateFailed", "Failed to update the memory.")),
    };
  }
}

export async function toggleKnowledgePin(
  api: MemoryKnowledgeApi,
  workspaceId: string,
  items: MemoryHubItem[],
  item: MemoryHubItem,
): Promise<KnowledgeFlowResult> {
  try {
    const result = await api.setMemoryItemPinned({
      workspaceId,
      id: item.id,
      pinned: !item.pinned,
    });
    if (!result.success) return { items, error: result.error };
    const updated = result.item ?? { ...item, pinned: !item.pinned };
    return {
      items: items.map((entry) => (entry.id === item.id ? updated : entry)),
      notice: updated.pinned
        ? tr("zl13.knowledge.pinned", "Memory pinned.")
        : tr("zl13.knowledge.unpinned", "Memory unpinned."),
    };
  } catch (error) {
    return {
      items,
      error: errorMessage(error, tr("zl13.knowledge.pinFailed", "Failed to update the pin.")),
    };
  }
}

export async function deleteKnowledgeItem(
  api: MemoryKnowledgeApi,
  workspaceId: string,
  items: MemoryHubItem[],
  item: MemoryHubItem,
  confirm: (message: string) => boolean,
): Promise<KnowledgeFlowResult> {
  if (
    !confirm(
      tr(
        "zl13.knowledge.forgetConfirm",
        "Forget this memory? CoWork stops using it right away, and its earlier versions are erased too.",
      ),
    )
  ) {
    return { items, cancelled: true };
  }
  try {
    const result = await api.deleteMemoryItem({ workspaceId, id: item.id });
    if (!result.success) return { items, error: result.error };
    return {
      items: items.filter((entry) => entry.id !== item.id),
      notice: tr("zl13.mem.forgotten", "Memory forgotten."),
    };
  } catch (error) {
    return {
      items,
      error: errorMessage(error, tr("zl13.mem.forgetFailed", "Failed to forget the memory.")),
    };
  }
}

export async function addKnowledgeItem(
  api: MemoryKnowledgeApi,
  workspaceId: string,
  items: MemoryHubItem[],
  draft: { content: string; kind: MemoryHubAddableKind; scope: "global" | "workspace" },
): Promise<KnowledgeFlowResult> {
  const content = draft.content.trim();
  if (!content)
    return {
      items,
      error: tr("zl13.knowledge.typeToRemember", "Type what CoWork should remember."),
    };
  try {
    const result = await api.addMemoryItem({ workspaceId, ...draft, content });
    if (!result.success) return { items, error: result.error };
    const added = result.item;
    if (!added) {
      // Saved as a line in the memory folder (the tab reloads the folder).
      if (!result.ref) return { items };
      return {
        items,
        notice:
          result.action === "reinforced"
            ? tr("zl13.knowledge.alreadyKnew", "CoWork already knew that.")
            : tr("zl13.knowledge.added", "Memory added."),
      };
    }
    return {
      items: [added, ...items.filter((item) => item.id !== added.id)],
      notice:
        result.action === "reinforced"
          ? tr("zl13.knowledge.alreadyKnew", "CoWork already knew that.")
          : tr("zl13.knowledge.added", "Memory added."),
    };
  } catch (error) {
    return {
      items,
      error: errorMessage(error, tr("zl13.knowledge.addFailed", "Failed to add the memory.")),
    };
  }
}

export async function clearGlobalKnowledge(
  api: MemoryKnowledgeApi,
  workspaceId: string,
  items: MemoryHubItem[],
  confirm: (message: string) => boolean,
): Promise<KnowledgeFlowResult> {
  const count = items.filter((item) => item.scope === "global").length;
  if (
    !confirm(
      count
        ? tr(
            "zl13.knowledge.clearGlobalConfirm",
            "Clear all global memories ({count} shown)? Facts CoWork knows about you in every workspace are erased. This cannot be undone.",
            { count },
          )
        : tr(
            "zl13.knowledge.clearGlobalConfirmNoCount",
            "Clear all global memories? Facts CoWork knows about you in every workspace are erased. This cannot be undone.",
          ),
    )
  ) {
    return { items, cancelled: true };
  }
  try {
    const result = await api.clearGlobalMemoryItems({ workspaceId, confirm: true });
    return {
      items: items.filter((item) => item.scope !== "global"),
      notice:
        result.deleted === 1
          ? tr("zl13.knowledge.clearedOne", "Cleared {count} global memory.", {
              count: result.deleted,
            })
          : tr("zl13.knowledge.clearedMany", "Cleared {count} global memories.", {
              count: result.deleted,
            }),
    };
  } catch (error) {
    return {
      items,
      error: errorMessage(
        error,
        tr("zl13.knowledge.clearFailed", "Failed to clear global memories."),
      ),
    };
  }
}

/** Per-store counts from Clear All Memories, largest first, zero counts left out. */
export function describePurgeCounts(counts: Record<string, number> | undefined): string[] {
  if (!counts) return [];
  const labels: Record<string, string> = {
    memories: tr("zl13.knowledge.purgeArchivedMemories", "archived memories"),
    curatedEntries: tr("zl13.knowledge.purgeCuratedEntries", "curated entries"),
    durableContext: tr("zl13.knowledge.purgeDurableContext", "durable context rows"),
    knowledgeGraph: tr("zl13.knowledge.purgeKnowledgeGraph", "knowledge graph rows"),
    transcripts: tr("zl13.knowledge.purgeTranscripts", "transcript records"),
    topicFiles: tr("zl13.knowledge.purgeTopicFiles", "topic files"),
    dailySummaries: tr("zl13.knowledge.purgeDailySummaries", "daily summaries"),
    chronicleObservations: tr(
      "zl13.knowledge.purgeChronicleObservations",
      "Chronicle observations",
    ),
    dreaming: tr("zl13.knowledge.purgeDreaming", "dreaming records"),
    coreMemoryCandidates: tr("zl13.knowledge.purgeCoreMemoryCandidates", "core memory candidates"),
    playbookEvidence: tr("zl13.knowledge.purgePlaybookEvidence", "playbook evidence rows"),
    playbookEntries: tr("zl13.knowledge.purgePlaybookEntries", "playbook entries"),
    suggestions: tr("zl13.knowledge.purgeSuggestions", "suggestions"),
    memoryItems: tr("zl13.knowledge.purgeMemoryItems", "facts (What CoWork knows)"),
    pendingMemoryWrites: tr("zl13.knowledge.purgePendingMemoryWrites", "pending memory writes"),
  };
  return Object.entries(counts)
    .filter(([, value]) => typeof value === "number" && value > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => `${value} ${labels[key] ?? key}`);
}
