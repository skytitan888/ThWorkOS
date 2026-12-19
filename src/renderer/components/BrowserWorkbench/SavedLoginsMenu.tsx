import { Fragment, useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import type {
  BrowserVaultCommand,
  BrowserVaultItem,
  BrowserVaultManagerStatus,
} from "../../../shared/browser-vault";
import { tr } from "../../i18n";

function detectionMessage(error: NonNullable<BrowserVaultManagerStatus["detectionError"]>): string {
  switch (error) {
    case "permission_denied":
      return tr("zl14.savedLogins.permissionDenied", "permission denied");
    case "timed_out":
      return tr("zl14.savedLogins.versionCheckTimedOut", "version check timed out");
    default:
      return tr("zl14.savedLogins.versionCheckFailed", "version check failed");
  }
}

/** 1Password's listing does not advertise whether an item has an authenticator. */
export function savedVerificationCodeCommand(item: BrowserVaultItem): BrowserVaultCommand | null {
  return item.kind === "login" &&
    (item.hasOtp === true || (item.source !== "local" && item.hasOtp !== false))
    ? { action: "enter_code", handle: item.id }
    : null;
}

export function SavedLoginsMenu({
  workspaceId,
  taskId,
  sessionId,
  currentUrl,
  onNotice,
}: {
  workspaceId?: string;
  taskId: string;
  sessionId: string;
  currentUrl: string;
  onNotice: (message: string) => void;
}) {
  const [items, setItems] = useState<BrowserVaultItem[]>([]);
  const [sources, setSources] = useState<BrowserVaultManagerStatus[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setOpen(false);
    setItems([]);
    setSources([]);
  }, [workspaceId, currentUrl, taskId, sessionId]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBusy(true);
    void window.electronAPI
      .browserVaultCommand(taskId, { action: "list", session_id: sessionId })
      .then((result) => {
        if (!cancelled) {
          setItems(Array.isArray(result.items) ? (result.items as BrowserVaultItem[]) : []);
          setSources(
            Array.isArray(result.sources) ? (result.sources as BrowserVaultManagerStatus[]) : [],
          );
        }
      })
      .catch(() => {
        if (!cancelled)
          onNotice(tr("zl14.savedLogins.couldNotLoadSavedItems", "Could not load saved items"));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", close);
    };
  }, [open, taskId, sessionId]);
  if (!workspaceId || !/^https?:/i.test(currentUrl)) return null;
  const run = async (command: BrowserVaultCommand) => {
    setOpen(false);
    try {
      const result = await window.electronAPI.browserVaultCommand(taskId, {
        ...command,
        session_id: sessionId,
      });
      onNotice(
        result.success
          ? command.action === "unlock"
            ? tr("zl14.savedLogins.passwordManagerUnlocked", "Password manager unlocked")
            : command.action === "lock"
              ? tr("zl14.savedLogins.passwordManagerLocked", "Password manager locked")
              : tr("zl14.savedLogins.privateActionComplete", "Private browser action complete")
          : result.error === "user_declined"
            ? tr("zl14.savedLogins.cancelled", "Cancelled")
            : tr(
                "zl14.savedLogins.couldNotCompleteAction",
                "Could not complete private browser action. Check the page and try again.",
              ),
      );
    } catch {
      onNotice(
        tr("zl14.savedLogins.privateActionUnavailable", "Private browser action unavailable"),
      );
    }
  };
  return (
    <div className="browser-workbench-profile-menu" ref={rootRef}>
      <button
        type="button"
        className="browser-workbench-icon-btn"
        title={tr("zl14.savedLogins.passwordsAndAutofill", "Passwords & autofill")}
        aria-label={tr("zl14.savedLogins.passwordsAndAutofill", "Passwords & autofill")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <KeyRound size={16} strokeWidth={2.2} aria-hidden="true" />
      </button>
      {open && (
        <div className="browser-workbench-tab-menu browser-workbench-profile-popover" role="menu">
          <div className="browser-workbench-profile-heading">
            <strong>{tr("zl14.savedLogins.passwordsAndAutofill", "Passwords & autofill")}</strong>
            <span>
              {tr("zl14.savedLogins.privateInputNote", "Private input, bound to this site.")}
            </span>
          </div>
          {busy && (
            <span role="status">
              {tr("zl14.savedLogins.loadingSavedItems", "Loading saved items…")}
            </span>
          )}
          {items.map((item) => {
            const codeCommand = savedVerificationCodeCommand(item);
            return (
              <Fragment key={item.id}>
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy}
                  onClick={() => void run({ action: "fill", handle: item.id })}
                >
                  {item.kind === "login"
                    ? item.username || item.label
                    : item.kind === "payment"
                      ? item.label
                      : tr("zl14.savedLogins.savedAddress", "Saved address")}{" "}
                  · {item.source}
                </button>
                {codeCommand && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={busy}
                    onClick={() => void run(codeCommand)}
                  >
                    {tr("zl14.savedLogins.verificationCodeFor", "Verification code for {name}", {
                      name: item.username || item.label,
                    })}{" "}
                    · {item.source}
                  </button>
                )}
              </Fragment>
            );
          })}
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void run({ action: "save_login" })}
          >
            {tr("zl14.savedLogins.enterLoginPrivately", "Enter login privately")}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void run({ action: "enter_code" })}
          >
            {tr(
              "zl14.savedLogins.enterVerificationCodePrivately",
              "Enter verification code privately",
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void run({ action: "save_item", kind: "address" })}
          >
            {tr("zl14.savedLogins.addAddressForThisSite", "Add address for this site")}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void run({ action: "save_item", kind: "payment" })}
          >
            {tr("zl14.savedLogins.addPaymentCardForThisSite", "Add payment card for this site")}
          </button>
          {sources.map(
            ({ source, detectionError }) =>
              detectionError && (
                <span key={source} role="status">
                  {source === "onepassword" ? "1Password" : "Bitwarden"} CLI:{" "}
                  {detectionMessage(detectionError)}
                </span>
              ),
          )}
          {sources
            .filter((source) => source.installed)
            .map((source) => (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                key={source.source}
                onClick={() =>
                  void run({ action: source.unlocked ? "lock" : "unlock", source: source.source })
                }
              >
                {source.unlocked
                  ? tr("zl14.savedLogins.lock", "Lock")
                  : tr("zl14.savedLogins.unlock", "Unlock")}{" "}
                {source.source === "onepassword" ? "1Password" : "Bitwarden"}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
