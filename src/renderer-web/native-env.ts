/**
 * Native (Capacitor) environment adapter for the ThWork PWA companion.
 *
 * The web workbench is the single UI: a Capacitor WebView either loads the host
 * gateway directly (browser mode) or loads the bundled shell and, once the user
 * enters a host address, navigates the WebView to that gateway. No runtime
 * dependency on Capacitor packages — the container injects its bridge at
 * runtime and this module reads it through a narrow ambient surface.
 */

const HOST_URL_STORAGE_KEY = "thwork-host-url";

/** The ambient surface the Capacitor container exposes on window. */
export interface NativeRuntime {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      /** Present once the native push plugin is installed (W3.1). */
      PushNotifications?: unknown;
      App?: {
        addListener?: (
          eventName: string,
          listener: (state: { isActive: boolean }) => void,
        ) =>
          | Promise<{ remove: () => Promise<void> | void }>
          | { remove: () => Promise<void> | void };
      };
    };
  };
}

/** True when this page runs inside a Capacitor WebView. */
export function isNativeApp(runtime: NativeRuntime): boolean {
  const capacitor = runtime.Capacitor;
  if (!capacitor) return false;
  return typeof capacitor.isNativePlatform === "function" ? capacitor.isNativePlatform() : true;
}

/** Whether the native push plugin (W3.1) is available in this WebView. */
export function nativePushReady(runtime: NativeRuntime): boolean {
  return runtime.Capacitor?.Plugins?.PushNotifications !== undefined;
}

/**
 * Normalize a user-entered host address to an absolute http(s) URL.
 * A bare "192.168.1.20:4180" becomes "https://192.168.1.20:4180".
 */
export function normalizeHostUrl(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > 512) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname.length === 0) return null;
  // A host address is the gateway base, not a page path: keep origin only.
  return url.origin;
}

export function readStoredHostUrl(storage: Pick<Storage, "getItem"> | null): string | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(HOST_URL_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
  if (typeof raw !== "string" || raw.length === 0) return null;
  return normalizeHostUrl(raw);
}

export function storeHostUrl(storage: Pick<Storage, "setItem"> | null, url: string): boolean {
  const normalized = normalizeHostUrl(url);
  if (normalized === null) return false;
  try {
    storage?.setItem(HOST_URL_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

export function clearStoredHostUrl(storage: Pick<Storage, "removeItem"> | null): void {
  try {
    storage?.removeItem(HOST_URL_STORAGE_KEY);
  } catch {
    // Private mode: the address simply will not survive a restart.
  }
}

/**
 * Where the native shell should navigate next, or null to stay put:
 * a stored address that is not the origin already serving this page.
 */
export function hostRedirectTarget(stored: string | null, current: URL | null): string | null {
  if (stored === null) return null;
  let storedUrl: URL;
  try {
    storedUrl = new URL(stored);
  } catch {
    return null;
  }
  if (current !== null && current.origin === storedUrl.origin) return null;
  return stored;
}

export type VisibilitySource =
  | {
      kind: "capacitor-app";
      listen: (
        onActive: (active: boolean) => void,
      ) => Promise<{ remove: () => Promise<void> | void }> | { remove: () => Promise<void> | void };
    }
  | {
      kind: "visibility";
      document: {
        visibilityState: string;
        addEventListener(type: string, listener: () => void): void;
        removeEventListener(type: string, listener: () => void): void;
      };
    };

/**
 * Track foreground/background across both runtimes: Capacitor's appStateChange
 * where present, the document visibility API anywhere else.
 */
export function subscribeVisibility(
  source: VisibilitySource,
  onChange: (active: boolean) => void,
): () => void {
  if (source.kind === "visibility") {
    const handler = () => onChange(source.document.visibilityState === "visible");
    source.document.addEventListener("visibilitychange", handler);
    return () => source.document.removeEventListener("visibilitychange", handler);
  }
  let disposed = false;
  let stop: (() => Promise<void> | void) | null = null;
  void Promise.resolve(
    source.listen((active) => {
      if (!disposed) onChange(active);
    }),
  ).then((subscription) => {
    stop = subscription.remove;
  });
  return () => {
    disposed = true;
    Promise.resolve(stop?.()).catch(() => undefined);
  };
}

/**
 * The convenience facade for UI code: the same helpers bound to the real
 * globals, each a no-op-safe default outside a native WebView.
 */
export const nativeEnv = (() => {
  const runtime: NativeRuntime =
    typeof window !== "undefined" ? (window as unknown as NativeRuntime) : {};
  const safeStorage = (): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null =>
    typeof localStorage !== "undefined" ? localStorage : null;
  const currentUrl = (): URL | null => {
    if (typeof location === "undefined") return null;
    try {
      return new URL(location.href);
    } catch {
      return null;
    }
  };
  return {
    isNative: () => isNativeApp(runtime),
    platform: (): string | null => runtime.Capacitor?.getPlatform?.() ?? null,
    pushReady: () => nativePushReady(runtime),
    storedHostUrl: () => readStoredHostUrl(safeStorage()),
    storeHostUrl: (url: string) => storeHostUrl(safeStorage(), url),
    clearHostUrl: () => clearStoredHostUrl(safeStorage()),
    hostRedirectTarget: () => hostRedirectTarget(readStoredHostUrl(safeStorage()), currentUrl()),
    /**
     * True when a host address should now take over this WebView (the shell is
     * bundled under a Capacitor scheme, not the stored gateway origin).
     */
    shouldNavigateToHost: (): boolean =>
      isNativeApp(runtime) &&
      hostRedirectTarget(readStoredHostUrl(safeStorage()), currentUrl()) !== null,
  };
})();
