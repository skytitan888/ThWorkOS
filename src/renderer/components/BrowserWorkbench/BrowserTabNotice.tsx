import { AlertTriangle, ExternalLink, RotateCw, ShieldOff, Unplug } from "lucide-react";
import type { BrowserTab } from "./browser-tabs-model";
import { tr, useI18n } from "../../i18n";

type BrowserTabNoticeProps = {
  tab: BrowserTab;
  onRetry: () => void;
  onReloadCrashed: () => void;
  onGoBack: () => void;
  onOpenExternal: (url: string) => void;
  onOpenAccessSettings?: () => void;
};

function policyDetail(detail: string): string | undefined {
  switch (detail) {
    case "profile_domain_denied":
      return tr(
        "zl8.browsertabnotice.profileDomainDenied",
        "This task's access profile blocks this domain.",
      );
    case "profile_domain_not_allowed":
      return tr(
        "zl8.browsertabnotice.profileDomainNotAllowed",
        "This task's access profile only allows specific domains, and this is not one of them.",
      );
    case "profile_network_disabled":
      return tr(
        "zl8.browsertabnotice.profileNetworkDisabled",
        "Network access is turned off in this task's access profile.",
      );
    case "workspace_network_disabled":
      return tr(
        "zl8.browsertabnotice.workspaceNetworkDisabled",
        "This workspace does not have network permission.",
      );
    case "blocked_domain":
      return tr(
        "zl8.browsertabnotice.blockedDomain",
        "Your administrator's network policy blocks this domain.",
      );
    case "domain_not_in_admin_allowlist":
      return tr(
        "zl8.browsertabnotice.adminAllowlist",
        "Your administrator's network policy only allows listed domains.",
      );
    case "admin_default_deny":
      return tr(
        "zl8.browsertabnotice.adminDefaultDeny",
        "Your administrator's network policy blocks sites by default.",
      );
    case "internal_address_blocked":
      return tr(
        "zl8.browsertabnotice.internalAddress",
        "Private and internal network addresses are blocked.",
      );
    case "legacy_guardrail_domain_denied":
      return tr(
        "zl8.browsertabnotice.guardrailDomain",
        "The guardrail domain list blocks this site.",
      );
    default:
      return undefined;
  }
}

function describeBrowserBlock(
  reason: string,
  detail?: string,
): {
  title: string;
  body: string;
} {
  if (reason === "local_preview") {
    return {
      title: tr("zl8.browsertabnotice.localTitle", "Local page not opened"),
      body: tr(
        "zl8.browsertabnotice.localBody",
        "Local dev servers and files open only when you or a preview start them. Allow it to load this page in this session.",
      ),
    };
  }
  if (reason === "scheme") {
    return {
      title: tr("zl8.browsertabnotice.schemeTitle", "This link can't open here"),
      body: detail
        ? tr(
            "zl8.browsertabnotice.schemeDetail",
            'The in-app browser opens web pages only, not "{protocol}:" links.',
            {
              protocol: detail,
            },
          )
        : tr("zl8.browsertabnotice.schemeBody", "The in-app browser opens web pages only."),
    };
  }
  return {
    title: tr("zl8.browsertabnotice.blockedTitle", "Blocked by access settings"),
    body:
      policyDetail(detail ?? "") ||
      tr("zl8.browsertabnotice.taskBlocked", "The task's access settings block this site."),
  };
}

function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Blocked, failed and crashed pages, shown inside the tab instead of a silent no-op. */
export function BrowserTabNotice({
  tab,
  onRetry,
  onReloadCrashed,
  onGoBack,
  onOpenExternal,
  onOpenAccessSettings,
}: BrowserTabNoticeProps) {
  const { t } = useI18n();
  if (tab.crashed) {
    return (
      <div className="browser-workbench-notice" role="alert">
        <div className="browser-workbench-notice-card">
          <Unplug className="browser-workbench-notice-icon" size={22} aria-hidden="true" />
          <h3>
            {tab.crashed === "clean-exit"
              ? t("zl8.browsertabnotice.pageClosed", "This page closed")
              : t("zl8.browsertabnotice.pageCrashed", "This page crashed")}
          </h3>
          <p>
            {t(
              "zl8.browsertabnotice.crashBody",
              "The page's process stopped ({crashed}). Reload to open it again.",
              {
                crashed: tab.crashed,
              },
            )}
          </p>
          <div className="browser-workbench-notice-actions">
            <button type="button" className="is-primary" onClick={onReloadCrashed}>
              <RotateCw size={14} aria-hidden="true" />
              {t("zl8.browsertabnotice.reload", "Reload")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (tab.blocked) {
    const { title, body } = describeBrowserBlock(tab.blocked.reason, tab.blocked.detail);
    const blockedUrl = tab.blocked.url;
    return (
      <div className="browser-workbench-notice" role="alert">
        <div className="browser-workbench-notice-card">
          <ShieldOff className="browser-workbench-notice-icon" size={22} aria-hidden="true" />
          <h3>{title}</h3>
          <p>{body}</p>
          <code className="browser-workbench-notice-url" title={blockedUrl}>
            {blockedUrl}
          </code>
          <div className="browser-workbench-notice-actions">
            {tab.blocked.reason === "local_preview" && (
              <button type="button" className="is-primary" onClick={onRetry}>
                {t("zl8.browsertabnotice.allowAndOpen", "Allow and open")}
              </button>
            )}
            {tab.canGoBack && (
              <button type="button" onClick={onGoBack}>
                {t("zl8.browsertabnotice.goBack", "Go back")}
              </button>
            )}
            {tab.blocked.reason === "policy" && onOpenAccessSettings && (
              <button type="button" onClick={onOpenAccessSettings}>
                {t("zl8.browsertabnotice.accessSettings", "Access settings")}
              </button>
            )}
            {isWebUrl(blockedUrl) && tab.blocked.reason !== "local_preview" && (
              <button type="button" onClick={() => onOpenExternal(blockedUrl)}>
                <ExternalLink size={14} aria-hidden="true" />
                {t("zl8.browsertabnotice.openInBrowser", "Open in browser")}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (tab.loadError) {
    const failedUrl = tab.loadError.url;
    return (
      <div className="browser-workbench-notice" role="alert">
        <div className="browser-workbench-notice-card">
          <AlertTriangle className="browser-workbench-notice-icon" size={22} aria-hidden="true" />
          <h3>{t("zl8.browsertabnotice.loadFailed", "This page couldn't load")}</h3>
          <p>{tab.loadError.description}</p>
          <code className="browser-workbench-notice-url" title={failedUrl}>
            {failedUrl}
          </code>
          <div className="browser-workbench-notice-actions">
            <button type="button" className="is-primary" onClick={onRetry}>
              <RotateCw size={14} aria-hidden="true" />
              {t("zl8.browsertabnotice.tryAgain", "Try again")}
            </button>
            {tab.canGoBack && (
              <button type="button" onClick={onGoBack}>
                {t("zl8.browsertabnotice.goBack2", "Go back")}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
