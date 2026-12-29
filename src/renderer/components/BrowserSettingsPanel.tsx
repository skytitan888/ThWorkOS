import { useCallback, useEffect, useId, useState } from "react";
import { AgentSiteRulesEditor } from "./BrowserAgentSites/AgentSiteRulesEditor";
import { Globe2, Trash2 } from "lucide-react";
import type {
  BrowserAgentPermission,
  BrowserEngine,
  BrowserDownloadLocation,
  BrowserSearchEngine,
  BrowserSettings,
  BrowserSitePermissionEntry,
} from "../../shared/browser-settings";
import { useBrowserSettings } from "../hooks/useBrowserSettings";
import { BrowserImportPanel } from "./BrowserImportPanel";
import { CamofoxSettingsGroup } from "./CamofoxSettings";
import { DeclaredAgentSettingsGroup } from "./DeclaredAgentSettings";
import { tr, useI18n } from "../i18n";

type HistoryEntry = {
  id: string;
  url: string;
  title: string;
  visitCount: number;
  lastVisitAt: number;
};

const SEARCH_ENGINE_LABELS: Record<BrowserSearchEngine, string> = {
  google: "Google",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
  brave: "Brave",
  kagi: "Kagi",
};

const PERMISSION_LABELS: Record<string, string> = {
  camera: tr("zl4.browser.perm.camera", "Camera"),
  microphone: tr("zl4.browser.perm.microphone", "Microphone"),
  geolocation: tr("zl4.browser.perm.geolocation", "Location"),
  notifications: tr("zl4.browser.perm.notifications", "Notifications"),
  "clipboard-read": tr("zl4.browser.perm.clipboardRead", "Clipboard"),
  midi: tr("zl4.browser.perm.midi", "MIDI devices"),
  midiSysex: tr("zl4.browser.perm.midiSysex", "MIDI device control"),
  hid: tr("zl4.browser.perm.hid", "HID devices"),
  serial: tr("zl4.browser.perm.serial", "Serial ports"),
  usb: tr("zl4.browser.perm.usb", "USB devices"),
  pointerLock: tr("zl4.browser.perm.pointerLock", "Pointer lock"),
  keyboardLock: tr("zl4.browser.perm.keyboardLock", "Keyboard lock"),
  fileSystem: tr("zl4.browser.perm.fileSystem", "File editing"),
  openExternal: tr("zl4.browser.perm.openExternal", "Opening apps"),
  "display-capture": tr("zl4.browser.perm.displayCapture", "Screen sharing"),
};

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="settings-field browser-settings-toggle-row">
      <div>
        <span className="settings-label">{label}</span>
        {description && <p className="settings-description">{description}</p>}
      </div>
      <label className="settings-toggle">
        <input
          type="checkbox"
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="toggle-slider" />
      </label>
    </div>
  );
}

