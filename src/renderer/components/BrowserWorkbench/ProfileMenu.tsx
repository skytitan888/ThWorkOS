import { useEffect, useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { tr } from "../../i18n";

type BrowserDataType = "cookies" | "cache" | "storage" | "history";

const RANGES: Array<{ label: string; labelKey: string; ms: number }> = [
  { label: "Last hour", labelKey: "zl14.profileMenu.lastHour", ms: 60 * 60_000 },
  { label: "Last 24 hours", labelKey: "zl14.profileMenu.last24Hours", ms: 24 * 60 * 60_000 },
  { label: "Last 7 days", labelKey: "zl14.profileMenu.last7Days", ms: 7 * 24 * 60 * 60_000 },
  { label: "All time", labelKey: "zl14.profileMenu.allTime", ms: 0 },
];

/**
 * The workspace's browser profile: clear browsing data, sign out of all sites,
 * open the page in the system browser, Settings > Browser.
 */
export function ProfileMenu({
  workspaceId,
  currentUrl,
  onOpenExternal,
  onOpenSettings,
  onNotice,
}: {
  workspaceId?: string;
  currentUrl: string;
  onOpenExternal: (url: string) => void;
  onOpenSettings?: () => void;
  onNotice: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [types, setTypes] = useState<Record<BrowserDataType, boolean>>({
    history: true,
    cookies: false,
    cache: true,
    storage: false,
  });
  const [range, setRange] = useState(RANGES[3].ms);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const siteOrigin = (() => {
    try {
      const url = new URL(currentUrl);
      return /^https?:$/.test(url.protocol) ? url.origin : null;
    } catch {
      return null;
    }
  })();
  // Electron reports an undecided permission as "denied" to pages, so a site that
  // checks before asking never asks: notifications can be allowed here instead.
  const [notifications, setNotifications] = useState<"ask" | "allow" | "block">("ask");
  useEffect(() => {
    if (!open || !workspaceId || !siteOrigin) return;
    let cancelled = false;
    void window.electronAPI
      .listBrowserSitePermissions?.({ workspaceId })
      .then((entries) => {
        if (cancelled) return;
        const entry = (entries || []).find(
          (candidate) =>
            candidate.origin === siteOrigin && candidate.permission === "notifications",
        );
        setNotifications(
          entry?.decision === "allow" || entry?.decision === "block" ? entry.decision : "ask",
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, siteOrigin, workspaceId]);
  const updateNotifications = (value: "ask" | "allow" | "block") => {
    if (!workspaceId || !siteOrigin) return;
    setNotifications(value);
    const request =
      value === "ask"
        ? window.electronAPI.resetBrowserSitePermission?.({
            workspaceId,
            origin: siteOrigin,
            permission: "notifications",
          })
        : window.electronAPI.setBrowserSitePermission?.({
            workspaceId,
            origin: siteOrigin,
            permission: "notifications",
            decision: value,
          });
    void request
      ?.then(() =>
        onNotice(
          tr("zl14.profileMenu.reloadForChange", "Reload the page for the change to take effect"),
        ),
      )
      .catch(() => undefined);
  };

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setClearing(false);
      }
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const clearData = async (selected: BrowserDataType[], since?: number) => {
    if (!workspaceId || selected.length === 0) return;
    const result = await window.electronAPI
      .clearBrowserData?.({ workspaceId, types: selected, since })
      .catch(() => null);
    onNotice(
      result?.success
        ? tr("zl14.profileMenu.browsingDataCleared", "Browsing data cleared")
        : tr("zl14.profileMenu.couldNotClearBrowsingData", "Could not clear browsing data"),
    );
    setOpen(false);
    setClearing(false);
  };

  return (
    <div className="browser-workbench-profile-menu" ref={rootRef}>
      <button
        type="button"
        className="browser-workbench-icon-btn"
        title={tr("zl14.profileMenu.browserProfile", "Browser profile")}
        aria-label={tr("zl14.profileMenu.browserProfile", "Browser profile")}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <UserRound size={16} strokeWidth={2.2} aria-hidden="true" />
      </button>
      {open && (
        <div className="browser-workbench-tab-menu browser-workbench-profile-popover" role="menu">
          <div className="browser-workbench-profile-heading">
            <strong>
              {tr("zl14.profileMenu.workspaceBrowserProfile", "Workspace browser profile")}
            </strong>
            <span>
              {tr(
                "zl14.profileMenu.profileHeadingNote",
                "Cookies, sign-ins, history and site permissions for this workspace.",
              )}
            </span>
          </div>
          {clearing ? (
            <div className="browser-workbench-clear-data">
              {(Object.keys(types) as BrowserDataType[]).map((type) => (
                <label key={type}>
                  <input
                    type="checkbox"
                    checked={types[type]}
                    onChange={(event) =>
                      setTypes((current) => ({ ...current, [type]: event.target.checked }))
                    }
                  />
                  {type === "history"
                    ? tr("zl14.profileMenu.browsingHistory", "Browsing history")
                    : type === "cookies"
                      ? tr("zl14.profileMenu.cookies", "Cookies (signs you out of sites)")
                      : type === "cache"
                        ? tr("zl14.profileMenu.cachedImagesAndFiles", "Cached images and files")
                        : tr("zl14.profileMenu.siteStorage", "Site storage")}
                </label>
              ))}
              <label>
                {tr("zl14.profileMenu.timeRange", "Time range")}
                <select value={range} onChange={(event) => setRange(Number(event.target.value))}>
                  {RANGES.map((entry) => (
                    <option key={entry.label} value={entry.ms}>
                      {tr(entry.labelKey, entry.label)}
                    </option>
                  ))}
                </select>
              </label>
              {range ? (
                <span className="browser-workbench-clear-data-note">
                  {tr(
                    "zl14.profileMenu.clearDataRangeNote",
                    "Cookies and site storage are cleared for the sites you visited in this range. Cached files are cleared for all time.",
                  )}
                </span>
              ) : null}
              <div className="browser-workbench-notice-actions">
                <button type="button" onClick={() => setClearing(false)}>
                  {tr("zl14.profileMenu.cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  className="is-primary"
                  onClick={() =>
                    void clearData(
                      (Object.keys(types) as BrowserDataType[]).filter((type) => types[type]),
                      range ? Date.now() - range : undefined,
                    )
                  }
                >
                  {tr("zl14.profileMenu.clearData", "Clear data")}
                </button>
              </div>
            </div>
          ) : (
            <>
              {siteOrigin && workspaceId && (
                <label className="browser-workbench-site-setting">
                  {tr("zl14.profileMenu.notificationsFrom", "Notifications from")}{" "}
                  {new URL(siteOrigin).host}
                  <select
                    value={notifications}
                    onChange={(event) =>
                      updateNotifications(event.target.value as "ask" | "allow" | "block")
                    }
                  >
                    <option value="ask">{tr("zl14.profileMenu.ask", "Ask")}</option>
                    <option value="allow">{tr("zl14.profileMenu.allow", "Allow")}</option>
                    <option value="block">{tr("zl14.profileMenu.block", "Block")}</option>
                  </select>
                </label>
              )}
              <button type="button" role="menuitem" onClick={() => setClearing(true)}>
                {tr("zl14.profileMenu.clearBrowsingData", "Clear browsing data…")}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (
                    window.confirm(
                      tr(
                        "zl14.profileMenu.signOutConfirm",
                        "Sign out of all sites in this workspace's browser?",
                      ),
                    )
                  ) {
                    void clearData(["cookies", "storage"]);
                  }
                }}
              >
                {tr("zl14.profileMenu.signOutOfAllSites", "Sign out of all sites")}
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!/^https?:/i.test(currentUrl)}
                onClick={() => {
                  onOpenExternal(currentUrl);
                  setOpen(false);
                }}
              >
                {tr("zl14.profileMenu.openPageInSystemBrowser", "Open page in system browser")}
              </button>
              {onOpenSettings && (
                <>
                  <div className="browser-workbench-tab-menu-separator" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenSettings();
                      setOpen(false);
                    }}
                  >
                    {tr("zl14.profileMenu.browserSettings", "Browser settings")}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
