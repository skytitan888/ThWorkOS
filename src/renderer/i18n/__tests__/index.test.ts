import { describe, it, expect, afterEach, vi } from "vitest";
 import {
   SUPPORTED_LANGUAGES,
   LANGUAGE_NAMES,
   tr,
   setLanguage,
   getLanguage,
   normalizeLanguage,
   applyStoredLanguage,
   subscribeLanguage,
   warmZhMessages,
 } from "..";

describe("i18n", () => {
  afterEach(() => {
    setLanguage("en");
  });

  it("supports English and Simplified Chinese", () => {
    expect(SUPPORTED_LANGUAGES).toEqual(["en", "zh"]);
    expect(LANGUAGE_NAMES.zh).toBe("简体中文");
    expect(LANGUAGE_NAMES.en).toBe("English");
  });

  it("returns the English fallback by default", () => {
    expect(tr("sidebar.home", "Home")).toBe("Home");
  });
  it("keeps the English fallback for zh until the dictionary is warmed", () => {
    setLanguage("zh");
    expect(getLanguage()).toBe("zh");
    // The warm-up kicked off by setLanguage has not resolved yet.
    expect(tr("sidebar.home", "Home")).toBe("Home");
  });

  it("translates to Chinese after the dictionary is warmed", async () => {
    setLanguage("zh");
    expect(getLanguage()).toBe("zh");
    await warmZhMessages();
    expect(tr("sidebar.home", "Home")).toBe("主页");
    expect(tr("sidebar.agents", "Bots")).toBe("机器人");
    expect(tr("settings.tab.appearance", "Appearance")).toBe("外观");
  });

  it("interpolates {params} tokens", async () => {
    setLanguage("zh");
    await warmZhMessages();
    expect(tr("sidebar.pinAction", "Pin {label} to the sidebar", { label: "Bots" })).toBe(
      "将 Bots 固定到侧栏",
    );
    expect(tr("rail.unread", "{count} unread", { count: 3 })).toBe("3 条未读");
  });

  it("falls back to the English string for unknown keys", () => {
    setLanguage("zh");
    expect(tr("does.not.exist", "Fallback")).toBe("Fallback");
  });

  it("normalizes stored language codes", () => {
    expect(normalizeLanguage("zh")).toBe("zh");
    expect(normalizeLanguage("zh-CN")).toBe("zh");
    expect(normalizeLanguage("zh_CN")).toBe("zh");
    expect(normalizeLanguage("en-US")).toBe("en");
    expect(normalizeLanguage(undefined)).toBe("en");
    expect(normalizeLanguage("fr")).toBe("en");
  });

  it("applies stored language values", () => {
    applyStoredLanguage("zh");
    expect(getLanguage()).toBe("zh");
    applyStoredLanguage(undefined);
    expect(getLanguage()).toBe("en");
  });

  it("notifies subscribers exactly once per change", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLanguage(listener);
    setLanguage("zh");
    setLanguage("zh");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setLanguage("en");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
