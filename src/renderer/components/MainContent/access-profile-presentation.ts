import type { AccessProfileDefinition } from "../../../shared/access-profiles";

export type AccessProfileTranslator = (
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
) => string;

const BUILTIN_PROFILE_COPY: Record<
  string,
  {
    labelKey: string;
    descriptionKey: string;
    label: string;
    description: string;
  }
> = {
  ask_for_approval: {
    labelKey: "flow.access.askForApprovalLabel",
    descriptionKey: "flow.access.askForApprovalDesc",
    label: "Ask for approval",
    description: "Workspace writes with user approval for boundary crossings.",
  },
  approve_for_me: {
    labelKey: "flow.access.approveForMeLabel",
    descriptionKey: "flow.access.approveForMeDesc",
    label: "Approve for me",
    description:
      "The same sandbox as Ask for approval with automatic safety review.",
  },
  full_access: {
    labelKey: "flow.access.fullAccessLabel",
    descriptionKey: "flow.access.fullAccessDesc",
    label: "Full access",
    description:
      "Local and network access without routine prompts. Actions that require explicit consent may be blocked. Visual file analysis and terminal reads can still ask for consent. Administrator and operating system rules apply.",
  },
};

export function getAccessProfilePresentation(
  profile: AccessProfileDefinition,
  approvalPromptsEnabled: boolean | null,
  translate: AccessProfileTranslator = (_key, fallback) => fallback,
): { label: string; description: string; notice: string | null } {
  const builtin = BUILTIN_PROFILE_COPY[profile.id];
  const label = builtin
    ? translate(builtin.labelKey, builtin.label)
    : profile.label;
  const description = builtin
    ? translate(builtin.descriptionKey, builtin.description)
    : profile.description;

  if (approvalPromptsEnabled !== false || profile.approval !== "on-request") {
    return { label, description, notice: null };
  }

  // Without the legacy approval queue, an ask is answered in the task itself:
  // the daemon raises an inline "Deny / Allow once" card instead of a modal.
  return {
    label,
    description: `${description} ${translate(
      "flow.access.inlineApprovalSuffix",
      "Requests that need approval appear in the task as a Deny / Allow once card.",
    )}`,
    notice: null,
  };
}
