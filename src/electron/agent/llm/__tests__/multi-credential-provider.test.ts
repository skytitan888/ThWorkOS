import {
  MAX_ADDITIONAL_CREDENTIALS,
  MultiCredentialProvider,
  normalizeAdditionalCredentials,
  supportsAdditionalCredentials,
  withAdditionalCredential,
} from "../multi-credential-provider";
import type { LLMProvider, LLMProviderConfig, LLMRequest, LLMResponse } from "../types";

class StubProvider implements LLMProvider {
  readonly type: LLMProviderConfig["type"];
  constructor(
    type: LLMProviderConfig["type"],
    private readonly behavior: "ok" | "quota" | "auth" | "other",
  ) {
    this.type = type;
  }
  async createMessage(request: LLMRequest): Promise<LLMResponse> {
    if (this.behavior === "ok") {
      return { content: [{ type: "text", text: `ok-${this.type}` }], stopReason: "end_turn" };
    }
    const status = this.behavior === "quota" ? 402 : this.behavior === "auth" ? 401 : 400;
    const error = new Error(
      this.behavior === "quota"
        ? "You exceeded your current quota, please check your plan and billing details."
        : "Invalid API key provided",
    );
    Object.assign(error, { status, name: "APIError" });
    throw error;
  }
  async testConnection(): Promise<{ success: boolean; error?: string }> {
    if (this.behavior === "ok") return { success: true };
    return { success: false, error: `${this.behavior} failure` };
  }
}

function providerOf(behavior: "ok" | "quota" | "auth" | "other"): LLMProvider {
  return new StubProvider("openai-compatible", behavior);
}

describe("supportsAdditionalCredentials", () => {
  it("accepts key-based routes and the catalog custom types", () => {
    expect(supportsAdditionalCredentials("openai")).toBe(true);
    expect(supportsAdditionalCredentials("openai-compatible")).toBe(true);
    expect(supportsAdditionalCredentials("zai")).toBe(true);
    expect(supportsAdditionalCredentials("moonshot")).toBe(true);
    expect(supportsAdditionalCredentials("bedrock")).toBe(false);
    expect(supportsAdditionalCredentials("moa")).toBe(false);
    expect(supportsAdditionalCredentials("pi")).toBe(false);
    expect(supportsAdditionalCredentials("")).toBe(false);
  });
});

describe("normalizeAdditionalCredentials", () => {
  it("trims, dedupes, drops empty entries, and enforces the cap", () => {
    const cleaned = normalizeAdditionalCredentials(
      [
        { apiKey: "  key-a ", label: "  a  " },
        { apiKey: "KEY-A" },
        { apiKey: "   " },
        { apiKey: "key-b", baseUrl: " https://alt.example/v1 " },
        { apiKey: "key-c" },
      ],
      "key-c",
    );
    expect(cleaned).toEqual([
      { apiKey: "key-a", label: "a", baseUrl: undefined },
      { apiKey: "key-b", baseUrl: "https://alt.example/v1", label: undefined },
    ]);
    const many = Array.from({ length: MAX_ADDITIONAL_CREDENTIALS + 3 }, (_, i) => ({
      apiKey: `key-${i}`,
    }));
    expect(normalizeAdditionalCredentials(many).length).toBe(MAX_ADDITIONAL_CREDENTIALS);
    expect(normalizeAdditionalCredentials(undefined)).toEqual([]);
  });
});

describe("withAdditionalCredential", () => {
  const base: LLMProviderConfig = {
    type: "openai-compatible",
    model: "m1",
    openaiCompatibleApiKey: "primary",
    openaiCompatibleBaseUrl: "https://primary.example/v1",
    additionalCredentials: [{ apiKey: "secondary" }],
  };

  it("overrides the key and base URL fields of the matching route", () => {
    const next = withAdditionalCredential(base, {
      apiKey: "secondary",
      baseUrl: "https://alt.example/v1",
    });
    expect(next?.openaiCompatibleApiKey).toBe("secondary");
    expect(next?.openaiCompatibleBaseUrl).toBe("https://alt.example/v1");
    // The clone must not recurse: the sibling config carries no credential pool.
    expect(next?.additionalCredentials).toBeUndefined();
  });

  it("keeps the primary endpoint when the sibling has no base URL", () => {
    const next = withAdditionalCredential(base, { apiKey: "secondary" });
    expect(next?.openaiCompatibleApiKey).toBe("secondary");
    expect(next?.openaiCompatibleBaseUrl).toBe("https://primary.example/v1");
  });

  it("uses the generic provider fields for catalog custom types", () => {
    const custom: LLMProviderConfig = {
      type: "zai",
      model: "glm-5.3",
      providerApiKey: "zai-primary",
      providerBaseUrl: "https://api.z.ai/api/paas/v4",
    };
    const next = withAdditionalCredential(custom, { apiKey: "zai-second" });
    expect(next?.providerApiKey).toBe("zai-second");
    expect(next?.providerBaseUrl).toBe("https://api.z.ai/api/paas/v4");
  });

  it("refuses routes that do not take a plain key", () => {
    expect(
      withAdditionalCredential({ type: "bedrock", model: "m" } as LLMProviderConfig, {
        apiKey: "x",
      }),
    ).toBeNull();
  });
});

