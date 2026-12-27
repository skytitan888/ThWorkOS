import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, CheckCircle, XCircle } from "lucide-react";
import { MarkdownTable } from "./MarkdownTable";
import { transformReleaseNotesUrl } from "../utils/release-notes-markdown";
import type { UpdateInfo, UpdatePreferences, UpdateProgress } from "../../shared/types";
import { tr, useI18n } from "../i18n";

interface VersionInfo {
  version: string;
  isDev: boolean;
  isGitRepo: boolean;
  isNpmGlobal: boolean;
  gitBranch?: string;
  gitCommit?: string;
}

function ReleaseNotesLink({ href, children, ...props }: React.ComponentPropsWithoutRef<"a">) {
  if (!href) {
    return <>{children}</>;
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
    </a>
  );
}

/** One line describing when and against what an update answer was checked. */
function describeUpdateCheck(info: UpdateInfo): string {
  const checked = new Date(info.provenance.checkedAt).toLocaleString();
  if (info.provenance.source === "unavailable") {
    const reason = info.provenance.networkError ? ` (${info.provenance.networkError})` : "";
    return tr(
      "zl9.update.couldntVerify",
      "Couldn't verify origin/main at {checked}{reason}. Check your Git connection and try again.",
      { checked, reason },
    );
  }
  if (info.sourceUpdateStatus === "current" || info.sourceUpdateStatus === "new_target") {
    return tr("zl9.update.checkedAgainst", "Checked {checked} against origin/main.", { checked });
  }
  return tr("zl9.update.checkedAt", "Checked {checked}.", { checked });
}

