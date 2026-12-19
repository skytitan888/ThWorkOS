import { useEffect, useState } from "react";
import { Check, ChevronDown, Copy, UserPlus, Users } from "lucide-react";
import type { SessionHumanRole, SessionShareSnapshot, Task } from "../../shared/types";
import { hasSharedSessionActivity } from "../utils/session-sidebar-visibility";
import { hasHostMethod } from "../host/browser-capabilities";
import { tr, useI18n } from "../i18n";

interface SessionMembersCardProps {
  task?: Task;
  refreshKey?: string | number;
}

const INVITE_ROLES: Array<Exclude<SessionHumanRole, "owner">> = [
  "contributor",
  "reviewer",
  "viewer",
];

function roleLabel(role: SessionHumanRole): string {
  switch (role) {
    case "owner":
      return tr("zl6.sessionMembers.roleOwner", "Owner");
    case "contributor":
      return tr("zl6.sessionMembers.roleContributor", "Contributor");
    case "reviewer":
      return tr("zl6.sessionMembers.roleReviewer", "Reviewer");
    case "viewer":
      return tr("zl6.sessionMembers.roleViewer", "Viewer");
    default:
      return (role as string).charAt(0).toUpperCase() + (role as string).slice(1);
  }
}

function presenceLabel(lastSeenAt: number | undefined, isViewer: boolean): string {
  // The person looking at this card is here, however long ago they last acted in the
  // session: presence is only touched by recorded actions, so the owner read "Away".
  if (isViewer) return tr("zl6.sessionMembers.presenceActive", "Active now");
  if (!lastSeenAt) return tr("zl6.sessionMembers.presenceNotSeen", "Not seen yet");
  return Date.now() - lastSeenAt < 2 * 60 * 1000
    ? tr("zl6.sessionMembers.presenceActive", "Active now")
    : tr("zl6.sessionMembers.presenceAway", "Away");
}

export function SessionMembersCard({ task, refreshKey }: SessionMembersCardProps) {
  if (!task?.id || !hasHostMethod("getSessionMembers")) return null;
  return <SessionMembers key={task.id} taskId={task.id} refreshKey={refreshKey} />;
}