describe("MultiCredentialProvider", () => {
  it("rotates to the next credential after a quota rejection and sticks to it", async () => {
    const primary = providerOf("quota");
    const backup = providerOf("ok");
    const provider = new MultiCredentialProvider([primary, backup], ["primary", "backup"]);

    const first = await provider.createMessage({
      model: "m",
      maxTokens: 1,
      system: "s",
      messages: [],
    });
    expect(first.content[0]).toMatchObject({ type: "text", text: "ok-openai-compatible" });
    expect(provider.activeCredentialLabel).toBe("backup");

    // Subsequent calls start at the sticky credential: no rotation needed.
    const second = await provider.createMessage({
      model: "m",
      maxTokens: 1,
      system: "s",
      messages: [],
    });
    expect(second.content[0]).toMatchObject({ type: "text", text: "ok-openai-compatible" });
  });

  it("keeps a permanently rejected credential active: a 401 cannot be fixed by a sibling", async () => {
    const provider = new MultiCredentialProvider(
      [providerOf("auth"), providerOf("ok")],
      ["a", "b"],
    );
    await expect(
      provider.createMessage({ model: "m", maxTokens: 1, system: "s", messages: [] }),
    ).rejects.toThrow("Invalid API key provided");
    expect(provider.activeCredentialLabel).toBe("a");
  });

  it("surfaces non-rotatable errors from the active credential untouched", async () => {
    const primary = providerOf("other");
    const backup = providerOf("ok");
    const provider = new MultiCredentialProvider([primary, backup], ["primary", "backup"]);
    await expect(
      provider.createMessage({ model: "m", maxTokens: 1, system: "s", messages: [] }),
    ).rejects.toThrow("Invalid API key provided");
    // A 400 is not a credential problem: the sticky index stays on the primary.
    expect(provider.activeCredentialLabel).toBe("primary");
  });

  it("throws the last credential's error when every key is exhausted", async () => {
    const provider = new MultiCredentialProvider(
      [providerOf("quota"), providerOf("auth")],
      ["a", "b"],
    );
    await expect(
      provider.createMessage({ model: "m", maxTokens: 1, system: "s", messages: [] }),
    ).rejects.toThrow("Invalid API key provided");
  });

  it("tests the connection from the sticky credential onward", async () => {
    const provider = new MultiCredentialProvider(
      [providerOf("quota"), providerOf("ok")],
      ["a", "b"],
    );
    expect(await provider.testConnection()).toEqual({ success: true });
    expect(provider.activeCredentialLabel).toBe("b");
    const allBad = new MultiCredentialProvider([providerOf("quota")], ["a"]);
    expect(await allBad.testConnection()).toMatchObject({ success: false });
  });

  it("forwards output budget settings to the active delegate", async () => {
    const withBudget: LLMProvider = {
      type: "openai-compatible",
      getOutputBudgetSettings: () => ({ endpointMaxOutputTokens: 4096 }),
      createMessage: async () => ({ content: [], stopReason: "end_turn" }),
      testConnection: async () => ({ success: true }),
    };
    const provider = new MultiCredentialProvider([providerOf("quota"), withBudget], ["a", "b"]);
    await provider.createMessage({ model: "m", maxTokens: 1, system: "s", messages: [] });
    expect(provider.activeCredentialLabel).toBe("b");
    expect(provider.getOutputBudgetSettings?.("m")).toEqual({ endpointMaxOutputTokens: 4096 });
  });
});
