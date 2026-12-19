import { tr } from "../i18n";

export type AddToolsRouteAvailability = {
  kind: "available" | "read_only" | "unavailable";
  message: string;
  action: string;
};

export function getAddToolsRouteAvailability(
  tab: string,
  isBrowserHost: boolean,
  hasMethods: (...methods: string[]) => boolean,
): AddToolsRouteAvailability {
  if (!isBrowserHost) {
    return { kind: "available", message: "", action: tr("zl14.addTools.openSetup", "Open setup") };
  }

  switch (tab) {
    case "customize":
      return hasMethods("listPluginPacks", "searchPackRegistry")
        ? {
            kind: "read_only",
            message: hasMethods("togglePluginPack", "togglePluginPackSkill")
              ? tr(
                  "zl14.addTools.customizeReadOnlyToggle",
                  "View and enable installed packs and skills here. Installing or importing packs requires the desktop app.",
                )
              : tr(
                  "zl14.addTools.customizeReadOnlyBrowse",
                  "View installed packs and browse the catalog here. Installing or changing packs requires the desktop app.",
                ),
            action: tr("zl14.addTools.viewPacks", "View packs"),
          }
        : {
            kind: "unavailable",
            message: tr(
              "zl14.addTools.featurePackUnavailable",
              "Feature Pack details are unavailable on this browser host.",
            ),
            action: tr("zl14.addTools.unavailableHere", "Unavailable here"),
          };
    case "skills":
      return hasMethods(
        "listSkills",
        "getSkill",
        "getSkillStatus",
        "listQuarantinedImports",
        "searchSkillRegistry",
        "searchClawHubSkills",
      )
        ? {
            kind: "read_only",
            message: tr(
              "zl14.addTools.skillsReadOnly",
              "Browse skills and check requirements here. Install, import, or remove skills in the desktop app.",
            ),
            action: tr("zl14.addTools.browseSkills", "Browse skills"),
          }
        : {
            kind: "unavailable",
            message: tr(
              "zl14.addTools.skillBrowsingUnavailable",
              "Skill browsing is unavailable on this browser host.",
            ),
            action: tr("zl14.addTools.unavailableHere", "Unavailable here"),
          };
    case "integrations":
      return hasMethods("getConnectorSettings")
        ? {
            kind: "read_only",
            message: tr(
              "zl14.addTools.connectorsReadOnly",
              "Connector setup and account changes are available in the desktop app.",
            ),
            action: tr("zl14.addTools.viewConnectors", "View connectors"),
          }
        : {
            kind: "unavailable",
            message: tr(
              "zl14.addTools.connectorSetupUnavailable",
              "Connector and native integration setup is unavailable on this browser host.",
            ),
            action: tr("zl14.addTools.unavailableHere", "Unavailable here"),
          };
    case "mcp":
      return hasMethods(
        "getMCPSettings",
        "saveMCPSettings",
        "getMCPStatus",
        "addMCPServer",
        "updateMCPServer",
        "removeMCPServer",
        "connectMCPServer",
        "disconnectMCPServer",
        "getMCPServerStatus",
        "getMCPServerTools",
        "getMCPAllTools",
        "testMCPServer",
        "fetchMCPRegistry",
        "searchMCPRegistry",
        "previewMCPServerInstall",
        "installMCPServer",
        "uninstallMCPServer",
        "checkMCPUpdates",
        "previewMCPServerUpdate",
        "updateMCPServerFromRegistry",
      )
        ? { kind: "available", message: "", action: tr("zl14.addTools.openSetup", "Open setup") }
        : {
            kind: "unavailable",
            message: tr(
              "zl14.addTools.mcpUnavailable",
              "MCP server management is unavailable on this browser host.",
            ),
            action: tr("zl14.addTools.unavailableHere", "Unavailable here"),
          };
    case "tools":
      return hasMethods("getBuiltinToolsSettings", "saveBuiltinToolsSettings")
        ? { kind: "available", message: "", action: tr("zl14.addTools.openSetup", "Open setup") }
        : {
            kind: "unavailable",
            message: tr(
              "zl14.addTools.builtinToolsUnavailable",
              "Built-in tool settings are unavailable on this browser host.",
            ),
            action: tr("zl14.addTools.unavailableHere", "Unavailable here"),
          };
    default:
      return {
        kind: "unavailable",
        message: tr(
          "zl14.addTools.channelSettingsDesktop",
          "Channel and system settings are available in the desktop app.",
        ),
        action: tr("zl14.addTools.desktopSetupRequired", "Desktop setup required"),
      };
  }
}
