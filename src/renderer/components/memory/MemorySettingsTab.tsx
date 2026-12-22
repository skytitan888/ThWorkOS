import { useCallback, useEffect, useState } from "react";
import type {
  AwarenessConfig,
  AwarenessSource,
  MemoryFeaturesSettings,
  Workspace,
} from "../../../shared/types";
import { hasHostMethod, hasHostMethods, isBrowserHost } from "../../host/browser-capabilities";
import { AwarenessDetailsPanel } from "./AwarenessDetailsPanel";
import { LinkedMemoryCard } from "./LinkedMemoryCard";
import { MemoryForAgentsCard } from "./MemoryForAgentsCard";
import "../memory-hub-settings.css";
import {
  BROWSER_PENDING_FEATURES,
  compressionCostNotice,
  isMemoryInUse,
  isSessionRecoveryOn,
  memoryInUsePatch,
  parseCompressionBudget,
  parseStorageCapMb,
  RETENTION_OPTIONS,
  scopeCaption,
  sessionRecoveryPatch,
  strictPrivacyPatch,
  type MemoryClearSummary,
  type WorkspaceMemorySettings,
} from "./memory-settings-model";
import { MemoryImportSection } from "./MemoryImportSection";
import { MemoryInspectorPanel } from "./MemoryInspectorPanel";
import {
  MEMORY_REPO_METHODS,
  MemoryRepoCard,
  MemoryRepoLocation,
  useMemoryRepoController,
} from "./MemoryRepoCard";
import { SettingsGroup, SettingsRow, SettingsSection, SettingsSwitch } from "./SettingsRow";
import {
  useWorkspaceMemorySettings,
  type WorkspaceMemoryStats,
} from "./useWorkspaceMemorySettings";
import { WakeUpLayersPreview } from "./WakeUpLayersPreview";
import { WorkspaceKitPanel } from "./WorkspaceKitPanel";
import { tr, useI18n } from "../../i18n";

/** The app Settings tabs the Memory Settings tab links to. */
export type MemorySettingsLinkTab = "tools";

type SourcePolicy = AwarenessConfig["sources"][AwarenessSource];

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export interface WorkspaceMemorySectionProps {
  sessions?: Array<{ id: string; title: string; parentTaskId: string | null }>;
  onClearSession?: (taskId: string) => void;
  settings: WorkspaceMemorySettings | null;
  loadError: string | null;
  saving: boolean;
  clearing: boolean;
  clearSummary: MemoryClearSummary | null;
  canDelete: boolean;
  onSave: (updates: Partial<WorkspaceMemorySettings>) => void;
  onClear: () => void;
  onRetry: () => void;
}

function SessionMemoryClear(props: WorkspaceMemorySectionProps) {
  const { t } = useI18n();
  const [selectedSession, setSelectedSession] = useState("");
  return (
    <SettingsRow
      label={t("zl4.memory.clearOneSessionLabel", "Clear one session's memory")}
      hint={t(
        "zl4.memory.clearOneSessionHint",
        "Includes its agents. Keeps task history and files, and turns memory capture off for this session.",
      )}
    >
      <select
        aria-label={t("zl4.memory.sessionScopeAria", "Session memory scope")}
        className="settings-select"
        value={selectedSession}
        onChange={(event) => setSelectedSession(event.target.value)}
        disabled={props.clearing}
      >
        <option value="">{t("zl4.memory.chooseSession", "Choose a session")}</option>
        {(props.sessions || [])
          .filter((session) => !session.parentTaskId)
          .map((session) => (
            <option key={session.id} value={session.id}>
              {session.title} ({session.id.slice(0, 8)})
            </option>
          ))}
      </select>
      <button
        type="button"
        className="settings-button settings-button-danger"
        disabled={!selectedSession || !props.canDelete || props.clearing || props.saving}
        onClick={() => props.onClearSession?.(selectedSession)}
      >
        {t("settingsx.memorytab.clearSession", "Clear session memory")}
      </button>
    </SettingsRow>
  );
}

