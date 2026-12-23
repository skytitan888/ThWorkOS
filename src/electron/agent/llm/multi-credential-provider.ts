/**
 * Multi-credential provider: one provider route, several API keys.
 *
 * A provider block (or custom-provider entry) can carry `additionalCredentials`
 * — a second account, a different key pool, or another endpoint of the same
 * provider. Each credential gets its own delegate provider instance; the
 * active one starts as the primary and sticks to the last credential that
 * answered. When the active credential's quota is exhausted (402 or an
 * insufficient-quota error), the next credential is tried. Anything else
 * (refusals, context overflow, a permanently invalid key, transient 429s the
 * in-call retry loop already handled) is surfaced to the executor untouched.
 *
 * Labels, never keys, appear in logs.
 */
import type { LLMProviderCredential, LLMProviderType } from "../../../shared/types";
import { supportsAdditionalCredentials } from "../../../shared/llm-provider-catalog";
import { createLogger } from "../../utils/logger";
import { classifyProviderError } from "./provider-error-classifier";
import type { LLMProvider, LLMProviderConfig, LLMRequest, LLMResponse } from "./types";
const logger = createLogger("MultiCredentialProvider");

/**
 * Rotating to a sibling credential fixes an exhausted quota. It cannot fix a
 * bad request, a refusal or a permanently invalid key, so those stop here.
 */
const ROTATABLE_REASONS = new Set(["quota_exhausted"]);

/** Upper bound for stored sibling credentials; the save pipeline enforces it too. */
export const MAX_ADDITIONAL_CREDENTIALS = 8;

export { supportsAdditionalCredentials };

interface CredentialFieldMap {
  key: keyof LLMProviderConfig;
  base?: keyof LLMProviderConfig;
}

const CREDENTIAL_FIELDS: Record<string, CredentialFieldMap> = {
  anthropic: { key: "anthropicApiKey" },
  gemini: { key: "geminiApiKey" },
  openrouter: { key: "openrouterApiKey", base: "openrouterBaseUrl" },
  deepseek: { key: "deepseekApiKey", base: "deepseekBaseUrl" },
  openai: { key: "openaiApiKey" },
  azure: { key: "azureApiKey", base: "azureEndpoint" },
  "azure-anthropic": { key: "azureAnthropicApiKey", base: "azureAnthropicEndpoint" },
  groq: { key: "groqApiKey", base: "groqBaseUrl" },
  xai: { key: "xaiApiKey", base: "xaiBaseUrl" },
  "xai-oauth": { key: "xaiApiKey", base: "xaiBaseUrl" },
  kimi: { key: "kimiApiKey", base: "kimiBaseUrl" },
  ollama: { key: "ollamaApiKey", base: "ollamaBaseUrl" },
  "openai-compatible": { key: "openaiCompatibleApiKey", base: "openaiCompatibleBaseUrl" },
};

/**
 * Drop unusable entries, trim values, dedupe by key, enforce the cap. The
 * primary key is not part of this list; an entry matching it is redundant.
 */
export function normalizeAdditionalCredentials(
  value: LLMProviderCredential[] | undefined,
  primaryApiKey?: string,
): LLMProviderCredential[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const primary = primaryApiKey?.trim().toLowerCase();
  const cleaned: LLMProviderCredential[] = [];
  for (const entry of value) {
    if (cleaned.length >= MAX_ADDITIONAL_CREDENTIALS) break;
    if (!entry || typeof entry !== "object") continue;
    const apiKey = typeof entry.apiKey === "string" ? entry.apiKey.trim() : "";
    if (!apiKey) continue;
    const key = apiKey.toLowerCase();
    if (seen.has(key) || key === primary) continue;
    seen.add(key);
    cleaned.push({
      apiKey,
      label: typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : undefined,
      baseUrl:
        typeof entry.baseUrl === "string" && entry.baseUrl.trim()
          ? entry.baseUrl.trim()
          : undefined,
    });
  }
  return cleaned;
}

/**
 * Return a config clone that routes through the given sibling credential, or
 * null when this provider type does not accept a key-based credential.
 */
export function withAdditionalCredential(
  config: LLMProviderConfig,
  credential: LLMProviderCredential,
): LLMProviderConfig | null {
  if (!supportsAdditionalCredentials(config.type)) return null;
  const fields: CredentialFieldMap = CREDENTIAL_FIELDS[config.type] ?? {
    key: "providerApiKey",
    base: "providerBaseUrl",
  };
  const next: LLMProviderConfig = {
    ...config,
    additionalCredentials: undefined,
  };
  const mutable = next as unknown as Record<string, unknown>;
  mutable[fields.key] = credential.apiKey;
  if (credential.baseUrl && fields.base) mutable[fields.base] = credential.baseUrl;
  return next;
}

/**
 * Wraps one delegate per credential. The sticky index starts at 0 (the
 * primary key) and moves forward on every rotatable rejection; when all
 * siblings are exhausted the last error wins.
 */
export class MultiCredentialProvider implements LLMProvider {
  readonly type: LLMProviderType;
  private index = 0;

  constructor(
    private readonly delegates: LLMProvider[],
    private readonly labels: string[],
  ) {
    this.type = delegates[0].type;
  }

  /** Number of credentials behind this provider (primary first). */
  get credentialCount(): number {
    return this.delegates.length;
  }

  /** Human-readable label of the credential currently in use. */
  get activeCredentialLabel(): string {
    return this.labels[this.index] || "primary";
  }

  getOutputBudgetSettings?(modelId: string):
    | { endpointMaxOutputTokens?: number; reasoningEffort?: string }
    | undefined {
    return this.delegates[this.index].getOutputBudgetSettings?.(modelId);
  }

  async createMessage(request: LLMRequest): Promise<LLMResponse> {
    const count = this.delegates.length;
    let lastError: unknown;
    for (let step = 0; step < count; step += 1) {
      const position = (this.index + step) % count;
      const delegate = this.delegates[position];
      try {
        this.index = position;
        return await delegate.createMessage(request);
      } catch (error) {
        lastError = error;
        if (step === count - 1) break;
        const reason = classifyProviderError(error).reason;
        if (!ROTATABLE_REASONS.has(reason)) {
          logger.warn(
            `[MultiCredential] credential "${this.labels[position]}" failed with a non-rotatable error (${reason}); keeping it active`,
          );
          throw error;
        }
        const nextPosition = (position + 1) % count;
        logger.info(
          `[MultiCredential] credential "${this.labels[position]}" rejected (${reason}); rotating to "${this.labels[nextPosition]}"`,
        );
      }
    }
    throw lastError;
  }

  async testConnection(): Promise<{ success: boolean; error?: string }> {
    const count = this.delegates.length;
    let lastError: string | undefined;
    for (let step = 0; step < count; step += 1) {
      const position = (this.index + step) % count;
      const result = await this.delegates[position].testConnection();
      if (result.success) {
        this.index = position;
        return { success: true };
      }
      lastError = result.error || `Credential "${this.labels[position]}" is not reachable`;
    }
    return { success: false, error: lastError };
  }
}