function SelectField<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="settings-field">
      <label htmlFor={id}>{label}</label>
      {description && (
        <p className="settings-description" id={`${id}-description`}>
          {description}
        </p>
      )}
      <select
        id={id}
        aria-describedby={description ? `${id}-description` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const AGENT_OPTIONS: Array<{ value: BrowserAgentPermission; label: string }> = [
  { value: "ask", label: tr("zl4.browser.agentOptionAsk", "Ask each time") },
  { value: "allow", label: tr("zl4.browser.agentOptionAllow", "Allow") },
  { value: "block", label: tr("zl4.browser.agentOptionBlock", "Block") },
];

const ENGINE_OPTIONS: Array<{ value: BrowserEngine; label: string }> = [
  { value: "native", label: tr("zl4.browser.engineNative", "Native tabs") },
  { value: "webview", label: tr("zl4.browser.engineWebview", "Standard (webview)") },
];

/** Settings > Browser: preferences, history, site permissions and developer mode. */
export function BrowserSettingsPanel({ workspaceId }: { workspaceId?: string }) {
  const { t } = useI18n();
  const { settings, policy, save } = useBrowserSettings();
  const [workspaces, setWorkspaces] = useState<Array<{ id: string; name: string }>>([]);
  const [profileId, setProfileId] = useState(workspaceId || "");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyResult, setHistoryResult] = useState<{
    key: string;
    entries: HistoryEntry[] | null;
  }>();
  const query = historyQuery.trim();
  const historyKey = JSON.stringify([profileId, query, historyRevision]);
  const history = historyResult?.key === historyKey ? historyResult.entries : undefined;
  const [permissions, setPermissions] = useState<BrowserSitePermissionEntry[]>([]);
  const [notice, setNotice] = useState("");

  const update = (patch: Partial<BrowserSettings>) => void save(patch);

  useEffect(() => {
    void window.electronAPI
      .listWorkspaces?.()
      .then((list) => {
        const entries = (list || []).map((workspace: Any) => ({
          id: String(workspace.id),
          name: String(workspace.name || workspace.path || workspace.id),
        }));
        setWorkspaces(entries);
        setProfileId((current) => current || entries[0]?.id || "");
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      let entries: HistoryEntry[] | null = null;
      try {
        entries =
          (await window.electronAPI.listBrowserHistory?.({
            workspaceId: profileId,
            limit: 100,
            query: query || undefined,
          })) ?? null;
      } catch {
        // Keep load failures distinct from an empty history.
      }
      if (!cancelled) setHistoryResult({ key: historyKey, entries });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [historyKey, profileId, query]);

  const loadPermissions = useCallback(async () => {
    if (!profileId) return;
    const entries = await window.electronAPI
      .listBrowserSitePermissions?.({ workspaceId: profileId })
      .catch(() => []);
    setPermissions(entries || []);
  }, [profileId]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2500);
  };

  return (
    <div className="settings-section browser-settings">
      <h2 className="settings-title browser-settings-title">
        <Globe2 size={18} />
        {t("settingsx.browser.title", "Browser")}
      </h2>
      <p className="settings-description">
        {t(
          "settingsx.browser.desc",
          "The in-app browser CoWork OS uses with you. Each workspace has its own browser profile: sign-ins, history and site permissions.",
        )}
      </p>

      <div className="settings-group">
        <h3 className="settings-label">{t("settingsx.browser.general", "General")}</h3>
        <SelectField<BrowserSearchEngine>
          label={t("zl4.browser.searchEngine", "Search engine")}
          description={t(
            "zl4.browser.searchEngineDesc",
            "Used when you type words instead of an address.",
          )}
          value={settings.searchEngine}
          options={(Object.keys(SEARCH_ENGINE_LABELS) as BrowserSearchEngine[]).map((value) => ({
            value,
            label: SEARCH_ENGINE_LABELS[value],
          }))}
          onChange={(searchEngine) => update({ searchEngine })}
        />
        <Toggle
          label={t("browser.restoreTabs", "Restore tabs")}
          description={t(
            "browser.restoreTabsDesc",
            "Reopen a task's tabs when you open its browser again.",
          )}
          checked={settings.restoreTabs}
          onChange={(restoreTabs) => update({ restoreTabs })}
        />
        <Toggle
          label={t("browser.openChatLinks", "Open links from conversations in the in-app browser")}
          description={t("browser.openChatLinksDesc", "Off opens them in your system browser.")}
          checked={settings.openChatLinksInBrowser}
          onChange={(openChatLinksInBrowser) => update({ openChatLinksInBrowser })}
        />
        <Toggle
          label={t("zl4.browser.chromeUserAgent", "Use a Chrome-compatible user agent")}
          description={t(
            "zl4.browser.chromeUserAgentDesc",
            "Lets sites that refuse embedded browsers (such as Google sign-in) work. Takes effect after restarting CoWork OS.",
          )}
          checked={settings.chromeCompatibleUserAgent}
          onChange={(chromeCompatibleUserAgent) => update({ chromeCompatibleUserAgent })}
        />
      </div>

      <DeclaredAgentSettingsGroup
        value={settings.declaredAgent}
        onChange={(declaredAgent) => update({ declaredAgent })}
      />

      <div className="settings-group">
        <h3 className="settings-label">{t("settingsx.browser.downloads", "Downloads")}</h3>
        <SelectField<BrowserDownloadLocation>
          label={t("zl4.browser.downloadsTo", "Save your downloads to")}
          description={t(
            "zl4.browser.downloadsToDesc",
            "Files CoWork downloads always go to the workspace's downloads folder.",
          )}
          value={settings.downloadLocation}
          options={[
            { value: "system", label: t("zl4.browser.downloadSystem", "Downloads folder") },
            {
              value: "workspace",
              label: t("zl4.browser.downloadWorkspace", "Workspace downloads folder"),
            },
            { value: "ask", label: t("zl4.browser.downloadAsk", "Ask where to save each file") },
          ]}
          onChange={(downloadLocation) => update({ downloadLocation })}
        />
      </div>

      <div className="settings-group">
        <h3 className="settings-label">
          {t("settingsx.browser.inBrowser", "CoWork in the browser")}
        </h3>
        <p className="settings-description">
          {t(
            "settingsx.browser.inBrowserDesc",
            "Access profiles and admin policies still decide which sites CoWork can reach; these settings cannot widen them.",
          )}
        </p>
        <SelectField<BrowserAgentPermission>
          label={t("zl4.browser.agentDownloads", "Downloads by CoWork")}
          value={settings.agentDownloads}
          options={AGENT_OPTIONS}
          onChange={(agentDownloads) => update({ agentDownloads })}
        />
        <SelectField<BrowserAgentPermission>
          label={t("zl4.browser.agentUploads", "File uploads by CoWork")}
          value={settings.agentUploads}
          options={AGENT_OPTIONS}
          onChange={(agentUploads) => update({ agentUploads })}
        />
        <AgentSiteRulesEditor
          rules={settings.agentSites ?? []}
          onChange={(agentSites) => update({ agentSites })}
        />
        <Toggle
          label={t("zl4.browser.developerMode", "Developer mode")}
          description={
            policy?.developerModeLocked
              ? t("zl4.browser.devModeLockedDesc", "Set by your organization's policy ({state}).", {
                  state: settings.developerMode
                    ? t("zl4.browser.stateOn", "on")
                    : t("zl4.browser.stateOff", "off"),
                })
              : t(
                  "zl4.browser.devModeDesc",
                  "Adds Inspect Element and lets CoWork run page scripts and read storage and traces (full DevTools access).",
                )
          }
          checked={settings.developerMode}
          disabled={policy?.developerModeLocked}
          onChange={(developerMode) => update({ developerMode })}
        />
        <SelectField<BrowserEngine>
          label={t("zl4.browser.browserEngine", "Browser engine")}
          description={t(
            "zl4.browser.browserEngineDesc",
            "Native tabs run each page as its own view in the app window, so pages stay loaded when you close the browser or switch tasks. Menus and overlays show a still image of the page while open. Applies the next time the browser opens.",
          )}
          value={settings.browserEngine}
          options={ENGINE_OPTIONS}
          onChange={(browserEngine) => update({ browserEngine })}
        />
        {policy && policy.blockedSitePermissions.length > 0 && (
          <p className="settings-description">
            {t(
              "zl4.browser.blockedSitePermsHint",
              "Your organization blocks these site permissions in the browser:",
            )}{" "}
            {policy.blockedSitePermissions
              .map((permission) => PERMISSION_LABELS[permission] || permission)
              .join(", ")}
            .
          </p>
        )}
      </div>

      <CamofoxSettingsGroup />

      <div className="settings-group">
        <div className="settings-section-header">
          <h3 className="settings-label">{t("settingsx.browser.profile", "Browser profile")}</h3>
          {workspaces.length > 0 && (
            <select
              aria-label={t("zl4.browser.workspaceAria", "Workspace")}
              value={profileId}
              onChange={(event) => setProfileId(event.target.value)}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {notice && <p className="settings-description">{notice}</p>}

        <Toggle
          label={t("zl4.browser.recordHistory", "Record browsing history")}
          checked={settings.historyEnabled}
          onChange={(historyEnabled) => update({ historyEnabled })}
        />
        <div className="settings-field">
          <label>{t("zl4.browser.historyLabel", "History")}</label>
          <div className="browser-settings-row">
            <input
              value={historyQuery}
              placeholder={t("zl4.browser.historySearch", "Search history")}
              aria-label={t("zl4.browser.historySearch", "Search history")}
              onChange={(event) => setHistoryQuery(event.target.value)}
            />
            <button
              type="button"
              className="settings-button small"
              disabled={!profileId}
              onClick={() => {
                if (
                  !window.confirm(
                    t(
                      "zl4.browser.clearHistoryConfirm",
                      "Clear all browsing history for this workspace?",
                    ),
                  )
                )
                  return;
                void window.electronAPI
                  .clearBrowserHistory?.({ workspaceId: profileId })
                  .then(({ success }) => {
                    if (!success)
                      throw new Error(
                        t(
                          "zl4.browser.historyNotClearedError",
                          "Browsing history was not cleared.",
                        ),
                      );
                    showNotice(t("zl4.browser.historyClearedNotice", "History cleared"));
                    setHistoryRevision((revision) => revision + 1);
                  })
                  .catch(() =>
                    showNotice(
                      t(
                        "zl4.browser.historyClearFailedNotice",
                        "Could not clear browsing history.",
                      ),
                    ),
                  );
              }}
            >
              {t("zl4.browser.clearHistoryButton", "Clear history")}
            </button>
          </div>
          <ul
            className="browser-settings-list"
            aria-busy={Boolean(profileId && history === undefined)}
          >
            {!history?.length && (
              <li
                className={`browser-settings-empty${history === undefined && profileId ? " loading-note" : ""}`}
              >
                {history === null
                  ? t("zl4.browser.historyLoadFailed", "Could not load browsing history.")
                  : history === undefined && profileId
                    ? t("zl4.browser.historyLoading", "Loading browsing history…")
                    : query
                      ? t("zl4.browser.historyNoMatch", "No matching pages.")
                      : t("zl4.browser.historyEmpty", "No pages yet.")}
              </li>
            )}
            {history?.map((entry) => (
              <li key={entry.id}>
                <span className="browser-settings-list-main" title={entry.url}>
                  <strong>{entry.title || entry.url}</strong>
                  <span>{entry.url}</span>
                </span>
                <span className="browser-settings-list-meta">
                  {new Date(entry.lastVisitAt).toLocaleString()}
                </span>
                <button
                  type="button"
                  aria-label={t("zl4.browser.removeFromHistoryAria", "Remove from history")}
                  onClick={() =>
                    void window.electronAPI
                      .removeBrowserHistory?.({ workspaceId: profileId, ids: [entry.id] })
                      .then(({ success }) => {
                        if (!success)
                          throw new Error(
                            t(
                              "zl4.browser.historyEntryNotRemovedError",
                              "Browsing history entry was not removed.",
                            ),
                          );
                        setHistoryRevision((revision) => revision + 1);
                      })
                      .catch(() =>
                        showNotice(
                          t(
                            "zl4.browser.historyRemoveFailedNotice",
                            "Could not remove the page from browsing history.",
                          ),
                        ),
                      )
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="settings-field">
          <label>{t("zl4.browser.sitePermissionsLabel", "Site permissions")}</label>
          <p className="settings-description">
            {t(
              "zl4.browser.sitePermissionsDesc",
              'Choices you made with "Always allow" or "Never allow". Removing one asks again next time.',
            )}
          </p>
          <ul className="browser-settings-list">
            {permissions.length === 0 && (
              <li className="browser-settings-empty">
                {t("zl4.browser.noSitePermissions", "No remembered site permissions.")}
              </li>
            )}
            {permissions.map((entry) => (
              <li key={`${entry.origin}|${entry.permission}`}>
                <span className="browser-settings-list-main">
                  <strong>{entry.origin}</strong>
                  <span>
                    {PERMISSION_LABELS[entry.permission] || entry.permission}:{" "}
                    {entry.decision === "allow"
                      ? t("zl4.browser.permAllowed", "Allowed")
                      : t("zl4.browser.permBlocked", "Blocked")}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={t("zl4.browser.resetPermissionAria", "Reset permission")}
                  onClick={() =>
                    void window.electronAPI
                      .resetBrowserSitePermission?.({
                        workspaceId: profileId,
                        origin: entry.origin,
                        permission: entry.permission,
                      })
                      .then(() => void loadPermissions())
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        {profileId && <BrowserImportPanel workspaceId={profileId} onNotice={showNotice} />}

        <div className="settings-field">
          <label>{t("zl4.browser.browsingDataLabel", "Browsing data")}</label>
          <div className="browser-settings-row">
            <button
              type="button"
              className="settings-button small"
              disabled={!profileId}
              onClick={() => {
                if (
                  !window.confirm(
                    t(
                      "zl4.browser.clearDataConfirm",
                      "Clear cached files and site storage for this workspace?",
                    ),
                  )
                ) {
                  return;
                }
                void window.electronAPI
                  .clearBrowserData?.({ workspaceId: profileId, types: ["cache", "storage"] })
                  .then(() =>
                    showNotice(t("zl4.browser.clearDataNotice", "Cache and site storage cleared")),
                  );
              }}
            >
              {t("settingsx.browser.clearCache", "Clear cache and storage")}
            </button>
            <button
              type="button"
              className="settings-button small"
              disabled={!profileId}
              onClick={() => {
                if (
                  !window.confirm(
                    t(
                      "zl4.browser.signOutConfirm",
                      "Sign out of all sites in this workspace's browser?",
                    ),
                  )
                )
                  return;
                void window.electronAPI
                  .clearBrowserData?.({ workspaceId: profileId, types: ["cookies", "storage"] })
                  .then(() =>
                    showNotice(t("zl4.browser.signOutNotice", "Signed out of all sites")),
                  );
              }}
            >
              {t("settingsx.browser.signOut", "Sign out of all sites")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