export function UpdateSettings() {
  const { t } = useI18n();
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [preferences, setPreferences] = useState<UpdatePreferences | null>(null);

  useEffect(() => {
    loadVersionInfo();
    window.electronAPI
      .getUpdatePreferences?.()
      .then(setPreferences)
      .catch(() => setPreferences(null));

    // Subscribe to update events
    const unsubProgress = window.electronAPI.onUpdateProgress((prog) => {
      if (prog.phase === "cancelled") {
        setProgress(null);
        setUpdating(false);
        return;
      }
      // The update window can start a download too; reflect it here.
      if (prog.phase === "downloading" || prog.phase === "verifying") setUpdating(true);
      setProgress(prog);
      if (prog.phase === "error") {
        setError(prog.message);
        setUpdating(false);
      }
    });

    const unsubDownloaded = window.electronAPI.onUpdateDownloaded(() => {
      setUpdateReady(true);
      setUpdating(false);
    });

    const unsubError = window.electronAPI.onUpdateError((err) => {
      setError(err.error);
      setUpdating(false);
    });

    return () => {
      unsubProgress();
      unsubDownloaded();
      unsubError();
    };
  }, []);

  const loadVersionInfo = async () => {
    try {
      setLoading(true);
      const info = await window.electronAPI.getAppVersion();
      setVersionInfo(info);
    } catch (err: Any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckForUpdates = async () => {
    try {
      setChecking(true);
      setError(null);
      setUpdateInfo(null);
      const info = await window.electronAPI.checkForUpdates("manual");
      setUpdateInfo(info);
    } catch (err: Any) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (!updateInfo) return;

    try {
      setUpdating(true);
      setError(null);
      await window.electronAPI.downloadUpdate(updateInfo);
    } catch (err: Any) {
      // A cancelled download is not an error; the progress event already reset the view.
      if (!/cancelled/i.test(err?.message ?? "")) setError(err.message);
      setUpdating(false);
    }
  };

  const handleCancelDownload = async () => {
    try {
      await window.electronAPI.cancelUpdate();
    } catch (err: Any) {
      setError(err.message);
    }
  };

  const savePreferences = async (patch: {
    autoDownload?: boolean;
    skippedVersion?: string | null;
  }) => {
    try {
      setPreferences(await window.electronAPI.setUpdatePreferences(patch));
    } catch (err: Any) {
      setError(err.message);
    }
  };

  const packagedBuild = Boolean(versionInfo && !versionInfo.isGitRepo && !versionInfo.isNpmGlobal);

  const handleInstallUpdate = async () => {
    try {
      await window.electronAPI.installUpdate();
    } catch (err: Any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="settings-loading">
        {t("settingsx.update.loading", "Loading version info...")}
      </div>
    );
  }

  return (
    <div className="update-settings">
      <div className="settings-section">
        <h3>{t("settingsx.update.about", "About ThWork OS")}</h3>
        <p className="settings-description">
          {t(
            "settingsx.update.aboutDesc",
            "ThWork OS is the free, open-source AI super app for real work. Its multi-provider agent harness keeps tools, skills, memory, agents, approvals, artifacts, and workflows in one workspace while you use supported accounts, APIs, gateways, cloud credentials, or local models.",
          )}
        </p>
        <p className="settings-description">
          {t(
            "settingsx.update.license",
            "ThWork OS is MIT-licensed and does not require a subscription. Model eligibility, limits, and usage charges remain with each provider.",
          )}
        </p>
        <div className="update-actions">
          <a
            className="button-secondary"
            href="https://github.com/CoWork-OS/CoWork-OS"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("zl9.update.viewSource", "View source")}
          </a>
          <a
            className="button-secondary"
            href="https://github.com/CoWork-OS/CoWork-OS/tree/main/docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("zl9.update.readDocs", "Read documentation")}
          </a>
          <a
            className="button-secondary"
            href="https://github.com/CoWork-OS/CoWork-OS/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("zl9.update.mitLicense", "MIT license")}
          </a>
        </div>
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.update.currentVersion", "Current Version")}</h3>
        <div className="version-info">
          <div className="version-number">
            v{versionInfo?.version || t("zl9.update.unknown", "Unknown")}
          </div>
          {versionInfo?.isDev && (
            <span className="version-badge dev">{t("zl9.update.devMode", "Development Mode")}</span>
          )}
          {versionInfo?.isNpmGlobal && (
            <span className="version-badge npm">
              {t("zl9.update.npmInstalled", "Installed via npm")}
            </span>
          )}
          {versionInfo?.isGitRepo && (
            <div className="git-info">
              <span className="git-branch">{versionInfo.gitBranch}</span>
              {versionInfo.gitCommit && (
                <span className="git-commit">@ {versionInfo.gitCommit}</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="settings-section">
        <h3>{t("settingsx.update.check", "Check for Updates")}</h3>
        <p className="settings-description">
          {versionInfo?.isNpmGlobal
            ? t("settingsx.update.npmNote", "Updates will be installed via npm.")
            : versionInfo?.isGitRepo
              ? t(
                  "settingsx.update.gitNote",
                  "Updates will be pulled from GitHub and rebuilt automatically.",
                )
              : t(
                  "settingsx.update.autoNote",
                  "Updates will be downloaded and installed automatically.",
                )}
        </p>

        <div className="update-actions">
          <button
            className="button-primary"
            onClick={handleCheckForUpdates}
            disabled={checking || updating}
          >
            {checking
              ? t("settingsx.update.checking", "Checking...")
              : t("settingsx.update.checkBtn", "Check for Updates")}
          </button>
        </div>

        {updateInfo && (
          <div className={`update-status ${updateInfo.available ? "available" : "up-to-date"}`}>
            {updateInfo.available ? (
              <>
                <div className="update-header">
                  <Download size={20} strokeWidth={2} />
                  <span>{t("zl9.update.availableTitle", "Update Available!")}</span>
                </div>
                <div className="update-versions">
                  <span className="current">
                    {t("zl9.update.current", "Current: {version}", {
                      version: updateInfo.currentVersion,
                    })}
                  </span>
                  <span className="arrow">→</span>
                  <span className="latest">
                    {t("zl9.update.latest", "Latest: {version}", {
                      version: updateInfo.latestVersion,
                    })}
                  </span>
                </div>
                {updateInfo.supported === false && (
                  <div className="update-error" role="alert">
                    <XCircle size={16} strokeWidth={2} />
                    <div>
                      <strong>
                        {t("zl9.update.requiresSystem", "This update requires {label}.", {
                          label:
                            updateInfo.minimumSystemLabel ||
                            t("zl9.update.newerMacOS", "a newer macOS"),
                        })}
                      </strong>
                      <div>{updateInfo.unsupportedReason}</div>
                      {updateInfo.recoveryCommand && (
                        <div className="manual-update-commands">
                          <code>{updateInfo.recoveryCommand}</code>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {updateInfo.publishedAt && (
                  <div className="update-date">
                    {t("zl9.update.released", "Released: {date}", {
                      date: new Date(updateInfo.publishedAt).toLocaleDateString(),
                    })}
                  </div>
                )}
                {updateInfo.releaseNotes && (
                  <div className="release-notes">
                    <h4>{t("zl9.update.releaseNotes", "Release Notes")}</h4>
                    <div className="release-notes-content markdown-content">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        urlTransform={(url) => transformReleaseNotesUrl(url, updateInfo.releaseUrl)}
                        components={{ a: ReleaseNotesLink, table: MarkdownTable }}
                      >
                        {updateInfo.releaseNotes}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
                {updateInfo.releaseUrl && (
                  <a
                    href={updateInfo.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="release-link"
                  >
                    {t("zl9.update.viewOnGitHub", "View on GitHub →")}
                  </a>
                )}
                <div className="update-mode">
                  {t("zl9.update.updateMethod", "Update method:")}{" "}
                  <strong>
                    {updateInfo.updateMode === "npm"
                      ? t("zl9.update.methodNpm", "npm update")
                      : updateInfo.updateMode === "git"
                        ? t("zl9.update.methodGit", "Git Pull + Rebuild")
                        : t("zl9.update.methodAuto", "Auto-download")}
                  </strong>
                </div>
              </>
            ) : updateInfo.provenance.source === "unavailable" ? (
              <div className="update-header">
                <XCircle size={20} strokeWidth={2} />
                <span>{t("zl9.update.cantConfirm", "Could not confirm you're up to date.")}</span>
              </div>
            ) : updateInfo.provenance.source === "no_release" ? (
              <div className="update-header up-to-date">
                <CheckCircle size={20} strokeWidth={2} />
                <span>{t("zl9.update.noRelease", "No published release found.")}</span>
              </div>
            ) : (
              <div className="update-header up-to-date">
                <CheckCircle size={20} strokeWidth={2} />
                <span>{t("zl9.update.upToDate", "You're up to date!")}</span>
              </div>
            )}
            <div className="update-date">{describeUpdateCheck(updateInfo)}</div>
          </div>
        )}

        {progress && (
          <div className="update-progress">
            <div className="progress-message">{progress.message}</div>
            {progress.percent !== undefined && (
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
              </div>
            )}
            {updating && packagedBuild && progress.phase === "downloading" && (
              <button className="button-secondary" onClick={handleCancelDownload}>
                {t("settingsx.update.cancel", "Cancel")}
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="update-error">
            <XCircle size={16} strokeWidth={2} />
            {error}
          </div>
        )}

        {updateInfo?.available && updateInfo.supported !== false && !updating && !updateReady && (
          <button
            className="button-primary update-button"
            onClick={handleDownloadUpdate}
            disabled={updating}
          >
            {versionInfo?.isNpmGlobal
              ? t("settingsx.update.npmNow", "Update Now (npm install)")
              : versionInfo?.isGitRepo
                ? t("settingsx.update.gitNow", "Update Now (Git Pull + Rebuild)")
                : t("settingsx.update.download", "Download & Install Update")}
          </button>
        )}

        {updateReady && updateInfo?.supported !== false && (
          <button className="button-primary update-button restart" onClick={handleInstallUpdate}>
            {t("settingsx.update.restart", "Restart to Apply Update")}
          </button>
        )}
      </div>

      {packagedBuild && preferences && (
        <div className="settings-section">
          <h3>{t("settingsx.update.automatic", "Automatic Updates")}</h3>
          <div className="settings-field">
            <div className="settings-checkbox-label">
              <span>{t("zl9.update.autoDownload", "Automatically download updates")}</span>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={preferences.autoDownload}
                  onChange={(e) => void savePreferences({ autoDownload: e.target.checked })}
                />
                <span className="toggle-slider" />
              </label>
            </div>
            <p className="settings-hint">
              {t(
                "zl9.update.autoDownloadHint",
                "New versions download and are verified in the background. You choose when to relaunch.",
              )}
            </p>
          </div>
          {preferences.skippedVersion && (
            <div className="settings-field">
              <div className="settings-checkbox-label">
                <span>
                  {t("zl9.update.skippingVersion", "Skipping version {version}", {
                    version: preferences.skippedVersion,
                  })}
                </span>
                <button
                  className="button-secondary"
                  onClick={() => void savePreferences({ skippedVersion: null })}
                >
                  {t("settingsx.update.stopSkipping", "Stop skipping")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="settings-section">
        <h3>{t("settingsx.update.manual", "Manual Update")}</h3>
        <p className="settings-description">
          {t("zl9.update.manualA", "You can also manually update by running")}{" "}
          {versionInfo?.isNpmGlobal
            ? t("zl9.update.thisCommand", "this command")
            : t("zl9.update.theseCommands", "these commands")}{" "}
          {t("zl9.update.inTerminal", "in the terminal:")}
        </p>
        <div className="manual-update-commands">
          {versionInfo?.isNpmGlobal ? (
            <code>npm update -g cowork-os</code>
          ) : (
            <code>
              git fetch origin{"\n"}
              git pull origin main{"\n"}
              npm install{"\n"}
              npm run build
            </code>
          )}
        </div>
        <p className="settings-hint">
          {t("zl9.update.restartHint", "After updating, restart the application to apply changes.")}
        </p>
      </div>
    </div>
  );
}
