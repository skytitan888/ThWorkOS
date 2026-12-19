import { useCallback, useEffect, useState } from "react";
import type {
  BusinessAgentProtocolPreference,
  PactBusinessView,
  PactGrantView,
  PactIdentityDeployment,
  PactIdentitySettings,
  PactProviderConfig,
  PactSettings as PactSettingsValue,
  PactStatusView,
} from "../../shared/pact";
import { tr, useI18n } from "../i18n";

const PREFERENCE_LABELS: Record<BusinessAgentProtocolPreference, string> = {
  "prefer-pact": "Prefer PACT when a business supports it",
  "require-pact": "Only use PACT for business interactions",
  disabled: "Do not use PACT",
};

const DEPLOYMENT_LABELS: Record<PactIdentityDeployment, string> = {
  none: "Not set up",
  managed: "CoWork-managed signer",
  self_hosted: "Self-hosted signer",
  development: "Development signer (local testing only)",
};

const UNAVAILABLE_LABELS: Record<string, string> = {
  disabled_by_admin: "Turned off by your administrator",
  disabled_by_env: "Turned off for support (COWORK_PACT_DISABLED)",
  disabled_in_settings: "Turned off",
  identity_not_configured: "Identity is not set up",
  identity_unavailable: "Identity is unavailable",
};

function formatDate(value?: number): string {
  return value ? new Date(value).toLocaleString() : tr("zl5.pact.unknownDate", "unknown");
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A grant counts as connected only while it is active and its lifetime has not run out. */
export function isPactGrantConnected(grant: PactGrantView, now: number = Date.now()): boolean {
  return grant.state === "active" && (!grant.grantExpiresAt || grant.grantExpiresAt > now);
}

/**
 * The identity update for "Save identity". The form has no auth-mode control, so the saved
 * mode is kept; settings replace `identity` as a whole, and dropping it would reset the signer.
 */
export function buildPactIdentityUpdate(input: {
  deployment: PactIdentityDeployment;
  issuer: string;
  signerUrl: string;
  current: PactIdentitySettings;
}): PactIdentitySettings {
  return {
    deployment: input.deployment,
    ...(input.issuer.trim() ? { issuer: input.issuer.trim() } : {}),
    ...(input.signerUrl.trim() ? { signerUrl: input.signerUrl.trim() } : {}),
    authMode: input.current.authMode ?? "credential",
  };
}

function PactStatus({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`pact-settings-status ${ok ? "is-ok" : "is-off"}`}>
      <span className="pact-settings-status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function PactSettingsLoadFailure({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="pact-settings pact-settings-failure" role="alert">
      <p className="settings-error">
        {t("zl5.pact.loadFailed", "Could not load PACT settings: {message}", { message })}
      </p>
      <button type="button" className="pact-settings-button" onClick={onRetry}>
        {t("zl5.pact.retry", "Retry")}
      </button>
    </div>
  );
}

/**
 * Settings for PACT business agents: the protocol preference, the personal-agent identity
 * (signer), the providers CoWork is registered with, and the businesses the user connected,
 * with local Disconnect. PACT 1.0 has no revocation endpoint, so Disconnect is local only.
 */
