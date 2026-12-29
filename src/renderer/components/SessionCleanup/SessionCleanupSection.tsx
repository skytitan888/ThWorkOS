import { useEffect, useState } from "react";
import { tr, useI18n } from "../../i18n";
import {
  SESSION_CLEANUP_DAY_CHOICES,
  type SessionCleanupResult,
  type SessionCleanupSettings,
} from "../../../shared/session-cleanup";
import "./session-cleanup.css";

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** What a cleanup would do, or did. */
export function describeCleanup(result: SessionCleanupResult): string {
  if (result.archived === 0 && result.deleted === 0)
    return result.dryRun
      ? tr("zl7.sessioncleanup.nothingDry", "Nothing to clean up right now.")
      : tr("zl7.sessioncleanup.nothingDone", "Nothing needed cleaning up.");
  const parts: string[] = [];
  if (result.archived > 0)
    parts.push(
      tr(
        result.dryRun ? "zl7.sessioncleanup.archives" : "zl7.sessioncleanup.archived",
        result.dryRun ? "archives {count} {noun}" : "archived {count} {noun}",
        {
          count: result.archived,
          noun: plural(
            result.archived,
            tr("zl7.sessioncleanup.nounSession", "session"),
            tr("zl7.sessioncleanup.nounSessions", "sessions"),
          ),
        },
      ),
    );
  if (result.deleted > 0)
    parts.push(
      tr(
        result.dryRun ? "zl7.sessioncleanup.deletes" : "zl7.sessioncleanup.deleted",
        result.dryRun ? "deletes {count} {noun} for good" : "deleted {count} {noun} for good",
        {
          count: result.deleted,
          noun: plural(
            result.deleted,
            tr("zl7.sessioncleanup.nounArchSession", "archived session"),
            tr("zl7.sessioncleanup.nounArchSessions", "archived sessions"),
          ),
        },
      ),
    );
  const text = parts.join(tr("zl7.sessioncleanup.joinWord", " and "));
  return result.dryRun
    ? tr("zl7.sessioncleanup.thisSentence", "This {text}.", { text })
    : tr("zl7.sessioncleanup.doneSentence", "{text}.", {
        text: `${text[0].toUpperCase()}${text.slice(1)}`,
      });
}

/**
 * Settings > Storage & Data > Storage: archive sessions with no activity for a while, delete sessions archived
 * long ago, and do both now after seeing how many. Pinned and running sessions are never touched.
 */
export function SessionCleanupSection() {
  const [settings, setSettings] = useState<SessionCleanupSettings | null>(null);
  const [preview, setPreview] = useState<SessionCleanupResult | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();
  const available = typeof window.electronAPI?.getSessionCleanupSettings === "function";

  useEffect(() => {
    if (!available) return;
    void Promise.resolve(window.electronAPI.getSessionCleanupSettings())
      .then(setSettings)
      .catch(() =>
        setError(t("zl7.sessioncleanup.readError", "Couldn't read the cleanup settings.")),
      );
  }, [available]);

  if (!available || !settings) return null;

  const save = async (next: SessionCleanupSettings) => {
    setSettings(next);
    setPreview(null);
    setDone(null);
    setError(null);
    try {
      setSettings(await window.electronAPI.saveSessionCleanupSettings(next));
    } catch {
      setError(t("zl7.sessioncleanup.saveError", "Couldn't save the cleanup settings."));
    }
  };

  const run = async (dryRun: boolean) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const result = await window.electronAPI.runSessionCleanup({ ...settings, dryRun });
      if (dryRun) setPreview(result);
      else {
        setPreview(null);
        setDone(describeCleanup(result));
      }
    } catch {
      setError(t("zl7.sessioncleanup.runError", "Couldn't clean up sessions."));
    } finally {
      setBusy(false);
    }
  };

  const nothingChosen = !settings.archiveAfterDays && !settings.deleteArchivedAfterDays;
  const dayOptions = (off: string) => [
    <option key={0} value={0}>
      {off}
    </option>,
    ...SESSION_CLEANUP_DAY_CHOICES.map((days) => (
      <option key={days} value={days}>
        {t("zl7.sessioncleanup.afterDays", "After {days} days", { days })}
      </option>
    )),
  ];

  return (
    <div className="session-cleanup">
      <h3>{t("zl7.sessioncleanup.oldSessions", "Old sessions")}</h3>
      <p className="settings-description">
        {t(
          "zl7.sessioncleanup.desc",
          "Keep the sidebar short. Pinned sessions and sessions that are still working are never archived or deleted. Archived sessions stay in the sidebar's Archived list until they're deleted.",
        )}
      </p>
      <label className="session-cleanup-field">
        <span>{t("zl7.sessioncleanup.archiveLabel", "Archive sessions with no activity")}</span>
        <select
          className="settings-select"
          value={settings.archiveAfterDays}
          onChange={(event) =>
            void save({ ...settings, archiveAfterDays: Number(event.target.value) })
          }
        >
          {dayOptions(t("zl7.sessioncleanup.never", "Never"))}
        </select>
      </label>
      <label className="session-cleanup-field">
        <span>{t("zl7.sessioncleanup.deleteLabel", "Delete archived sessions for good")}</span>
        <select
          className="settings-select"
          value={settings.deleteArchivedAfterDays}
          onChange={(event) =>
            void save({ ...settings, deleteArchivedAfterDays: Number(event.target.value) })
          }
        >
          {dayOptions(t("zl7.sessioncleanup.never", "Never"))}
        </select>
      </label>
      <p className="settings-description">
        {t(
          "zl7.sessioncleanup.runDesc",
          "These run once a day. Deleting starts that many days after you turn it on, and removes the session, its messages and its files for good. Bot conversations and side chats are kept.",
        )}
      </p>
      <div className="session-cleanup-actions">
        <button
          type="button"
          className="button-secondary button-small"
          disabled={busy || nothingChosen}
          onClick={() => void run(true)}
        >
          {t("zl7.sessioncleanup.cleanNow", "Clean up now\u2026")}
        </button>
      </div>
      {preview && (
        <div
          className="session-cleanup-preview"
          role="group"
          aria-label={t("zl7.sessioncleanup.cleanNowAria", "Clean up now")}
        >
          <p>{describeCleanup(preview)}</p>
          {(preview.archived > 0 || preview.deleted > 0) && (
            <div className="session-cleanup-actions">
              <button
                type="button"
                className={`button-small ${preview.deleted > 0 ? "button-danger" : "button-primary"}`}
                disabled={busy}
                onClick={() => void run(false)}
              >
                {preview.deleted > 0
                  ? t("zl7.sessioncleanup.cleanDelete", "Clean up and delete")
                  : t("zl7.sessioncleanup.archiveThem", "Archive them")}
              </button>
              <button
                type="button"
                className="button-small button-secondary"
                disabled={busy}
                onClick={() => setPreview(null)}
              >
                {t("zl7.sessioncleanup.cancel", "Cancel")}
              </button>
            </div>
          )}
        </div>
      )}
      {done && (
        <p className="storage-notice" role="status">
          {done}
        </p>
      )}
      {error && <div className="settings-error">{error}</div>}
    </div>
  );
}