/** "This workspace": use memory, learn from chats, strict privacy, history, clear. */
export function WorkspaceMemorySection(props: WorkspaceMemorySectionProps) {
  const t = (key: string, fallback: string, params?: Record<string, string | number>) =>
    tr(key, fallback, params);
  const { settings } = props;
  if (props.loadError) {
    return (
      <div role="alert" className="memory-settings-load-error">
        {props.loadError}{" "}
        <button type="button" className="settings-button" onClick={props.onRetry}>
          {t("settingsx.memorytab.retry", "Retry")}
        </button>
      </div>
    );
  }
  if (!settings)
    return <div className="settings-empty">{t("settingsx.memorytab.loading", "Loading...")}</div>;
  const inUse = isMemoryInUse(settings);
  const retentionKnown = RETENTION_OPTIONS.some((option) => option.days === settings.retentionDays);
  return (
    <>
      <SettingsRow
        label={t("zl4.memory.useMemoryLabel", "Use memory")}
        hint={t("zl4.memory.useMemoryHint", "Let ThWork remember and recall context here.")}
      >
        <SettingsSwitch
          label={t("zl4.memory.useMemoryLabel", "Use memory")}
          checked={inUse}
          onChange={(on) => props.onSave(memoryInUsePatch(on, settings.privacyMode))}
          disabled={props.saving}
        />
      </SettingsRow>
      <SettingsRow
        label={t("zl4.memory.learnFromChatsLabel", "Learn from chats")}
        hint={t(
          "zl4.memory.learnFromChatsHint",
          "Save useful context from chats and tasks automatically.",
        )}
      >
        <SettingsSwitch
          label={t("zl4.memory.learnFromChatsLabel", "Learn from chats")}
          checked={settings.autoCapture}
          onChange={(on) => props.onSave({ autoCapture: on })}
          disabled={props.saving || !inUse}
        />
      </SettingsRow>
      <SettingsRow
        label={t("zl4.memory.strictPrivacyLabel", "Strict privacy")}
        hint={t(
          "zl4.memory.strictPrivacyHint",
          "Keep every new memory private. Off: sensitive data is detected automatically.",
        )}
      >
        <SettingsSwitch
          label={t("zl4.memory.strictPrivacyLabel", "Strict privacy")}
          checked={settings.privacyMode === "strict"}
          onChange={(on) => props.onSave(strictPrivacyPatch(on))}
          disabled={props.saving || !inUse}
        />
      </SettingsRow>
      <SettingsRow
        label={t("zl4.memory.keepHistoryFor", "Keep history for")}
        htmlFor="memory-retention"
        hint={t("zl4.memory.keepHistoryHint", "Older memories are deleted automatically.")}
      >
        <select
          id="memory-retention"
          className="settings-select"
          value={settings.retentionDays}
          onChange={(event) =>
            props.onSave({ retentionDays: Number.parseInt(event.target.value, 10) })
          }
          disabled={props.saving}
        >
          {!retentionKnown && (
            <option value={settings.retentionDays}>
              {t("zl4.memory.daysUnit", "{count} days", { count: settings.retentionDays })}
            </option>
          )}
          {RETENTION_OPTIONS.map((option) => (
            <option key={option.days} value={option.days}>
              {option.label}
            </option>
          ))}
        </select>
      </SettingsRow>
      {props.sessions && props.onClearSession && <SessionMemoryClear {...props} />}
      <SettingsRow
        label={t("zl4.memory.clearWorkspaceLabel", "Clear this workspace's memory")}
        hint={t(
          "zl4.memory.clearWorkspaceHint",
          "Deletes this workspace's memories for good. Facts about you are cleared in What ThWork knows.",
        )}
        below={
          props.clearSummary && (
            <div role="status" className="memory-settings-clear-summary">
              <p className="settings-form-hint">{t("zl4.memory.cleared", "Cleared:")}</p>
              <ul className="memory-clear-summary">
                {props.clearSummary.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {props.clearSummary.errors.length > 0 && (
                <p className="settings-form-hint" role="alert">
                  {t(
                    "zl4.memory.someStoresNotCleared",
                    "Some stores could not be cleared: {errors}",
                    { errors: props.clearSummary.errors.join("; ") },
                  )}
                </p>
              )}
              {props.clearSummary.notes.map((note) => (
                <p key={note} className="settings-form-hint">
                  {note}
                </p>
              ))}
            </div>
          )
        }
      >
        <button
          type="button"
          className="settings-button settings-button-danger"
          onClick={props.onClear}
          disabled={props.saving || props.clearing || !props.canDelete}
          title={
            !props.canDelete
              ? t("zl4.memory.clearNotPermitted", "This workspace does not permit memory deletion.")
              : undefined
          }
        >
          {props.clearing
            ? t("settingsx.memorytab.clearing", "Clearing...")
            : t("settingsx.memorytab.clear", "Clear memory")}
        </button>
      </SettingsRow>
    </>
  );
}

/** Connections → Chronicle: configured with the other tools; this row links there. */
export function ChronicleConnectionRow({
  onOpenSettingsTab,
}: {
  onOpenSettingsTab?: (tab: MemorySettingsLinkTab) => void;
}) {
  const t = (key: string, fallback: string, params?: Record<string, string | number>) =>
    tr(key, fallback, params);
  return (
    <SettingsRow
      label={t("zl4.memory.chronicle", "Chronicle")}
      hint={t("zl4.memory.chronicleHint", "Screen context · managed in Tools")}
      testId="chronicle-link"
    >
      {onOpenSettingsTab && (
        <button
          type="button"
          className="settings-button"
          aria-label={t("zl4.memory.openChronicleAria", "Open Chronicle in Tools")}
          onClick={() => onOpenSettingsTab("tools")}
        >
          {t("settingsx.memorytab.open", "Open")}
        </button>
      )}
    </SettingsRow>
  );
}

/** Proactive: awareness private mode (all workspaces). */
export function ProactiveSection(props: {
  awarenessConfig: AwarenessConfig | null;
  awarenessSaving: boolean;
  onSaveAwareness: (next: AwarenessConfig) => void;
  loaded: boolean;
}) {
  const { awarenessConfig } = props;
  const { t } = useI18n();
  if (!awarenessConfig) {
    return (
      <div className="settings-empty">
        {props.loaded
          ? t("zl4.memory.proactiveUnavailable", "Proactive features are not available here.")
          : t("zl4.memory.loading", "Loading...")}
      </div>
    );
  }
  return (
    <>
      {awarenessConfig && (
        <SettingsRow
          label={t("zl4.memory.privateModeLabel", "Awareness private mode")}
          hint={t(
            "zl4.memory.privateModeHint",
            "Pause browser, clipboard and notification signals; tasks keep running.",
          )}
        >
          <SettingsSwitch
            label={t("zl4.memory.privateModeLabel", "Awareness private mode")}
            checked={awarenessConfig.privateModeEnabled}
            onChange={(privateModeEnabled) =>
              props.onSaveAwareness({ ...awarenessConfig, privateModeEnabled })
            }
            disabled={props.awarenessSaving}
          />
        </SettingsRow>
      )}
    </>
  );
}

/** A number field saved on blur or Enter (not on every keystroke). */
function CommitNumberField(props: {
  id: string;
  value: number | null;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  parse: (raw: string) => number | null;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(props.value === null ? "" : String(props.value));
  const [saved, setSaved] = useState(props.value);
  if (saved !== props.value) {
    setSaved(props.value);
    setDraft(props.value === null ? "" : String(props.value));
  }
  const commit = () => {
    const next = props.parse(draft);
    if (next === null || next === props.value) {
      setDraft(props.value === null ? "" : String(props.value));
      return;
    }
    setDraft(String(next));
    props.onCommit(next);
  };
  return (
    <input
      id={props.id}
      className="settings-input"
      type="number"
      min={props.min}
      max={props.max}
      step={props.step}
      value={draft}
      disabled={props.disabled || props.value === null}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    />
  );
}

/** Advanced → Cost and storage. */
function CostAndStorageRows(props: {
  settings: WorkspaceMemorySettings | null;
  stats: WorkspaceMemoryStats | null;
  saving: boolean;
  features: MemoryFeaturesSettings;
  featuresSaving: boolean;
  onSaveWorkspace: (updates: Partial<WorkspaceMemorySettings>) => void;
  onSaveFeatures: (updates: Partial<MemoryFeaturesSettings>) => void;
}) {
  const { t } = useI18n();
  const budget =
    props.features.memoryCompressionDailyTokenBudget ??
    props.stats?.compressionDailyTokenBudget ??
    null;
  return (
    <>
      <SettingsRow
        label={t("zl4.memory.compressionLabel", "AI memory compression (this workspace)")}
        hint={t(
          "zl4.memory.compressionHint",
          "Summarize long memories and group related ones with your model.",
        )}
        below={
          <>
            <p className="settings-form-hint">{compressionCostNotice(budget)}</p>
            {typeof props.stats?.compressionTokensLast24h === "number" && (
              <p className="settings-form-hint">
                {t("zl4.memory.compressionUsed24h", "Used in the last 24 hours: {count} tokens.", {
                  count: props.stats.compressionTokensLast24h.toLocaleString(),
                })}
              </p>
            )}
          </>
        }
      >
        <SettingsSwitch
          label={t("zl4.memory.compressionSwitchLabel", "AI memory compression")}
          checked={props.settings?.compressionEnabled === true}
          onChange={(on) => props.onSaveWorkspace({ compressionEnabled: on })}
          disabled={props.saving || !props.settings}
        />
      </SettingsRow>
      <SettingsRow
        label={t("zl4.memory.compressionBudgetLabel", "Daily compression budget (all workspaces)")}
        htmlFor="memory-compression-budget"
        hint={t(
          "zl4.memory.compressionBudgetHint",
          "Tokens per day; saved when you leave the field.",
        )}
      >
        <CommitNumberField
          id="memory-compression-budget"
          value={budget}
          min={1000}
          max={1_000_000}
          step={1000}
          disabled={props.featuresSaving || !hasHostMethod("saveMemoryFeaturesSettings")}
          parse={parseCompressionBudget}
          onCommit={(value) => props.onSaveFeatures({ memoryCompressionDailyTokenBudget: value })}
        />
      </SettingsRow>
      <SettingsRow
        label={t("zl4.memory.storageCapLabel", "Storage cap in MB (this workspace)")}
        htmlFor="memory-storage-cap"
        hint={t(
          "zl4.memory.storageCapHint",
          "Text, summaries, embeddings and metadata; the oldest memories go past it.",
        )}
      >
        <CommitNumberField
          id="memory-storage-cap"
          value={props.settings?.maxStorageMb ?? null}
          min={10}
          max={5000}
          step={10}
          disabled={props.saving}
          parse={parseStorageCapMb}
          onCommit={(value) => props.onSaveWorkspace({ maxStorageMb: value })}
        />
      </SettingsRow>
    </>
  );
}

export interface MemorySettingsTabProps {
  /** The workspace selected in the Memory Hub. */
  workspace: Workspace | null;
  features: MemoryFeaturesSettings;
  featuresSaving: boolean;
  /** Merge and save global memory feature settings. */
  onSaveFeatures: (updates: Partial<MemoryFeaturesSettings>) => Promise<void>;
  /** The stored feature settings after the memory folder saved them. */
  onFeaturesSaved: (settings: MemoryFeaturesSettings) => void;
  canDelete: boolean;
  onSettingsChanged?: () => void;
  onOpenSettingsTab?: (tab: MemorySettingsLinkTab) => void;
}

/**
 * The Memory Hub "Settings" tab: this workspace, the memory folder, import, connections,
 * proactive features, and everything else under a collapsed Advanced.
 */
export function MemorySettingsTab(props: MemorySettingsTabProps) {
  const { t } = useI18n();
  const { workspace, features } = props;
  const workspaceId = workspace?.id ?? "";
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [layerRefresh, setLayerRefresh] = useState(0);
  const [configsLoaded, setConfigsLoaded] = useState(false);
  const [awarenessConfig, setAwarenessConfig] = useState<AwarenessConfig | null>(null);
  const [awarenessSaving, setAwarenessSaving] = useState(false);

  const showError = useCallback((message: string) => {
    setActionNotice(null);
    setActionError(message);
  }, []);
  const showNotice = useCallback((message: string) => {
    setActionError(null);
    setActionNotice(message);
  }, []);

  useEffect(() => {
    setActionError(null);
    setActionNotice(null);
  }, [workspaceId]);

  const memory = useWorkspaceMemorySettings(workspaceId, {
    onError: showError,
    onSettingsChanged: props.onSettingsChanged,
  });
  const repoAvailable = hasHostMethods(...MEMORY_REPO_METHODS);
  const repo = useMemoryRepoController({
    features,
    onFeaturesSaved: props.onFeaturesSaved,
    available: repoAvailable,
  });
  const awarenessAvailable = hasHostMethod("getAwarenessConfig");

  useEffect(() => {
    let cancelled = false;
    const load = async <T,>(available: boolean, read: () => Promise<T>, what: string) => {
      if (!available) return null;
      try {
        return await read();
      } catch {
        if (!cancelled) showError(t("zl4.memory.loadFailed", "Failed to load {what}.", { what }));
        return null;
      }
    };
    void load(
      awarenessAvailable,
      () => window.electronAPI.getAwarenessConfig(),
      t("zl4.memory.awarenessSettings", "awareness settings"),
    ).then((awareness) => {
      if (cancelled) return;
      setAwarenessConfig(awareness);
      setConfigsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [awarenessAvailable, showError]);

  const saveAwareness = async (next: AwarenessConfig) => {
    try {
      setAwarenessSaving(true);
      let request: Omit<Partial<AwarenessConfig>, "sources"> & {
        sources?: Partial<Record<AwarenessSource, Partial<SourcePolicy>>>;
      } = next;
      // The browser host takes only the fields that changed.
      if (isBrowserHost() && awarenessConfig) {
        request = {};
        if (next.privateModeEnabled !== awarenessConfig.privateModeEnabled)
          request.privateModeEnabled = next.privateModeEnabled;
        if (next.defaultTtlMinutes !== awarenessConfig.defaultTtlMinutes)
          request.defaultTtlMinutes = next.defaultTtlMinutes;
        const sourceChanges: Partial<Record<AwarenessSource, Partial<SourcePolicy>>> = {};
        for (const source of Object.keys(next.sources) as AwarenessSource[]) {
          const changed = Object.fromEntries(
            Object.entries(next.sources[source]).filter(
              ([key, value]) =>
                value !== awarenessConfig.sources[source][key as keyof SourcePolicy],
            ),
          ) as Partial<SourcePolicy>;
          if (Object.keys(changed).length) sourceChanges[source] = changed;
        }
        if (Object.keys(sourceChanges).length) request.sources = sourceChanges;
      }
      setAwarenessConfig(await window.electronAPI.saveAwarenessConfig(request));
    } catch (error) {
      showError(
        errorText(error, t("zl4.memory.saveAwarenessFailed", "Failed to save awareness config.")),
      );
    } finally {
      setAwarenessSaving(false);
    }
  };

  const updateAwarenessSource = (source: AwarenessSource, updates: Partial<SourcePolicy>) => {
    if (!awarenessConfig) return;
    void saveAwareness({
      ...awarenessConfig,
      sources: {
        ...awarenessConfig.sources,
        [source]: { ...awarenessConfig.sources[source], ...updates },
      },
    });
  };

  const saveFeatures = (updates: Partial<MemoryFeaturesSettings>) =>
    void props
      .onSaveFeatures(updates)
      .catch((error: unknown) =>
        showError(
          errorText(
            error,
            t("zl4.memory.saveFeaturesFailed", "Failed to save memory feature settings."),
          ),
        ),
      );

  const workspaceScope = scopeCaption(
    workspace ? { kind: "workspace", name: workspace.name } : { kind: "all" },
  );
  const allScope = scopeCaption({ kind: "all" });
  const memoryInUse = memory.settings ? isMemoryInUse(memory.settings) : false;
  const sessionOn = isSessionRecoveryOn(features);
  const pendingBrowserFeatures = BROWSER_PENDING_FEATURES.filter(
    ([method]) => !hasHostMethod(method),
  ).map(([, label]) => label);

  const featureSwitch = (
    key:
      | "heartbeatMaintenanceEnabled"
      | "contextPackInjectionEnabled"
      | "wakeUpLayersEnabled"
      | "temporalKnowledgeEnabled"
      | "structuredObservationsEnabled",
    label: string,
  ) => (
    <SettingsSwitch
      label={label}
      checked={
        key === "heartbeatMaintenanceEnabled" || key === "contextPackInjectionEnabled"
          ? features[key] === true
          : features[key] !== false
      }
      onChange={(on) => saveFeatures({ [key]: on })}
      disabled={props.featuresSaving}
    />
  );

  return (
    <div className="memory-settings">
      {isBrowserHost() && (
        <p className="settings-form-hint">
          Workspace memory, text imports, profile facts and the observation inspector are connected
          to the host.
          {pendingBrowserFeatures.length > 0
            ? ` Still in progress for browser access: ${pendingBrowserFeatures.join(", ")}.`
            : ""}
        </p>
      )}
      {actionNotice && (
        <div role="status" className="settings-feedback success">
          {actionNotice}
        </div>
      )}
      {actionError && (
        <div role="alert" className="settings-feedback error memory-settings-error">
          <span>{actionError}</span>
          <button
            type="button"
            className="settings-button small"
            onClick={() => setActionError(null)}
          >
            {t("settingsx.memorytab.dismiss", "Dismiss")}
          </button>
        </div>
      )}

      <SettingsSection
        id="workspace"
        title={t("zl4.memory.thisWorkspace", "This workspace")}
        scope={workspaceScope}
      >
        {workspace ? (
          <WorkspaceMemorySection
            settings={memory.settings}
            loadError={memory.loadError}
            saving={memory.saving}
            clearing={memory.clearing}
            clearSummary={memory.clearSummary}
            sessions={memory.sessions}
            onClearSession={(taskId) => void memory.clear(taskId)}
            canDelete={props.canDelete}
            onSave={(updates) => void memory.save(updates)}
            onClear={() => void memory.clear()}
            onRetry={memory.reload}
          />
        ) : (
          <div className="settings-empty">
            {t("settingsx.memorytab.selectWorkspace", "Select a workspace above.")}
          </div>
        )}
      </SettingsSection>

      {repoAvailable && (
        <SettingsSection
          id="memory-folder"
          title={t("zl4.memory.memoryFolder", "Memory folder")}
          scope={allScope}
        >
          <MemoryRepoCard
            repo={repo}
            backgroundUpkeepOn={features.heartbeatMaintenanceEnabled !== false}
            workspaceId={workspaceId || null}
          />
        </SettingsSection>
      )}

      <SettingsSection id="linked-memory" title="Linked memory" scope={allScope}>
        <LinkedMemoryCard />
      </SettingsSection>

      <SettingsSection id="memory-for-agents" title="Memory for other agents" scope={allScope}>
        <MemoryForAgentsCard
          workspace={workspace ? { id: workspace.id, name: workspace.name } : null}
        />
      </SettingsSection>

      {workspace && (
        <SettingsSection
          id="import"
          title={t("zl4.memory.import", "Import")}
          scope={workspaceScope}
        >
          <MemoryImportSection
            key={workspace.id}
            workspaceId={workspace.id}
            memoryInUse={memoryInUse}
            repo={repoAvailable ? repo : null}
          />
        </SettingsSection>
      )}

      <SettingsSection
        id="connections"
        title={t("zl4.memory.connections", "Connections")}
        scope={allScope}
      >
        <ChronicleConnectionRow onOpenSettingsTab={props.onOpenSettingsTab} />
      </SettingsSection>

      {awarenessAvailable && (
        <SettingsSection
          id="proactive"
          title={t("zl4.memory.proactive", "Proactive")}
          scope={allScope}
        >
          <ProactiveSection
            awarenessConfig={awarenessConfig}
            awarenessSaving={awarenessSaving}
            onSaveAwareness={(next) => void saveAwareness(next)}
            loaded={configsLoaded}
          />
        </SettingsSection>
      )}

      <details
        className="memory-settings-advanced"
        open={advancedOpen}
        onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
      >
        <summary>
          {t("zl4.memory.advanced", "Advanced")}{" "}
          <span className="memory-settings-scope">
            {t("zl4.memory.scopePerGroup", "scope shown per group")}
          </span>
        </summary>
        {advancedOpen && (
          <div className="memory-settings-advanced-body">
            <SettingsGroup
              id="background-upkeep"
              title={t("zl4.memory.bgUpkeepGroup", "Background upkeep")}
              scope={allScope}
            >
              <SettingsRow
                label={t("zl4.memory.bgUpkeepLabel", "Background upkeep")}
                hint={t(
                  "zl4.memory.bgUpkeepHint",
                  "Run dreaming on schedule and close finished commitments.",
                )}
              >
                {featureSwitch(
                  "heartbeatMaintenanceEnabled",
                  t("zl4.memory.bgUpkeep", "Background upkeep"),
                )}
              </SettingsRow>
            </SettingsGroup>

            <SettingsGroup
              id="prompt"
              title={t("zl4.memory.promptGroup", "Prompt")}
              scope={allScope}
            >
              <SettingsRow
                label={t("zl4.memory.contextPack", "Workspace context pack")}
                hint={
                  <>
                    {t("zl4.memory.contextPackHintA", "Add redacted notes from ")}
                    <code>.cowork/</code>
                    {t("zl4.memory.contextPackHintB", " to agent context.")}
                  </>
                }
              >
                {featureSwitch(
                  "contextPackInjectionEnabled",
                  t("zl4.memory.contextPack", "Workspace context pack"),
                )}
              </SettingsRow>
              <SettingsRow
                label={t("zl4.memory.wakeUpLayers", "Wake-up layers")}
                hint={t(
                  "zl4.memory.wakeUpLayersHint",
                  "Add the pinned profile (L0) and memory context (L1) to prompts; deep recall (L3) stays on demand.",
                )}
                below={
                  features.wakeUpLayersEnabled !== false &&
                  workspace &&
                  hasHostMethod("getMemoryLayerPreview") ? (
                    <details className="memory-settings-details">
                      <summary>
                        {t("zl4.memory.previewForWorkspace", "Preview for this workspace")}
                      </summary>
                      <WakeUpLayersPreview
                        key={workspace.id}
                        workspaceId={workspace.id}
                        refreshKey={`${features.contextPackInjectionEnabled}:${layerRefresh}`}
                        onError={showError}
                      />
                    </details>
                  ) : null
                }
              >
                {featureSwitch(
                  "wakeUpLayersEnabled",
                  t("zl4.memory.wakeUpLayers", "Wake-up layers"),
                )}
              </SettingsRow>
              <SettingsRow
                label={t("zl4.memory.temporalKnowledge", "Temporal knowledge")}
                hint={t(
                  "zl4.memory.temporalKnowledgeHint",
                  "Track when facts were true, so stale ones leave current context.",
                )}
              >
                {featureSwitch(
                  "temporalKnowledgeEnabled",
                  t("zl4.memory.temporalKnowledge", "Temporal knowledge"),
                )}
              </SettingsRow>
              <SettingsRow
                label={t("zl4.memory.structuredObservations", "Structured observations")}
                hint={t(
                  "zl4.memory.structuredObservationsHint",
                  "Keep inspectable metadata next to each memory.",
                )}
              >
                {featureSwitch(
                  "structuredObservationsEnabled",
                  t("zl4.memory.structuredObservations", "Structured observations"),
                )}
              </SettingsRow>
            </SettingsGroup>

            <SettingsGroup
              id="session-recovery"
              title={t("zl4.memory.sessionRecovery", "Session recovery")}
              scope={allScope}
            >
              <SettingsRow
                label={t("zl4.memory.sessionRecovery", "Session recovery")}
                hint={t(
                  "zl4.memory.sessionRecoveryHint",
                  "Keep compacted task context with source links that context_recall can expand.",
                )}
              >
                <SettingsSwitch
                  label={t("zl4.memory.sessionRecovery", "Session recovery")}
                  checked={sessionOn}
                  onChange={(on) => saveFeatures(sessionRecoveryPatch(on))}
                  disabled={props.featuresSaving}
                />
              </SettingsRow>
              <SettingsRow
                label={t("zl4.memory.checkpointCapture", "Checkpoint capture")}
                hint={t(
                  "zl4.memory.checkpointCaptureHint",
                  "Save summaries and evidence at snapshots and task ends. Stays on while session recovery is on.",
                )}
              >
                <SettingsSwitch
                  label={t("zl4.memory.checkpointCapture", "Checkpoint capture")}
                  checked={sessionOn || features.checkpointCaptureEnabled !== false}
                  onChange={(on) => saveFeatures({ checkpointCaptureEnabled: on })}
                  disabled={props.featuresSaving || sessionOn}
                  title={
                    sessionOn
                      ? t("zl4.memory.checkpointStaysOn", "Stays on while session recovery is on.")
                      : undefined
                  }
                />
              </SettingsRow>
            </SettingsGroup>

            <SettingsGroup
              id="cost-and-storage"
              title={t("zl4.memory.costAndStorage", "Cost and storage")}
            >
              <CostAndStorageRows
                settings={memory.settings}
                stats={memory.stats}
                saving={memory.saving}
                features={features}
                featuresSaving={props.featuresSaving}
                onSaveWorkspace={(updates) => void memory.save(updates)}
                onSaveFeatures={saveFeatures}
              />
            </SettingsGroup>

            {repoAvailable && (
              <SettingsGroup
                id="memory-folder"
                title={t("zl4.memory.memoryFolder", "Memory folder")}
                scope={allScope}
              >
                <MemoryRepoLocation repo={repo} />
              </SettingsGroup>
            )}

            {workspace && (
              <SettingsGroup
                id="inspector"
                title={t("zl4.memory.inspector", "Inspector")}
                scope={workspaceScope}
              >
                <MemoryInspectorPanel
                  key={workspace.id}
                  workspaceId={workspace.id}
                  canDelete={props.canDelete}
                  onError={showError}
                  onNotice={showNotice}
                  onPromoted={() => setLayerRefresh((value) => value + 1)}
                />
              </SettingsGroup>
            )}

            {workspace && awarenessConfig && (
              <SettingsGroup
                id="awareness"
                title={t("zl4.memory.awarenessDetails", "Awareness details")}
                scope={workspaceScope}
              >
                <AwarenessDetailsPanel
                  key={workspace.id}
                  workspaceId={workspace.id}
                  awarenessConfig={awarenessConfig}
                  awarenessSaving={awarenessSaving}
                  onUpdateAwarenessSource={updateAwarenessSource}
                  onError={showError}
                />
              </SettingsGroup>
            )}

            {workspace && hasHostMethod("getWorkspaceKitStatus") && (
              <SettingsGroup
                id="workspace-kit"
                title={t("zl4.memory.workspaceKit", "Workspace kit")}
                scope={workspaceScope}
              >
                <WorkspaceKitPanel key={workspace.id} workspace={workspace} onError={showError} />
              </SettingsGroup>
            )}
          </div>
        )}
      </details>
    </div>
  );
}
