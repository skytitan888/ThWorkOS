import { Plug } from "lucide-react";
import { useCallback, useState } from "react";
import {
  isNativeConnectIntegrationId,
  readConnectorConnectTarget,
} from "../../../shared/connector-connect";
import type { InputRequest } from "../../../shared/types";
import { useI18n } from "../../i18n";
import { hasHostMethod } from "../../host/browser-capabilities";

interface ConnectorConnectCardProps {
  request: InputRequest;
  onDecline: () => void;
  onOpenSettings?: () => void;
}

/**
 * The task card asking the person to sign in to an integration the task needs. Signing in
 * happens on the integration's own page; the card closes by itself once the integration is
 * connected, and the task carries on. There is no "continue" button: only the connection
 * itself answers the card. "Not now" lets the task go on without it.
 */
export function ConnectorConnectCard({
  request,
  onDecline,
  onOpenSettings,
}: ConnectorConnectCardProps) {
  const { t } = useI18n();
  const target = readConnectorConnectTarget(request);
  const [state, setState] = useState<"idle" | "signing_in" | "cancelled" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const native = target?.kind === "native" && isNativeConnectIntegrationId(target.serverId);
  const canSignInHere =
    !native && target?.signIn === "oauth" && hasHostMethod("authorizeMCPServer");
  // A built-in integration signs in on its own page in Settings > Integrations.
  const openIntegrationSettings = useCallback(() => {
    if (!native || !target) return;
    window.dispatchEvent(
      new CustomEvent("open-settings", {
        detail: { tab: "connectors", connector: target.serverId },
      }),
    );
  }, [native, target]);
  const openSettings = native ? openIntegrationSettings : onOpenSettings;

  const signIn = useCallback(async () => {
    if (!target) return;
    setState("signing_in");
    setError(null);
    try {
      const result = await window.electronAPI.authorizeMCPServer(target.serverId);
      // When it worked, the server reconnects and the card closes; nothing to do here.
      if (result?.status === "cancelled") setState("cancelled");
    } catch (signInError) {
      setState("error");
      setError(
        signInError instanceof Error
          ? signInError.message
          : t("zl8.connectorconnect.signInNotFinished", "The sign-in did not finish."),
      );
    }
  }, [target]);

  if (!target) return null;
  const question =
    request.questions.find((entry) => entry.id === "connector_connect")?.question ??
    t("zl8.connectorconnect.signInTo", "Sign in to {name} to continue.", {
      name: target.serverName,
    });

  return (
    <div
      className="input-request-composer-shell"
      role="region"
      aria-label={t("zl8.connectorconnect.aria", "Sign-in needed")}
    >
      <div className="input-request-card input-request-card-inline connector-connect-card">
        <div className="input-request-progress">
          <span className="input-request-header">
            <Plug size={13} aria-hidden="true" /> {t("zl8.connectorconnect.connect", "Connect")}
          </span>
        </div>
        <div className="input-request-title">{question}</div>
        <div className="input-request-hint">
          {state === "signing_in"
            ? t(
                "zl8.connectorconnect.finishSignIn",
                "Finish signing in in your browser. The task continues as soon as it is connected.",
              )
            : state === "cancelled"
              ? t("zl8.connectorconnect.cancelled", "The sign-in was cancelled. You can try again.")
              : canSignInHere
                ? t(
                    "zl8.connectorconnect.signOnOwn",
                    "Sign in on {name}'s own page. CoWork never sees your password.",
                    { name: target.serverName },
                  )
                : native
                  ? t(
                      "zl8.connectorconnect.reconnectIntegrations",
                      "Reconnect {name} in Settings > Integrations. The task continues as soon as it is connected.",
                      { name: target.serverName },
                    )
                  : t(
                      "zl8.connectorconnect.reconnectMcp",
                      "Reconnect {name} in Settings > MCP Servers. The task continues as soon as it is connected.",
                      { name: target.serverName },
                    )}
        </div>
        {error && (
          <div className="input-request-hint connector-connect-error" role="alert">
            {error}
          </div>
        )}
        <div className="input-request-actions">
          <button type="button" className="input-request-dismiss" onClick={onDecline}>
            {t("zl8.connectorconnect.notNow", "Not now")}
          </button>
          {openSettings && (
            <button
              type="button"
              className={canSignInHere ? "input-request-dismiss" : "input-request-submit"}
              onClick={openSettings}
            >
              {t("zl8.connectorconnect.openSettings", "Open settings")}
            </button>
          )}
          {canSignInHere && (
            <button
              type="button"
              className="input-request-submit"
              disabled={state === "signing_in"}
              onClick={() => void signIn()}
            >
              {state === "signing_in"
                ? t("zl8.connectorconnect.signingIn", "Signing in…")
                : t("zl8.connectorconnect.signIn", "Sign in")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
