import { afterEach, describe, expect, it } from "vitest";
import type { PersonalityId } from "../../../shared/types";
import { getLanguage, setLanguage } from "../../i18n";
import { getMessage, type AgentMessageContext } from "../agentMessages";

const originalLanguage = getLanguage();

function context(
  overrides: Partial<AgentMessageContext> = {},
): AgentMessageContext {
  return {
    agentName: "ThWork",
    personality: "professional",
    emojiUsage: "none",
    quirks: { analogyDomain: "none" },
    ...overrides,
  };
}

afterEach(() => {
  setLanguage(originalLanguage);
});

describe("localized welcome messages", () => {
  it("uses Chinese for the fresh-install welcome and keeps user placeholders", () => {
    setLanguage("zh");

    expect(getMessage("welcome", context({ userName: "小明" }))).toBe(
      "ThWork 已就绪，小明。",
    );
    expect(getMessage("welcomeSubtitle", context())).toBe(
      "告诉我你想完成或解决什么问题。",
    );
    expect(getMessage("disclaimer", context())).toContain("也可能出错");
  });

  it("preserves an explicitly selected English experience", () => {
    setLanguage("en");

    expect(getMessage("welcome", context({ userName: "Alex" }))).toBe(
      "ThWork ready, Alex.",
    );
    expect(getMessage("welcomeSubtitle", context())).toBe(
      "How can I assist you today?",
    );
    expect(getMessage("disclaimer", context())).toContain("can make mistakes");
  });

  it("localizes the companion voice without dropping its personality", () => {
    setLanguage("zh");

    expect(
      getMessage(
        "welcome",
        context({
          persona: "companion",
          userName: "小明",
          quirks: { analogyDomain: "none" },
        }),
      ),
    ).toBe("ThWork 在呢，小明，我会陪着你。");
    expect(
      getMessage("welcomeSubtitle", context({ persona: "companion" })),
    ).toBe("告诉我你想完成或解决什么问题。");
  });

  it("provides all seven personalities and leaves task status messages unchanged", () => {
    setLanguage("zh");
    const personalities: PersonalityId[] = [
      "professional",
      "friendly",
      "concise",
      "creative",
      "technical",
      "casual",
      "custom",
    ];

    for (const personality of personalities) {
      expect(getMessage("welcomeSubtitle", context({ personality }))).toMatch(
        /[\u3400-\u9fff]/,
      );
      expect(getMessage("disclaimer", context({ personality }))).toMatch(
        /[\u3400-\u9fff]/,
      );
    }

    expect(getMessage("taskStart", context())).toBe("Beginning task.");
    expect(getMessage("error", context())).toBe("Issue encountered.");
    expect(getMessage("approval", context())).toBe("Decision required.");
  });
});
