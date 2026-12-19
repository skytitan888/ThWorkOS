/**
 * The Memory Hub "Settings" tab: the per-workspace memory settings it edits and the pure
 * rules behind its switches (tested directly).
 */
import type { MemoryFeaturesSettings } from "../../../shared/types";
import { tr } from "../../i18n";

export type MemoryPrivacyMode = "normal" | "strict" | "disabled";

/** One workspace's memory settings (MemoryService), as `getMemorySettings` returns them. */
export interface WorkspaceMemorySettings {
  workspaceId: string;
  enabled: boolean;
  autoCapture: boolean;
  compressionEnabled: boolean;
  retentionDays: number;
  maxStorageMb: number;
  privacyMode: MemoryPrivacyMode;
  excludedPatterns?: string[];
}

/** The sections of the Settings tab, in order (Advanced is the collapsed last one). */
export const MEMORY_SETTINGS_SECTIONS: ReadonlyArray<{ id: string; title: string }> = [
  {
    id: "workspace",
    get title() {
      return tr("zl13.knowledge.scopeThisWorkspace", "This workspace");
    },
  },
  {
    id: "memory-folder",
    get title() {
      return tr("zl13.settings.sectionMemoryFolder", "Memory folder");
    },
  },
  {
    id: "import",
    get title() {
      return tr("zl13.settings.sectionImport", "Import");
    },
  },
  {
    id: "connections",
    get title() {
      return tr("zl13.settings.sectionConnections", "Connections");
    },
  },
  {
    id: "proactive",
    get title() {
      return tr("zl13.settings.sectionProactive", "Proactive");
    },
  },
];

export type MemorySettingsScope = { kind: "workspace"; name: string } | { kind: "all" };

/** The quiet caption next to a section heading. */
export function scopeCaption(scope: MemorySettingsScope): string {
  return scope.kind === "all"
    ? tr("zl13.settings.scopeAll", "all workspaces")
    : tr("zl13.settings.scopeThis", "this workspace: {name}", { name: scope.name });
}

/**
 * "Use memory" is on only while memory is enabled and not in the retired privacy mode
 * "Disabled" (which also turned memory off).
 */
export function isMemoryInUse(settings: Pick<WorkspaceMemorySettings, "enabled" | "privacyMode">) {
  return settings.enabled && settings.privacyMode !== "disabled";
}

/** The update for the "Use memory" switch; turning it on also leaves privacy mode "Disabled". */
export function memoryInUsePatch(
  on: boolean,
  privacyMode: MemoryPrivacyMode,
): Partial<WorkspaceMemorySettings> {
  if (!on) return { enabled: false };
  return privacyMode === "disabled" ? { enabled: true, privacyMode: "normal" } : { enabled: true };
}

/** The update for the "Strict privacy" switch. */
export function strictPrivacyPatch(strict: boolean): Partial<WorkspaceMemorySettings> {
  return { privacyMode: strict ? "strict" : "normal" };
}

export const RETENTION_OPTIONS: ReadonlyArray<{ days: number; label: string }> = [
  {
    days: 7,
    get label() {
      return tr("zl13.settings.retentionDays", "{days} days", { days: 7 });
    },
  },
  {
    days: 30,
    get label() {
      return tr("zl13.settings.retentionDays", "{days} days", { days: 30 });
    },
  },
  {
    days: 90,
    get label() {
      return tr("zl13.settings.retentionDays", "{days} days", { days: 90 });
    },
  },
  {
    days: 180,
    get label() {
      return tr("zl13.settings.retentionDays", "{days} days", { days: 180 });
    },
  },
  {
    days: 365,
    get label() {
      return tr("zl13.settings.retentionYear", "1 year");
    },
  },
];

export const STORAGE_CAP_MIN_MB = 10;
export const STORAGE_CAP_MAX_MB = 5000;

/** The storage cap typed into the field, kept in range; null when it is not a number. */
export function parseStorageCapMb(raw: string): number | null {
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.max(STORAGE_CAP_MIN_MB, Math.min(STORAGE_CAP_MAX_MB, value));
}

export const DEFAULT_COMPRESSION_DAILY_TOKEN_BUDGET = 20000;

/** The cost notice shown next to the AI memory compression switch. */
export function compressionCostNotice(dailyTokenBudget: number | null): string {
  const budget =
    typeof dailyTokenBudget === "number" && dailyTokenBudget > 0
      ? dailyTokenBudget
      : DEFAULT_COMPRESSION_DAILY_TOKEN_BUDGET;
  return tr(
    "zl13.settings.compressionCost",
    "AI memory compression uses your model provider and costs tokens (up to {budget} tokens/day across all workspaces). Private memories are never sent. Turn it off to keep only local summaries.",
    { budget: budget.toLocaleString("en-US") },
  );
}

/** The compression budget typed into the field, kept in range; null when it is not a number. */
export function parseCompressionBudget(raw: string): number | null {
  const value = Math.floor(Number(raw.trim()));
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.max(1000, Math.min(1_000_000, value));
}

/** An awareness source's TTL typed into the grid, kept in range; null when it is not a number. */
export function parseAwarenessTtlMinutes(raw: string): number | null {
  const value = Math.floor(Number(raw.trim()));
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.max(5, Math.min(24 * 60, value));
}

/** Session recovery (durable runtime context) is on in either stored form. */
export function isSessionRecoveryOn(
  features: Pick<MemoryFeaturesSettings, "durableContextEnabled" | "durableContextMode">,
): boolean {
  return (
    features.durableContextEnabled === true ||
    features.durableContextMode === "experimental" ||
    features.durableContextMode === "on"
  );
}

/** The update for the "Session recovery" switch: both stored fields, nothing else. */
export function sessionRecoveryPatch(on: boolean): Partial<MemoryFeaturesSettings> {
  return on
    ? { durableContextEnabled: true, durableContextMode: "on" }
    : { durableContextEnabled: false, durableContextMode: "off" };
}

/** What "Clear this workspace's memory" removed, per store. */
export interface MemoryClearSummary {
  lines: string[];
  notes: string[];
  errors: string[];
}

/** Host workflows the browser preview may not have yet, named in the tab's notice. */
export const BROWSER_PENDING_FEATURES: ReadonlyArray<readonly [method: string, label: string]> = [
  ["getWorkspaceKitStatus", tr("zl13.settings.pendingWorkspaceKit", "workspace kit management")],
  ["getAwarenessConfig", tr("zl13.settings.pendingAwareness", "awareness")],
];