function SessionMembers({ taskId, refreshKey }: { taskId: string; refreshKey?: string | number }) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<SessionShareSnapshot>();
  const [inviteRole, setInviteRole] = useState<Exclude<SessionHumanRole, "owner">>("reviewer");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteTokenInput, setInviteTokenInput] = useState("");
  const [displayName, setDisplayName] = useState(
    t("zl6.sessionMembers.participant", "Session participant"),
  );
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<boolean>();
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void window.electronAPI
      .getSessionMembers({ taskId })
      .then((next) => {
        if (!cancelled) {
          setSnapshot(next);
          setHasLoaded(true);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : t("zl6.sessionMembers.loadFailed", "Unable to load members."),
          );
          setHasLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [taskId, refreshKey]);

  if (!hasLoaded) return null;

  const sharedSessionActive = snapshot ? hasSharedSessionActivity(snapshot) : false;

  if (snapshot && !(expanded ?? sharedSessionActive)) {
    return (
      <button
        type="button"
        className="session-members-card-trigger"
        onClick={() => setExpanded(true)}
        aria-expanded={false}
      >
        <Users size={13} aria-hidden="true" />
        <span>
          {sharedSessionActive
            ? t("zl6.sessionMembers.sharedSession", "Shared session")
            : t("zl6.sessionMembers.shareSession", "Share session")}
        </span>
        <ChevronDown size={12} aria-hidden="true" />
      </button>
    );
  }

  const acceptInvite = async () => {
    if (!inviteTokenInput.trim() || !displayName.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await window.electronAPI.acceptSessionInvite({
        token: inviteTokenInput.trim(),
        displayName: displayName.trim(),
      });
      setInviteTokenInput("");
      setSnapshot(
        await window.electronAPI.getSessionMembers({ contextId: result.member.contextId }),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("zl6.sessionMembers.acceptFailed", "Unable to accept invite."),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!snapshot) {
    return (
      <section
        className="session-members-card"
        aria-label={t("zl6.sessionMembers.joinShared", "Join shared session")}
      >
        <div className="session-members-card-header">
          <span className="session-members-card-label">
            <Users size={13} aria-hidden="true" />
            {t("zl6.sessionMembers.joinShared", "Join shared session")}
          </span>
        </div>
        <p className="session-members-card-help">
          {t(
            "zl6.sessionMembers.joinHelp",
            "Paste a local invite token to join this session. Your access is limited by the invited role.",
          )}
        </p>
        <div className="session-members-card-join">
          <input
            aria-label={t("zl6.sessionMembers.inviteTokenAria", "Invite token")}
            placeholder={t("zl6.sessionMembers.pasteInviteToken", "Paste invite token")}
            value={inviteTokenInput}
            onChange={(event) => setInviteTokenInput(event.target.value)}
            disabled={busy}
          />
          <input
            aria-label={t("zl6.sessionMembers.displayNameAria", "Display name")}
            placeholder={t("zl6.sessionMembers.yourDisplayName", "Your display name")}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            disabled={busy}
          />
          <button
            type="button"
            onClick={() => void acceptInvite()}
            disabled={busy || !inviteTokenInput.trim() || !displayName.trim()}
          >
            {busy
              ? t("zl6.sessionMembers.joining", "Joining…")
              : t("zl6.sessionMembers.joinSession", "Join session")}
          </button>
        </div>
        {error ? (
          <div className="session-members-card-error" role="alert">
            {error}
          </div>
        ) : null}
      </section>
    );
  }

  const createInvite = async () => {
    if (snapshot.actor.role !== "owner" || busy) return;
    setBusy(true);
    setError(null);
    setInviteToken(null);
    setCopied(false);
    try {
      const result = await window.electronAPI.createSessionInvite({
        contextId: snapshot.contextId,
        role: inviteRole,
      });
      setInviteToken(result.token);
      setSnapshot(await window.electronAPI.getSessionMembers({ contextId: snapshot.contextId }));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("zl6.sessionMembers.createFailed", "Unable to create invite."),
      );
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!inviteToken) return;
    try {
      await navigator.clipboard.writeText(inviteToken);
      setCopied(true);
    } catch {
      setError(
        t("zl6.sessionMembers.copyFailed", "Copy failed. Select the token and copy it manually."),
      );
    }
  };

  const revokeMember = async (memberId: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await window.electronAPI.updateSessionMember({
        contextId: snapshot.contextId,
        memberId,
        revoke: true,
      });
      setSnapshot(await window.electronAPI.getSessionMembers({ contextId: snapshot.contextId }));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("zl6.sessionMembers.revokeFailed", "Unable to revoke member."),
      );
    } finally {
      setBusy(false);
    }
  };

  const activeMemberCount = snapshot.members.filter((member) => member.status === "active").length;

  return (
    <section
      className="session-members-card"
      aria-label={t("zl6.sessionMembers.sectionMembers", "Session members")}
    >
      <div className="session-members-card-header">
        <button
          type="button"
          className="session-members-card-toggle"
          onClick={() => setExpanded(false)}
          aria-expanded={true}
        >
          <Users size={13} aria-hidden="true" />
          {t("zl6.sessionMembers.sharedSession", "Shared session")}
        </button>
        <span className="session-members-card-count">
          {activeMemberCount}{" "}
          {t(
            activeMemberCount === 1
              ? "zl6.sessionMembers.memberOne"
              : "zl6.sessionMembers.memberMany",
            activeMemberCount === 1 ? "member" : "members",
          )}
        </span>
      </div>
      <div className="session-members-card-list">
        {snapshot.members.map((member) => (
          <div className="session-member-row" key={member.id}>
            <span className={`session-member-dot ${member.status}`} aria-hidden="true" />
            <span className="session-member-name">{member.displayName}</span>
            <span className="session-member-role">{roleLabel(member.role)}</span>
            <span className="session-member-presence">
              {presenceLabel(member.lastSeenAt, member.id === snapshot.actor.id)}
            </span>
            {snapshot.actor.role === "owner" &&
            member.id !== snapshot.actor.id &&
            member.status === "active" ? (
              <button
                type="button"
                className="session-member-revoke"
                onClick={() => void revokeMember(member.id)}
                disabled={busy}
              >
                {t("zl6.sessionMembers.revoke", "Revoke")}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {snapshot.actor.role === "owner" ? (
        <div className="session-members-card-actions">
          <select
            aria-label={t("zl6.sessionMembers.inviteRoleAria", "Invite role")}
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
            disabled={busy}
          >
            {INVITE_ROLES.map((role) => (
              <option key={role} value={role}>
                {roleLabel(role)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void createInvite()} disabled={busy}>
            <UserPlus size={12} aria-hidden="true" />
            {busy
              ? t("zl6.sessionMembers.creating", "Creating…")
              : t("zl6.sessionMembers.createInvite", "Create local invite")}
          </button>
        </div>
      ) : null}
      {inviteToken ? (
        <div className="session-invite-token">
          <div>
            <strong>{t("zl6.sessionMembers.tokenTitle", "Local-only invite token")}</strong>
            <span>
              {t(
                "zl6.sessionMembers.tokenNote",
                "Usable only in this CoWork installation. It expires in 24 hours.",
              )}
            </span>
          </div>
          <code>{inviteToken}</code>
          <button
            type="button"
            onClick={() => void copyInvite()}
            aria-label={t("zl6.sessionMembers.copyTokenAria", "Copy invite token")}
          >
            {copied ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="session-members-card-error" role="alert">
          {error}
        </div>
      ) : null}
    </section>
  );
}