export function PactSettings() {
  const [settings, setSettings] = useState<PactSettingsValue | null>(null);
  const { t } = useI18n();
  const [status, setStatus] = useState<PactStatusView | null>(null);
  const [grants, setGrants] = useState<PactGrantView[]>([]);
  const [businesses, setBusinesses] = useState<PactBusinessView[]>([]);
  const [issuer, setIssuer] = useState("");
  const [signerUrl, setSignerUrl] = useState("");
  const [deployment, setDeployment] = useState<PactIdentityDeployment>("none");
  const [credential, setCredential] = useState("");
  const [providerOrigin, setProviderOrigin] = useState("");
  const [providerAudience, setProviderAudience] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [nextSettings, nextStatus, nextGrants, nextBusinesses] = await Promise.all([
      window.electronAPI.getPactSettings(),
      window.electronAPI.getPactStatus(),
      window.electronAPI.listPactGrants(),
      window.electronAPI.listPactBusinesses(),
    ]);
    setSettings(nextSettings);
    setStatus(nextStatus);
    setGrants(nextGrants);
    setBusinesses(nextBusinesses);
    setDeployment(nextSettings.identity.deployment);
    setIssuer(nextSettings.identity.issuer ?? "");
    setSignerUrl(nextSettings.identity.signerUrl ?? "");
  }, []);

  const initialLoad = useCallback(() => {
    setLoadError(null);
    load().catch((error) => setLoadError(errorText(error)));
  }, [load]);

  useEffect(() => {
    initialLoad();
  }, [initialLoad]);

  const run = async (label: string, action: () => Promise<unknown>, success?: string) => {
    setBusy(label);
    setMessage(null);
    try {
      await action();
      await load();
      if (success) setMessage({ ok: true, text: success });
    } catch (error) {
      setMessage({ ok: false, text: errorText(error) });
    } finally {
      setBusy(null);
    }
  };

  if (!settings || !status) {
    if (loadError) return <PactSettingsLoadFailure message={loadError} onRetry={initialLoad} />;
    return (
      <div className="pact-settings pact-settings-loading">
        {t("zl5.pact.loading", "Loading PACT settings...")}
      </div>
    );
  }

  const providers: PactProviderConfig[] = settings.providers;
  const now = Date.now();
  const activeGrants = grants.filter((grant) => isPactGrantConnected(grant, now));

  const statusLabel = status.available
    ? t("zl5.pact.available", "Available")
    : t(
        `zl5.pact.unavail.${status.unavailableReason ?? ""}`,
        UNAVAILABLE_LABELS[status.unavailableReason ?? ""] ??
          t("zl5.pact.unavailable", "Unavailable"),
      );

  return (
    <div className="pact-settings">
      <p className="pact-settings-intro">
        {t(
          "zl5.pact.intro",
          "Lets CoWork talk to a business's own agent for you, with your identity and, when the business offers it, only the account permissions you approve on the business's own sign-in page. CoWork never sees your password and asks before sending anything that changes your account.",
        )}
      </p>
      <div className="pact-settings-summary">
        <PactStatus ok={status.available} label={statusLabel} />
        <span className="pact-settings-muted">
          {t(
            "zl5.pact.permissionsPending",
            "{grants} connected permission(s) · {pending} pending sign-in(s)",
            { grants: status.activeGrants, pending: status.pendingAuthorizations },
          )}
        </span>
      </div>

      <section className="pact-settings-section">
        <div className="pact-settings-row">
          <div className="pact-settings-row-text">
            <div className="pact-settings-row-title">
              {t("zl5.pact.usePact", "Use PACT for business interactions")}
            </div>
            <div className="pact-settings-hint">
              {t(
                "zl5.pact.usePactHint",
                "Talk to a business's agent when the business offers one.",
              )}
            </div>
          </div>
          <label className="settings-toggle">
            <input
              type="checkbox"
              aria-label={t("zl5.pact.usePact", "Use PACT for business interactions")}
              checked={settings.enabled}
              disabled={busy !== null}
              onChange={(event) =>
                void run("enabled", () =>
                  window.electronAPI.updatePactSettings({ enabled: event.target.checked }),
                )
              }
            />
            <span className="toggle-slider" />
          </label>
        </div>
        <div className="pact-settings-field">
          <label htmlFor="pact-preference">{t("zl5.pact.preference", "Preference")}</label>
          <select
            id="pact-preference"
            className="settings-input"
            value={settings.preference ?? "disabled"}
            disabled={busy !== null || !settings.enabled}
            onChange={(event) =>
              void run("preference", () =>
                window.electronAPI.updatePactSettings({
                  preference: event.target.value as BusinessAgentProtocolPreference,
                }),
              )
            }
          >
            {(Object.keys(PREFERENCE_LABELS) as BusinessAgentProtocolPreference[]).map((value) => (
              <option key={value} value={value}>
                {t(`zl5.pact.pref.${value}`, PREFERENCE_LABELS[value])}
              </option>
            ))}
          </select>
          <div className="pact-settings-hint">
            {t(
              "zl5.pact.preferenceHint",
              "A preference never grants permission: every request is still checked, approved and consented to.",
            )}
          </div>
        </div>
      </section>

      <section className="pact-settings-section">
        <div className="pact-settings-section-header">
          <h4>{t("zl5.pact.identity", "Identity")}</h4>
          <PactStatus
            ok={status.identity.ready}
            label={
              status.identity.ready
                ? t("zl5.pact.ready", "Ready")
                : t("zl5.pact.notReady", "Not ready")
            }
          />
        </div>
        <div className="pact-settings-hint pact-settings-section-note">
          {t(
            `zl5.pact.dep.${status.identity.deployment}`,
            DEPLOYMENT_LABELS[status.identity.deployment],
          )}
          {status.identity.reason && !status.identity.ready ? ` · ${status.identity.reason}` : ""}
        </div>
        <div className="pact-settings-field">
          <label htmlFor="pact-signer">{t("zl5.pact.signer", "Signer")}</label>
          <select
            id="pact-signer"
            className="settings-input"
            value={deployment}
            onChange={(event) => setDeployment(event.target.value as PactIdentityDeployment)}
          >
            {(["none", "managed", "self_hosted", "development"] as PactIdentityDeployment[]).map(
              (value) => (
                <option key={value} value={value}>
                  {t(`zl5.pact.dep.${value}`, DEPLOYMENT_LABELS[value])}
                </option>
              ),
            )}
          </select>
        </div>
        {deployment !== "none" && (
          <>
            <div className="pact-settings-field">
              <label htmlFor="pact-issuer">{t("zl5.pact.issuerUrl", "Issuer URL")}</label>
              <input
                id="pact-issuer"
                className="settings-input"
                value={issuer}
                placeholder="https://pa.example.com"
                onChange={(event) => setIssuer(event.target.value)}
              />
              <div className="pact-settings-hint">
                {t(
                  "zl5.pact.issuerHint",
                  "The issuer must serve its public keys at /.well-known/jwks.json.",
                )}
              </div>
            </div>
            {deployment !== "development" && (
              <>
                <div className="pact-settings-field">
                  <label htmlFor="pact-signer-url">{t("zl5.pact.signerUrl", "Signer URL")}</label>
                  <input
                    id="pact-signer-url"
                    className="settings-input"
                    value={signerUrl}
                    placeholder="https://signer.example.com"
                    onChange={(event) => setSignerUrl(event.target.value)}
                  />
                </div>
                <div className="pact-settings-field">
                  <label htmlFor="pact-signer-credential">
                    {t("zl5.pact.signerCredential", "Signer credential")}
                  </label>
                  <input
                    id="pact-signer-credential"
                    className="settings-input"
                    type="password"
                    value={credential}
                    placeholder={t(
                      "zl5.pact.credentialPlaceholder",
                      "Stored encrypted; leave empty to keep the current one",
                    )}
                    onChange={(event) => setCredential(event.target.value)}
                  />
                </div>
              </>
            )}
          </>
        )}
        <div className="pact-settings-actions">
          <button
            type="button"
            className="pact-settings-button pact-settings-button-primary"
            disabled={busy !== null}
            onClick={() =>
              void run(
                "identity",
                async () => {
                  await window.electronAPI.updatePactSettings({
                    identity: buildPactIdentityUpdate({
                      deployment,
                      issuer,
                      signerUrl,
                      current: settings.identity,
                    }),
                  });
                  if (credential.trim()) {
                    await window.electronAPI.setPactSignerCredential({
                      credential: credential.trim(),
                    });
                    setCredential("");
                  }
                },
                t("zl5.pact.identitySaved", "Identity settings saved."),
              )
            }
          >
            {t("zl5.pact.saveIdentity", "Save identity")}
          </button>
        </div>
      </section>

      <section className="pact-settings-section">
        <div className="pact-settings-section-header">
          <h4>{t("zl5.pact.providers", "Providers")}</h4>
        </div>
        <div className="pact-settings-hint pact-settings-section-note">
          {t(
            "zl5.pact.providersHint",
            "A provider assigns CoWork an audience when it registers CoWork's issuer. Add the audience it gave you; a business card can never supply it.",
          )}
        </div>
        {status.providers.length === 0 ? (
          <div className="pact-settings-empty">
            {t("zl5.pact.noProviders", "No providers yet.")}
          </div>
        ) : (
          <ul className="pact-settings-list">
            {status.providers.map((provider) => (
              <li key={provider.origin} className="pact-settings-list-row">
                <div className="pact-settings-row-text">
                  <div className="pact-settings-mono">{provider.origin}</div>
                  {provider.reason && !provider.ready && (
                    <div className="pact-settings-hint">{provider.reason}</div>
                  )}
                </div>
                <PactStatus
                  ok={provider.ready}
                  label={
                    provider.ready
                      ? t("zl5.pact.ready", "Ready")
                      : t("zl5.pact.notReady", "Not ready")
                  }
                />
                {providers.some((entry) => entry.origin === provider.origin) && (
                  <button
                    type="button"
                    className="pact-settings-button"
                    disabled={busy !== null}
                    onClick={() =>
                      void run("provider-remove", () =>
                        window.electronAPI.updatePactSettings({
                          providers: providers.filter((entry) => entry.origin !== provider.origin),
                        }),
                      )
                    }
                  >
                    {t("zl5.pact.remove", "Remove")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="pact-settings-inline-form">
          <div className="pact-settings-field">
            <label htmlFor="pact-provider-origin">
              {t("zl5.pact.providerOrigin", "Provider origin")}
            </label>
            <input
              id="pact-provider-origin"
              className="settings-input"
              value={providerOrigin}
              placeholder="https://provider.example.com"
              onChange={(event) => setProviderOrigin(event.target.value)}
            />
          </div>
          <div className="pact-settings-field">
            <label htmlFor="pact-provider-audience">
              {t("zl5.pact.assignedAudience", "Assigned audience")}
            </label>
            <input
              id="pact-provider-audience"
              className="settings-input"
              value={providerAudience}
              onChange={(event) => setProviderAudience(event.target.value)}
            />
          </div>
        </div>
        <div className="pact-settings-actions">
          <button
            type="button"
            className="pact-settings-button"
            disabled={busy !== null || !providerOrigin.trim() || !providerAudience.trim()}
            onClick={() =>
              void run(
                "provider-add",
                async () => {
                  await window.electronAPI.updatePactSettings({
                    providers: [
                      ...providers.filter((entry) => entry.origin !== providerOrigin.trim()),
                      { origin: providerOrigin.trim(), audience: providerAudience.trim() },
                    ],
                  });
                  setProviderOrigin("");
                  setProviderAudience("");
                },
                t("zl5.pact.providerSaved", "Provider saved."),
              )
            }
          >
            {t("zl5.pact.addProvider", "Add provider")}
          </button>
        </div>
      </section>

      <section className="pact-settings-section">
        <div className="pact-settings-section-header">
          <h4>{t("zl5.pact.connectedBusinesses", "Connected businesses")}</h4>
        </div>
        {activeGrants.length === 0 ? (
          <div className="pact-settings-empty">
            {t(
              "zl5.pact.noBusinesses",
              "No business permissions yet. CoWork asks you to sign in with a business the first time a request needs access to your account there.",
            )}
          </div>
        ) : (
          <ul className="pact-settings-list">
            {activeGrants.map((grant) => (
              <li key={grant.id} className="pact-settings-list-row pact-settings-grant">
                <div className="pact-settings-row-text">
                  <div className="pact-settings-row-title">{grant.businessName}</div>
                  <div className="pact-settings-hint">
                    {t("zl5.pact.connectedDate", "Connected {date}", {
                      date: formatDate(grant.createdAt),
                    })}
                    {grant.grantExpiresAt
                      ? ` ${t("zl5.pact.expiresDate", "expires {date}", { date: formatDate(grant.grantExpiresAt) })}`
                      : ""}
                  </div>
                  <ul className="pact-authorization-scopes">
                    {grant.scopes.map((scope) => (
                      <li key={scope.id}>
                        <span className="pact-authorization-scope-description">
                          {scope.description}
                        </span>
                        <span className="pact-authorization-scope-id">{scope.id}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  className="pact-settings-button pact-settings-button-danger"
                  disabled={busy !== null}
                  onClick={() => {
                    if (
                      !confirm(
                        t(
                          "zl5.pact.disconnectConfirm",
                          "Disconnect {name}? CoWork deletes its stored permission now. The business is not notified; to revoke it there, use the business's own account settings.",
                          { name: grant.businessName },
                        ),
                      )
                    )
                      return;
                    void run(
                      `disconnect-${grant.id}`,
                      () => window.electronAPI.disconnectPactGrant({ id: grant.id }),
                      t("zl5.pact.disconnected", "Disconnected locally."),
                    );
                  }}
                >
                  {t("zl5.pact.disconnect", "Disconnect")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {businesses.length > 0 && (
          <div className="pact-settings-hint pact-settings-known">
            {t("zl5.pact.knownBusinesses", "Known businesses: {names}", {
              names: businesses
                .map(
                  (business) => `${business.displayName} (${new URL(business.cardUrl).hostname})`,
                )
                .join(", "),
            })}
          </div>
        )}
      </section>

      {message && (
        <div
          className={`pact-settings-message ${message.ok ? "is-success" : "is-error"}`}
          role="status"
        >
          {message.text}
        </div>
      )}
    </div>
  );
}
