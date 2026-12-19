import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getModelAccessDescriptor,
  type ModelAccessGroup,
  type ModelAccessKind,
} from "../../../shared/model-access";
import { getLanguage, setLanguage, tr, warmZhMessages } from "../index";
import {
  translateModelAccessBillingNotice,
  translateModelAccessGroup,
  translateModelAccessKind,
} from "../model-access";

const originalLanguage = getLanguage();

beforeEach(async () => {
  setLanguage("zh");
  await warmZhMessages();
});

afterEach(() => {
  setLanguage(originalLanguage);
});

describe("model access presentation translations", () => {
  it("localizes every provider access kind and group", () => {
    const kinds: Record<ModelAccessKind, string> = {
      account: "账号",
      api: "API",
      gateway: "网关",
      cloud: "云端",
      local: "本地",
      mixed: "账号或 API",
      orchestration: "模型编排",
    };
    const groups: Record<ModelAccessGroup, string> = {
      accounts: "订阅与登录",
      apis: "服务商 API",
      gateways: "网关与云凭据",
      local: "本地模型",
      orchestration: "模型编排",
    };

    for (const [kind, expected] of Object.entries(kinds)) {
      expect(translateModelAccessKind(tr, kind as ModelAccessKind)).toBe(expected);
    }
    for (const [group, expected] of Object.entries(groups)) {
      expect(translateModelAccessGroup(tr, group as ModelAccessGroup)).toBe(expected);
    }
  });

  it("localizes standard billing notices but preserves dynamic provider details", () => {
    expect(
      translateModelAccessBillingNotice(tr, "Usage is billed directly by the configured provider."),
    ).toBe("用量由所配置的服务商直接计费。");
    expect(translateModelAccessBillingNotice(tr, "Provider-specific notice: keep verbatim.")).toBe(
      "Provider-specific notice: keep verbatim.",
    );
  });

  it("keeps shared English descriptor data available for search contracts", () => {
    expect(getModelAccessDescriptor("openrouter")).toMatchObject({
      kind: "api",
      group: "apis",
      label: "API",
      billingNotice: "Usage is billed directly by the configured provider.",
    });
    expect(getModelAccessDescriptor("ollama")).toMatchObject({ label: "Local" });
  });
});
