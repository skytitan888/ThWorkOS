import type { BrowserCookieJarListing, BrowserVaultItem } from "../../shared/browser-vault";
import { useCallback, useEffect, useState } from "react";
import { Cookie, KeyRound, Trash2 } from "lucide-react";
import { useI18n } from "../i18n";
import type { BrowserImportableBrowser, BrowserImportPrepareResult } from "../../electron/preload";

type Staged = Extract<BrowserImportPrepareResult, { success: true }>;

/**
 * Settings > Browser: bring cookies and saved logins in from another browser or a CSV file,
 * and cookies from a cookies.txt file (saved encrypted for Camofox, the in-app browser, or both).
 */
export function BrowserImportPanel({
  workspaceId,
  onNotice,
}: {
  workspaceId: string;
  onNotice: (message: string) => void;
}) {
  const { t } = useI18n();
  const [browsers, setBrowsers] = useState<BrowserImportableBrowser[]>([]);
  const [canStore, setCanStore] = useState(true);
  const [browserId, setBrowserId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [cookies, setCookies] = useState(true);
  const [passwords, setPasswords] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [staged, setStaged] = useState<Staged | null>(null);
  const [fileToken, setFileToken] = useState("");
  const [fileHoldsCookies, setFileHoldsCookies] = useState(false);
  const [logins, setLogins] = useState<BrowserVaultItem[]>([]);
  const [jars, setJars] = useState<BrowserCookieJarListing[]>([]);
  const [saveJar, setSaveJar] = useState(true);
  const [applyJar, setApplyJar] = useState(false);

  const api = window.electronAPI;
  const selected = browsers.find((browser) => browser.id === browserId);

  const loadLogins = useCallback(async () => {
    if (!workspaceId) return;
    const result = await api.listBrowserLogins?.({ workspaceId });
    setLogins(
      result?.items ??
        (result?.logins ?? []).map((login) => ({
          ...login,
          kind: "login",
          label: login.username,
          allowedOrigins: [login.origin],
          source: "local",
        })),
    );
    setJars(result?.cookieJars ?? []);
  }, [api, workspaceId]);

  useEffect(() => {
    let live = true;
    void api.browserImportDetect?.().then((result) => {
      if (!live || !result) return;
      setBrowsers(result.browsers);
      setCanStore(result.canStorePasswords);
      const first = result.browsers[0];
      if (first) {
        setBrowserId(first.id);
        setProfileId(first.profiles[0]?.id ?? "");
      }
    });
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(() => {
    void loadLogins();
  }, [loadLogins]);

  // A prepared import is abandoned when this panel goes away.
  useEffect(() => {
    return () => {
      if (staged) void api.browserImportCancel?.({ token: staged.token });
    };
  }, [api, staged]);

  const prepare = async (request: Parameters<typeof api.browserImportPrepare>[0]) => {
    setBusy(true);
    setError("");
    try {
      const result = await api.browserImportPrepare(request);
      if (result.success) {
        setStaged(result);
      } else if (result.code !== "cancelled") {
        setError(result.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!staged) return;
    setBusy(true);
    setError("");
    const token = staged.token;
    const cookiesFile = staged.kind === "cookies_txt";
    try {
      const result = await api.browserImportCommit({
        workspaceId,
        token,
        cookies: cookies || staged.logins === 0,
        passwords: passwords || staged.cookies === 0,
        ...(cookiesFile ? { saveToVault: saveJar && canStore, applyToBrowser: applyJar } : {}),
      });
      setStaged(null);
      if (!result.success) {
        if (result.code !== "cancelled") setError(result.error);
        return;
      }
      if (cookiesFile) {
        onNotice(
          [
            result.cookiesSaved > 0
              ? t("zl8.browserimport.savedForCamofox", "Saved {count} cookies for Camofox", {
                  count: result.cookiesSaved,
                })
              : "",
            result.cookies > 0
              ? t(
                  "zl8.browserimport.addedToBrowser",
                  "Added {count} cookies to the in-app browser",
                  {
                    count: result.cookies,
                  },
                )
              : "",
          ]
            .filter(Boolean)
            .join(". ") || t("zl8.browserimport.noCookies", "No cookies were imported"),
        );
      } else {
        const parts = [
          result.logins + result.loginsUpdated > 0
            ? t("zl8.browserimport.savedLogins", "{count} saved logins", {
                count: result.logins + result.loginsUpdated,
              })
            : "",
          result.cookies > 0
            ? t("zl8.browserimport.cookcount", "{count} cookies", { count: result.cookies })
            : "",
        ].filter(Boolean);
        onNotice(
          t("zl8.browserimport.imported", "Imported {parts}", {
            parts:
              parts.join(t("zl8.browserimport.joinAnd", " and ")) ||
              t("zl8.browserimport.nothing", "nothing"),
          }),
        );
      }
      void loadLogins();
      if (result.canDeleteFile) {
        setFileToken(token);
        setFileHoldsCookies(cookiesFile);
      }
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    if (staged) void api.browserImportCancel?.({ token: staged.token });
    setStaged(null);
  };

  return (
    <div className="settings-field">
      <label>{t("zl8.browserimport.title", "Import from another browser")}</label>
      <p className="settings-description">
        {t(
          "zl8.browserimport.description",
          "Bring in cookies (to stay signed in) and saved logins. Passwords are encrypted with this Mac's secure storage, can't be viewed or exported from here, and are only filled into the exact site they belong to when you choose.",
        )}
      </p>

      {!staged && (
        <>
          {browsers.length > 0 && (
            <div className="browser-settings-row">
              <select
                aria-label={t("zl8.browserimport.browserAria", "Browser")}
                value={browserId}
                onChange={(event) => {
                  const next = browsers.find((browser) => browser.id === event.target.value);
                  setBrowserId(event.target.value);
                  setProfileId(next?.profiles[0]?.id ?? "");
                }}
              >
                {browsers.map((browser) => (
                  <option key={browser.id} value={browser.id}>
                    {browser.name}
                  </option>
                ))}
              </select>
              {selected && selected.profiles.length > 1 && (
                <select
                  aria-label={t("zl8.browserimport.profileAria", "Profile")}
                  value={profileId}
                  onChange={(event) => setProfileId(event.target.value)}
                >
                  {selected.profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {browsers.length > 0 && (
            <div className="browser-settings-row">
              <label>
                <input
                  type="checkbox"
                  checked={cookies}
                  onChange={(event) => setCookies(event.target.checked)}
                />{" "}
                {t("zl8.browserimport.cookiesLabel", "Cookies")}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={passwords && canStore && selected?.kind !== "firefox"}
                  disabled={!canStore || selected?.kind === "firefox"}
                  onChange={(event) => setPasswords(event.target.checked)}
                />{" "}
                {t("zl8.browserimport.savedLoginsLabel", "Saved logins")}
              </label>
              <button
                type="button"
                className="settings-button small"
                disabled={busy || !workspaceId || !selected || (!cookies && !passwords)}
                onClick={() =>
                  void prepare({
                    workspaceId,
                    kind: "browser",
                    browserId,
                    profileId,
                    cookies,
                    passwords: passwords && canStore && selected?.kind !== "firefox",
                  })
                }
              >
                {busy
                  ? t("zl8.browserimport.reading", "Reading…")
                  : t("zl8.browserimport.review", "Review import")}
              </button>
            </div>
          )}
          {browsers.length === 0 && (
            <p className="settings-description">
              {t("zl8.browserimport.noBrowsers", "No other supported browsers were found.")}
            </p>
          )}
          <div className="browser-settings-row">
            <button
              type="button"
              className="settings-button small"
              disabled={busy || !workspaceId || !canStore}
              onClick={() => void prepare({ workspaceId, kind: "csv" })}
            >
              {t("zl8.browserimport.importCsv", "Import passwords from a CSV file…")}
            </button>
            <button
              type="button"
              className="settings-button small"
              disabled={busy || !workspaceId}
              onClick={() => {
                setSaveJar(true);
                setApplyJar(false);
                void prepare({ workspaceId, kind: "cookies_txt" });
              }}
            >
              {t("zl8.browserimport.importCookiesTxt", "Import cookies.txt…")}
            </button>
          </div>
          {!canStore && (
            <p className="settings-description">
              {t(
                "zl8.browserimport.loginsUnavailable",
                "Saved logins are unavailable because this Mac's secure storage can't be used.",
              )}
            </p>
          )}
          {selected?.kind === "firefox" && (
            <p className="settings-description">
              {t(
                "zl8.browserimport.firefoxNote",
                "Firefox passwords can't be read directly: export them to a CSV file in Firefox and import that.",
              )}
            </p>
          )}
        </>
      )}

      {staged && (
        <div className="browser-import-review">
          <p>
            {t("zl8.browserimport.ready", "Ready to import from {source}:", {
              source: staged.source,
            })}{" "}
            {staged.logins > 0 &&
              t("zl8.browserimport.reviewLogins", "{count} saved logins", {
                count: staged.logins,
              })}
            {staged.logins > 0 && staged.cookies > 0 && t("zl8.browserimport.and", " and ")}
            {staged.cookies > 0 &&
              t("zl8.browserimport.reviewCookies", "{count} cookies", { count: staged.cookies })}
            .
          </p>
          {staged.sampleSites.length > 0 && (
            <p className="settings-description">
              {t("zl8.browserimport.including", "Including {sites}", {
                sites: staged.sampleSites.join(", "),
              })}
              {staged.logins + staged.cookies > staged.sampleSites.length
                ? t("zl8.browserimport.andMore", " and more")
                : ""}
              .
            </p>
          )}
          {staged.kind === "cookies_txt" && (
            <div className="browser-settings-row">
              <label>
                <input
                  type="checkbox"
                  checked={saveJar && canStore}
                  disabled={!canStore}
                  onChange={(event) => setSaveJar(event.target.checked)}
                />{" "}
                {t("zl8.browserimport.saveEncrypted", "Save encrypted for Camofox")}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={applyJar}
                  onChange={(event) => setApplyJar(event.target.checked)}
                />{" "}
                {t("zl8.browserimport.signInBrowser", "Also sign in the in-app browser")}
              </label>
            </div>
          )}
          <div className="browser-settings-row">
            <button
              type="button"
              className="settings-button small"
              disabled={
                busy || (staged.kind === "cookies_txt" && !(saveJar && canStore) && !applyJar)
              }
              onClick={() => void commit()}
            >
              {t("zl8.browserimport.import", "Import")}
            </button>
            <button type="button" className="settings-button small" onClick={cancel}>
              {t("zl8.browserimport.cancel", "Cancel")}
            </button>
          </div>
        </div>
      )}

      {fileToken && (
        <div className="browser-import-review">
          <p>
            {t(
              "zl8.browserimport.fileStill",
              "The {kind} file is still on your Mac in plain text.",
              {
                kind: fileHoldsCookies
                  ? t("zl8.browserimport.cookiesWord", "cookies")
                  : t("zl8.browserimport.passwordWord", "password"),
              },
            )}
          </p>
          <div className="browser-settings-row">
            <button
              type="button"
              className="settings-button small"
              onClick={() =>
                void api.browserImportDeleteFile?.({ token: fileToken }).then((result) => {
                  setFileToken("");
                  if (result?.deleted)
                    onNotice(
                      fileHoldsCookies
                        ? t("zl8.browserimport.cookiesDeleted", "Cookies file deleted")
                        : t("zl8.browserimport.passwordDeleted", "Password file deleted"),
                    );
                })
              }
            >
              {t("zl8.browserimport.deleteFile", "Delete the file…")}
            </button>
            <button
              type="button"
              className="settings-button small"
              onClick={() => setFileToken("")}
            >
              {t("zl8.browserimport.keep", "Keep it")}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="settings-description" role="alert">
          {error}
        </p>
      )}

      {logins.length > 0 && (
        <div className="browser-saved-logins">
          <label>
            {t("zl8.browserimport.savedPasswords", "Saved passwords & autofill ({count})", {
              count: logins.length,
            })}
          </label>
          <ul className="browser-settings-list">
            {logins.slice(0, 200).map((login) => (
              <li key={login.id}>
                <KeyRound size={13} aria-hidden="true" />
                <span>
                  {new URL(login.origin).host}
                  {login.kind !== "login"
                    ? ` · ${
                        login.kind === "payment"
                          ? t("zl8.browserimport.paymentCard", "Payment card")
                          : t("zl8.browserimport.address", "Address")
                      }`
                    : login.username
                      ? ` · ${login.username}`
                      : ""}
                </span>
                <button
                  type="button"
                  aria-label={t(
                    "zl8.browserimport.removeLoginAria",
                    "Remove saved {kind} for {origin}",
                    {
                      kind: login.kind,
                      origin: login.origin,
                    },
                  )}
                  onClick={() =>
                    void api.removeBrowserLogin?.({ workspaceId, id: login.id }).then(loadLogins)
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {jars.length > 0 && (
        <div className="browser-saved-logins">
          <label>
            {t("zl8.browserimport.savedCookies", "Saved cookies for Camofox ({count})", {
              count: jars.length,
            })}
          </label>
          <ul className="browser-settings-list">
            {jars.map((jar) => (
              <li key={jar.id}>
                <Cookie size={13} aria-hidden="true" />
                <span className="browser-settings-list-main">
                  <strong>{jar.label}</strong>
                  <span>
                    {t("zl8.browserimport.jarCookies", " · {count} cookies", {
                      count: jar.cookies,
                    })}{" "}
                    {jar.sites.slice(0, 3).join(", ")}
                    {jar.sites.length > 3 ? t("zl8.browserimport.jarMore", " and more") : ""} ·{" "}
                    {new Date(jar.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={t(
                    "zl8.browserimport.removeJarAria",
                    "Remove saved cookies from {label}",
                    {
                      label: jar.label,
                    },
                  )}
                  onClick={() =>
                    void api.removeBrowserCookieJar?.({ workspaceId, id: jar.id }).then(loadLogins)
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {logins.length + jars.length > 0 && (
        <div className="browser-saved-logins">
          <button
            type="button"
            className="settings-button small"
            onClick={() => void api.clearBrowserLogins?.({ workspaceId }).then(loadLogins)}
          >
            {t("zl8.browserimport.removeItems", "Remove all saved items…")}
          </button>
        </div>
      )}
    </div>
  );
}
