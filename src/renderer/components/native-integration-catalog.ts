import { tr } from "../i18n";

/** Native integration setup entry points shown in Connectors. */
export const NATIVE_INTEGRATIONS = [
  {
    key: "notion",
    name: "Notion",
    nameKey: "",
    description: "Search and create content on your Notion pages.",
    descriptionKey: "zl14.catalog.notionDescription",
  },
  {
    key: "sharepoint",
    name: "SharePoint",
    nameKey: "",
    description: "Get in-depth answers from your SharePoint content.",
    descriptionKey: "zl14.catalog.sharepointDescription",
  },
  {
    key: "onedrive",
    name: "OneDrive",
    nameKey: "",
    description: "Get in-depth answers from your OneDrive content.",
    descriptionKey: "zl14.catalog.onedriveDescription",
  },
  {
    key: "googleworkspace",
    name: "Gmail",
    nameKey: "",
    description: "Connect Gmail for inbox search, thread reading, drafts, sending, and labels.",
    descriptionKey: "zl14.catalog.gmailDescription",
  },
  {
    key: "agentmail",
    name: "AgentMail",
    nameKey: "",
    description: "Native agent inboxes, pods, domains, scoped keys, and realtime email.",
    descriptionKey: "zl14.catalog.agentmailDescription",
  },
  {
    key: "box",
    name: "Box",
    nameKey: "",
    description: "Get in-depth answers from your Box content.",
    descriptionKey: "zl14.catalog.boxDescription",
  },
  {
    key: "dropbox",
    name: "Dropbox",
    nameKey: "",
    description: "Search and access your Dropbox content.",
    descriptionKey: "zl14.catalog.dropboxDescription",
  },
  {
    key: "teams-meetings",
    name: "Teams meeting transcripts",
    nameKey: "zl14.catalog.teamsMeetingTranscriptsName",
    description: "Save transcripts of Teams meetings you organize as local notes.",
    descriptionKey: "zl14.catalog.teamsMeetingTranscriptsDescription",
  },
  {
    key: "meeting-recorder",
    name: "Meeting recorder",
    nameKey: "zl14.catalog.meetingRecorderName",
    description: "Record a meeting on this computer, write it down and turn it into notes.",
    descriptionKey: "zl14.catalog.meetingRecorderDescription",
  },
  {
    key: "pact",
    name: "PACT business agents",
    nameKey: "zl14.catalog.pactBusinessAgentsName",
    description:
      "Talk to a business's own agent for you, with account access you approve on its sign-in page.",
    descriptionKey: "zl14.catalog.pactBusinessAgentsDescription",
  },
] as const;

export type NativeIntegrationKey = (typeof NATIVE_INTEGRATIONS)[number]["key"];

type NativeIntegrationEntry = (typeof NATIVE_INTEGRATIONS)[number];

/** Localized display name; falls back to the English name when no key is set. */
export function nativeIntegrationName(integration: NativeIntegrationEntry): string {
  return integration.nameKey ? tr(integration.nameKey, integration.name) : integration.name;
}

/** Localized description. */
export function nativeIntegrationDescription(integration: NativeIntegrationEntry): string {
  return tr(integration.descriptionKey, integration.description);
}
