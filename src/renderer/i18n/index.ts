import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useLanguageState } from "./language";
import { translator, type Catalog, type Messages, type Translate } from "./messages";

export const SUPPORTED_LANGUAGES = ["en", "zh"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  en: "English",
  zh: "简体中文",
};

type LocaleMessages = Record<string, string>;

/** `en` is the source language: its copy lives at each call site as the fallback. */
const LOCALES: Record<SupportedLanguage, LocaleMessages> = {
  en: {},
  // The zh dictionary is loaded lazily (it is ~230 KB of source, kept off the
  // startup critical path). Populated by `warmZhMessages` before first use.
  zh: {},
};

// The zh chunk is fetched on demand and memoized for the lifetime of the
// process. Until it resolves, zh lookups fall back to the English copy.
let zhMessages: LocaleMessages | null = null;
let zhImport: Promise<LocaleMessages> | null = null;
const zhReadyListeners = new Set<() => void>();

function getZhReadySnapshot(): boolean {
  return zhMessages !== null;
}

export function subscribeZhMessages(listener: () => void): () => void {
  zhReadyListeners.add(listener);
  return () => {
    zhReadyListeners.delete(listener);
  };
}

/**
 * Load the Simplified Chinese dictionary. No-op once resolved. Kicked off
 * whenever the active language becomes zh so the chunk is hot before the next
 * zh paint.
 */
export function warmZhMessages(): Promise<LocaleMessages> {
  if (zhMessages) return Promise.resolve(zhMessages);
  if (!zhImport) {
    zhImport = Promise.all([
      import("./locales/zh"),
      import("./locales/zh-fragments"),
      import("./locales/zh-fragments-2"),
    ])
      .then(([zhLocaleModule, fragmentsModule, fragments2Module]) => {
        const messages: LocaleMessages = {
          ...zhLocaleModule.zhLocale,
          ...fragmentsModule.zhFragmentsMerged,
          ...fragments2Module.zhFragments2Merged,
        };
        zhMessages = messages;
        LOCALES.zh = messages;
        zhReadyListeners.forEach((listener) => listener());
        return messages;
      })
      .catch((error) => {
        // A failed chunk load must not wedge the language system: retry the
        // next time zh is requested and keep the English fallback meanwhile.
        zhImport = null;
        throw error;
      });
  }
  return zhImport;
}

// ThWork defaults to Chinese on a fresh install. Missing or unsupported
// preferences do not turn it back into English; explicit "en" is preserved.
// Legacy component tests assert English source copy, so each freshly loaded
// test module starts in English too (including after vi.resetModules()).
let currentLanguage: SupportedLanguage = import.meta.env.MODE === "test" ? "en" : "zh";
let userLanguageSelectionRevision = 0;
const languageListeners = new Set<() => void>();

const getLanguageSnapshot = (): SupportedLanguage => currentLanguage;

export function subscribeLanguage(listener: () => void): () => void {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

/** Normalize a stored language code; unknown values use the ThWork Chinese default. */
export function normalizeLanguage(value: unknown): SupportedLanguage {
  if (typeof value === "string") {
    const normalized = value.toLowerCase().replace(/_/g, "-");
    if (normalized === "zh" || normalized.startsWith("zh-")) return "zh";
    if (normalized === "en" || normalized.startsWith("en-")) return "en";
  }
  return "zh";
}

export function getLanguage(): SupportedLanguage {
  return currentLanguage;
}

/**
 * Switch the in-memory UI language. Components using `useI18n` re-render on
 * the change; components reading `tr` directly pick it up on their next
 * render. Persist with `changeLanguage`.
 */
export function setLanguage(language: SupportedLanguage): void {
  if (language === currentLanguage) return;
  currentLanguage = language;
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
  }
  languageListeners.forEach((listener) => listener());
  if (language === "zh") void warmZhMessages().catch(() => undefined);
}
/** Return the explicit user language selection version for startup loading. */
export function getLanguageSelectionRevision(): number {
  return userLanguageSelectionRevision;
}

/** Apply a persisted language value (from appearance settings) to the module. */
export function applyStoredLanguage(value?: string | null): void {
  setLanguage(normalizeLanguage(value));
}

/** Apply startup settings unless the user made a newer explicit selection. */
export function applyStoredLanguageIfCurrent(
  value: string | null | undefined,
  selectionRevision: number,
): void {
  if (selectionRevision === userLanguageSelectionRevision) {
    applyStoredLanguage(value);
  }
}

/**
 * Translate `key` in the active language, falling back to the English copy.
 * `{name}` tokens are interpolated from `params`. While the zh chunk is still
 * loading, zh lookups return the fallback; components re-render once it
 * arrives.
 */
export function tr(
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
): string {
  const entry = LOCALES[currentLanguage][key];
  let result = entry ?? fallback;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      result = result.replace(new RegExp(`\\{${name}\\}`, "g"), String(value));
    }
  }
  return result;
}

export interface I18nContext {
  language: SupportedLanguage;
  t: (key: string, fallback: string, params?: Record<string, string | number>) => string;
}

/**
 * Reactive i18n: the component re-renders when the UI language changes, and
 * (for zh) when the lazily loaded dictionary becomes available.
 */
export function useI18n(): I18nContext {
  // Tests that simulate React hooks without a real renderer call components
  // outside a render: `useSyncExternalStore` then has no dispatcher and
  // throws. Catch that and fall back to a static `t`; language reactivity
  // only matters inside a real render, where the calls never throw.
  try {
    const language = useSyncExternalStore(
      subscribeLanguage,
      getLanguageSnapshot,
      getLanguageSnapshot,
    );
    const zhReady = useSyncExternalStore(
      subscribeZhMessages,
      getZhReadySnapshot,
      getZhReadySnapshot,
    );
    const t = useCallback(
      (key: string, fallback: string, params?: Record<string, string | number>): string =>
        tr(key, fallback, params),
      [language, zhReady],
    );
    return { language, t };
  } catch {
    return {
      language: getLanguageSnapshot(),
      t: tr,
    };
  }
}

export async function changeLanguage(lang: SupportedLanguage): Promise<void> {
  userLanguageSelectionRevision += 1;
  setLanguage(lang);
  try {
    if (typeof window !== "undefined" && window.electronAPI?.saveAppearanceSettings) {
      await window.electronAPI.saveAppearanceSettings({ language: lang });
    }
  } catch {
    // Non-critical; the UI can continue with the current language.
  }
}

// Chinese is the initial language, so setLanguage("zh") would early-return.
// Warm the lazy dictionary explicitly and keep English available as fallback.
if (typeof document !== "undefined") {
  document.documentElement.lang = currentLanguage;
}
void warmZhMessages().catch(() => undefined);

// ---- Upstream catalog-based API (PR #1450) ---------------------------------
// The new settings screens read their text through `useText(catalog)`. Provide
// it on top of the existing tr/useI18n system without changing that behavior.

/**
 * The text of a screen in the chosen language:
 *
 *   const t = useText(general);
 *   t("codeEditor");
 *   t("setupHintCompleted", { date });
 *
 * How to add a string or a language: docs/development.md, "Interface text and languages".
 */
export function useText<M extends Messages>(catalog: Catalog<M>): Translate<M> {
  const state = useLanguageState();
  return useMemo(() => translator(catalog, state), [catalog, state]);
}

/**
 * The language on screen now. Delegates to the upstream catalog state so the
 * language picker and the new settings screens stay in sync with `useText`.
 */
export function useLanguage(): string {
  return useLanguageState().language;
}

