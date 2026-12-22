import { describe, expect, it } from "vitest";
import {
  clearStoredHostUrl,
  hostRedirectTarget,
  isNativeApp,
  nativePushReady,
  normalizeHostUrl,
  readStoredHostUrl,
  storeHostUrl,
  subscribeVisibility,
} from "../native-env";

class MemoryStorage implements Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe("native-env", () => {
  describe("isNativeApp", () => {
    it("reports plain browsers as non-native", () => {
      expect(isNativeApp({})).toBe(false);
    });
    it("trusts the container's own platform probe when present", () => {
      expect(isNativeApp({ Capacitor: { isNativePlatform: () => true } })).toBe(true);
      expect(isNativeApp({ Capacitor: { isNativePlatform: () => false } })).toBe(false);
    });
    it("treats a bare bridge as native (it only exists in the container)", () => {
      expect(isNativeApp({ Capacitor: {} })).toBe(true);
    });
  });

  describe("nativePushReady", () => {
    it("is false until the native push plugin ships (W3.1)", () => {
      expect(nativePushReady({})).toBe(false);
      expect(nativePushReady({ Capacitor: {} })).toBe(false);
      expect(nativePushReady({ Capacitor: { Plugins: { PushNotifications: {} } } })).toBe(true);
    });
  });

  describe("normalizeHostUrl", () => {
    it("accepts explicit http(s) addresses and strips noise", () => {
      expect(normalizeHostUrl("http://192.168.1.20:4180")).toBe("http://192.168.1.20:4180");
      expect(normalizeHostUrl("https://thwork.local/")).toBe("https://thwork.local");
      expect(normalizeHostUrl(" https://host:1/x?y=1#z ")).toBe("https://host:1");
    });
    it("assumes https for bare host:port input", () => {
      expect(normalizeHostUrl("192.168.1.20:4180")).toBe("https://192.168.1.20:4180");
      expect(normalizeHostUrl("thwork.home")).toBe("https://thwork.home");
    });
    it("rejects non-web schemes, empty input, and garbage", () => {
      expect(normalizeHostUrl("javascript:alert(1)")).toBe(null);
      expect(normalizeHostUrl("file:///etc/passwd")).toBe(null);
      expect(normalizeHostUrl("ws://host")).toBe(null);
      expect(normalizeHostUrl("   ")).toBe(null);
      expect(normalizeHostUrl("http://")).toBe(null);
      expect(normalizeHostUrl("a".repeat(513))).toBe(null);
    });
  });

  describe("host url persistence", () => {
    it("stores normalized and reads back", () => {
      const storage = new MemoryStorage();
      expect(readStoredHostUrl(storage)).toBe(null);
      expect(storeHostUrl(storage, "192.168.1.20:4180")).toBe(true);
      expect(readStoredHostUrl(storage)).toBe("https://192.168.1.20:4180");
    });

    it("refuses invalid input and clears on demand", () => {
      const storage = new MemoryStorage();
      expect(storeHostUrl(storage, "javascript:alert(1)")).toBe(false);
      expect(readStoredHostUrl(storage)).toBe(null);
      storeHostUrl(storage, "http://host:1");
      clearStoredHostUrl(storage);
      expect(readStoredHostUrl(storage)).toBe(null);
    });

    it("survives a broken storage without throwing", () => {
      const broken = {
        getItem() {
          throw new Error("denied");
        },
      } as Pick<Storage, "getItem">;
      expect(readStoredHostUrl(broken)).toBe(null);
      expect(storeHostUrl(broken as unknown as Pick<Storage, "setItem">, "http://host:1")).toBe(
        false,
      );
      expect(clearStoredHostUrl(broken as unknown as Pick<Storage, "removeItem">)).toBeUndefined();
    });
  });

  describe("hostRedirectTarget", () => {
    it("navigates when a stored host differs from the serving origin", () => {
      expect(hostRedirectTarget("http://host:4180", new URL("https://localhost/"))).toBe(
        "http://host:4180",
      );
    });
    it("stays put when this page is already the stored gateway", () => {
      expect(hostRedirectTarget("http://host:4180", new URL("http://host:4180/app/"))).toBe(null);
    });
    it("does nothing without a stored address or on unparseable data", () => {
      expect(hostRedirectTarget(null, new URL("https://localhost/"))).toBe(null);
      expect(hostRedirectTarget("http://", new URL("https://localhost/"))).toBe(null);
    });
  });

  describe("subscribeVisibility", () => {
    it("bridges the document visibility API", () => {
      const seen: boolean[] = [];
      const document = {
        visibilityState: "visible",
        addEventListener(_type: string, listener: () => void): void {
          this.handlers.push(listener);
        },
        removeEventListener(_type: string, listener: () => void): void {
          this.handlers = this.handlers.filter((h) => h !== listener);
        },
        handlers: [] as Array<() => void>,
      };
      const source = { kind: "visibility" as const, document };
      const unsubscribe = subscribeVisibility(source, (active) => seen.push(active));
      document.visibilityState = "hidden";
      document.handlers.forEach((handler) => handler());
      unsubscribe();
      expect(seen).toEqual([false]);
    });

    it("bridges Capacitor appStateChange and stops cleanly", async () => {
      const seen: boolean[] = [];
      let removed = 0;
      let registered: ((active: boolean) => void) | null = null;
      const source = {
        kind: "capacitor-app" as const,
        listen: (onActive: (active: boolean) => void) => {
          registered = onActive;
          return Promise.resolve({
            remove: () => {
              removed += 1;
              return Promise.resolve();
            },
          });
        },
      };
      const unsubscribe = subscribeVisibility(source, (active) => seen.push(active));
      await Promise.resolve();
      expect(removed).toBe(0);
      registered?.(false);
      expect(seen).toEqual([false]);
      unsubscribe();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(removed).toBe(1);
    });
  });
});
