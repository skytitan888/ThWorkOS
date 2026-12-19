import { KeyRound } from "lucide-react";
import { useState } from "react";
import { readProtectedCredentialTarget } from "../../../shared/protected-credential-card";
import type { InputRequest } from "../../../shared/types";
import { hasHostMethod } from "../../host/browser-capabilities";
import { useI18n } from "../../i18n";

interface ProtectedCredentialCardProps {
  request: InputRequest;
  onDecline: () => void;
}

/**
 * The task card asking the person for a secret (an API key or token) the task needs. The
 * secret goes straight into CoWork's protected vault, limited to the hosts shown; it never
 * travels with the card's answer, so the agent never sees it. The card closes by itself once
 * it is saved, and the task carries on. "Not now" lets the task go on without it.
 */
export function ProtectedCredentialCard({ request, onDecline }: ProtectedCredentialCardProps) {
  const target = readProtectedCredentialTarget(request);
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const canSave = hasHostMethod("fulfillProtectedCredentialRequest");
  const { t } = useI18n();

  if (!target) return null;

  const save = async () => {
    if (!value) return;
    setState("saving");
    setError(null);
    try {
      await window.electronAPI.fulfillProtectedCredentialRequest(target.requestId, value);
      // Drop it from this window as soon as the vault has it.
      setValue("");
      setState("saved");
    } catch (saveError) {
      setState("idle");
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("bots.credential.saveFailed", "The secret couldn't be saved."),
      );
    }
  };

  return (
    <div
      className="input-request-composer-shell"
      role="region"
      aria-label={t("bots.credential.needed", "Secret needed")}
    >
      <div className="input-request-card input-request-card-inline protected-credential-card">
        <div className="input-request-progress">
          <span className="input-request-header">
            <KeyRound size={13} aria-hidden="true" /> {t("bots.credential.secret", "Secret")}
          </span>
        </div>
        <div className="input-request-title">
          {t("bots.credential.addFor", "Add a secret for")}{" "}
          {target.destinations.map((host, index) => (
            <span key={host}>
              {index > 0 ? ", " : ""}
              <code>{host}</code>
            </span>
          ))}
          {t("bots.credential.addForTail", "?")}
        </div>
        <div className="input-request-hint">
          {t(
            "bots.credential.hint",
            "The task calls it “{name}”. Only paste a key that is meant for {sites}: it can't be sent anywhere else. ThWork keeps it in its protected vault and asks you before each use; the agent never sees it. Never paste a secret into the chat.",
            {
              name: target.name,
              sites: target.destinations.length === 1 ? "this site" : "these sites",
            },
          )}
        </div>
        {canSave ? (
          <form
            className="protected-credential-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <input
              type="password"
              className="protected-credential-input"
              aria-label={t("bots.credential.inputAria", "{name} value", { name: target.name })}
              placeholder={t("bots.credential.pastePlaceholder", "Paste the key or token")}
              autoComplete="off"
              spellCheck={false}
              value={value}
              disabled={state !== "idle"}
              onChange={(event) => setValue(event.target.value)}
            />
          </form>
        ) : (
          <div className="input-request-hint">
            {t("bots.credential.desktopOnly", "Add it from the ThWork desktop app.")}
          </div>
        )}
        {error && (
          <div className="input-request-hint protected-credential-error" role="alert">
            {error}
          </div>
        )}
        <div className="input-request-actions">
          <button type="button" className="input-request-dismiss" onClick={onDecline}>
            {t("bots.credential.notNow", "Not now")}
          </button>
          {canSave && (
            <button
              type="button"
              className="input-request-submit"
              disabled={!value || state !== "idle"}
              onClick={() => void save()}
            >
              {state === "saving"
                ? t("art.saving", "Saving…")
                : state === "saved"
                  ? t("art.saved", "Saved")
                  : t("art.save", "Save")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
