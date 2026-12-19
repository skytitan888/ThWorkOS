import type { ModelAccessGroup, ModelAccessKind } from "../../shared/model-access";
import type { I18nContext } from "./index";

export type ModelAccessTranslator = I18nContext["t"];

/** Translate only presentation labels; the shared descriptors remain English data contracts. */
export function translateModelAccessKind(
  t: ModelAccessTranslator,
  kind: ModelAccessKind,
): string {
  switch (kind) {
    case "account":
      return t("modelAccess.kind.account", "Account");
    case "api":
      return t("modelAccess.kind.api", "API");
    case "gateway":
      return t("modelAccess.kind.gateway", "Gateway");
    case "cloud":
      return t("modelAccess.kind.cloud", "Cloud");
    case "local":
      return t("modelAccess.kind.local", "Local");
    case "mixed":
      return t("modelAccess.kind.mixed", "Account or API");
    case "orchestration":
      return t("modelAccess.kind.orchestration", "Model orchestration");
  }
}

export function translateModelAccessGroup(
  t: ModelAccessTranslator,
  group: ModelAccessGroup,
): string {
  switch (group) {
    case "accounts":
      return t("modelAccess.group.accounts", "Subscriptions and sign-ins");
    case "apis":
      return t("modelAccess.group.apis", "Provider APIs");
    case "gateways":
      return t("modelAccess.group.gateways", "Gateways and cloud credentials");
    case "local":
      return t("modelAccess.group.local", "Local models");
    case "orchestration":
      return t("modelAccess.group.orchestration", "Model orchestration");
  }
}

export function translateModelAccessBillingNotice(
  t: ModelAccessTranslator,
  notice: string,
): string {
  switch (notice) {
    case "Provider eligibility, plan limits, and usage terms apply.":
      return t(
        "modelAccess.billing.account",
        "Provider eligibility, plan limits, and usage terms apply.",
      );
    case "Usage is billed directly by the configured provider.":
      return t("modelAccess.billing.api", "Usage is billed directly by the configured provider.");
    case "Usage and routing are controlled by the configured gateway or upstream provider.":
      return t(
        "modelAccess.billing.gateway",
        "Usage and routing are controlled by the configured gateway or upstream provider.",
      );
    case "Usage is billed through the configured cloud account.":
      return t(
        "modelAccess.billing.cloud",
        "Usage is billed through the configured cloud account.",
      );
    case "Local inference has no CoWork charge; local compute and hosting costs still apply.":
      return t(
        "modelAccess.billing.local",
        "Local inference has no CoWork charge; local compute and hosting costs still apply.",
      );
    case "The selected account or API route controls eligibility, limits, and billing.":
      return t(
        "modelAccess.billing.mixed",
        "The selected account or API route controls eligibility, limits, and billing.",
      );
    case "Each model route in the orchestration bills according to its provider.":
      return t(
        "modelAccess.billing.orchestration",
        "Each model route in the orchestration bills according to its provider.",
      );
    default:
      return notice;
  }
}
