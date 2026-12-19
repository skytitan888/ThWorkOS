import { useState } from "react";
import { X } from "lucide-react";
import {
  AGENT_SITE_CAPABILITIES,
  normalizeAgentSite,
  type AgentSiteCapability,
  type AgentSiteRule,
  type BrowserAgentPermission,
} from "../../../shared/browser-settings";
import { tr, useI18n } from "../../i18n";
import "./agent-site-rules.css";

function capabilityLabel(capability: AgentSiteCapability): string {
  switch (capability) {
    case "browse":
      return tr("zl8.sitesrules.browse", "Browse");
    case "act":
      return tr("zl8.sitesrules.act", "Act");
    case "download":
      return tr("zl8.sitesrules.download", "Download");
    case "upload":
      return tr("zl8.sitesrules.upload", "Upload");
  }
}

const CHOICES: Array<{ value: BrowserAgentPermission | "" }> = [
  { value: "" },
  { value: "allow" },
  { value: "ask" },
  { value: "block" },
];

function choiceLabel(value: BrowserAgentPermission | ""): string {
  switch (value) {
    case "":
      return tr("zl8.sitesrules.default", "Default");
    case "allow":
      return tr("zl8.sitesrules.allow", "Allow");
    case "ask":
      return tr("zl8.sitesrules.ask", "Ask");
    case "block":
      return tr("zl8.sitesrules.block", "Block");
  }
}

/** The next rules after setting one capability of one site ("" goes back to the default). */
export function withSitePermission(
  rules: readonly AgentSiteRule[],
  site: string,
  capability: AgentSiteCapability,
  permission: BrowserAgentPermission | "",
): AgentSiteRule[] {
  return rules.map((rule) => {
    if (rule.site !== site) return rule;
    const next: AgentSiteRule = { ...rule };
    if (permission) next[capability] = permission;
    else delete next[capability];
    return next;
  });
}

/**
 * Settings > Browser: what CoWork may do on each website when it drives the browser. Browse
 * opens and reads pages, Act clicks, types and submits, Download and Upload move files.
 */
export function AgentSiteRulesEditor({
  rules,
  onChange,
}: {
  rules: readonly AgentSiteRule[];
  onChange: (rules: AgentSiteRule[]) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const site = normalizeAgentSite(draft);
    if (!site) {
      setError(t("zl8.sitesrules.enterSite", "Enter a website such as example.com."));
      return;
    }
    setError(null);
    setDraft("");
    if (rules.some((rule) => rule.site === site)) return;
    onChange([...rules, { site, act: "ask" }]);
  };

  return (
    <div className="agent-sites">
      <div className="agent-sites-header">
        <span className="settings-label agent-sites-title">
          {t("zl8.sitesrules.title", "What CoWork may do on each site")}
        </span>
        <p className="settings-description">
          {t(
            "zl8.sitesrules.description",
            "Browse opens and reads pages; Act clicks, types and submits; Download and Upload move files. A site covers its subdomains. Default means browse and act are allowed and downloads and uploads follow the settings above. Block refuses without asking.",
          )}
        </p>
      </div>
      {rules.length > 0 && (
        <table className="agent-sites-table">
          <thead>
            <tr>
              <th scope="col">{t("zl8.sitesrules.site", "Site")}</th>
              {AGENT_SITE_CAPABILITIES.map((capability) => (
                <th key={capability} scope="col">
                  {capabilityLabel(capability)}
                </th>
              ))}
              <th scope="col">
                <span className="agent-sites-sr">{t("zl8.sitesrules.removeSr", "Remove")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.site}>
                <td className="agent-sites-site">{rule.site}</td>
                {AGENT_SITE_CAPABILITIES.map((capability) => (
                  <td key={capability}>
                    <select
                      className="settings-select agent-sites-select"
                      aria-label={t("zl8.sitesrules.capOnSite", "{capability} on {site}", {
                        capability: capabilityLabel(capability),
                        site: rule.site,
                      })}
                      value={rule[capability] ?? ""}
                      onChange={(event) =>
                        onChange(
                          withSitePermission(
                            rules,
                            rule.site,
                            capability,
                            event.target.value as BrowserAgentPermission | "",
                          ),
                        )
                      }
                    >
                      {CHOICES.map((choice) => (
                        <option key={choice.value} value={choice.value}>
                          {choiceLabel(choice.value)}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="agent-sites-remove"
                    aria-label={t("zl8.sitesrules.removeAria", "Remove {site}", {
                      site: rule.site,
                    })}
                    onClick={() => onChange(rules.filter((item) => item.site !== rule.site))}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="agent-sites-add"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          type="text"
          className="settings-input agent-sites-input"
          aria-label={t("zl8.sitesrules.websiteAria", "Website")}
          placeholder="example.com"
          value={draft}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="button-small button-secondary">
          {t("zl8.sitesrules.addSite", "Add site")}
        </button>
      </form>
      {error && (
        <p className="agent-sites-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
