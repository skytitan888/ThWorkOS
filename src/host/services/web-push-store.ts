/**
 * Persists VAPID keys and browser push subscriptions in the host's encrypted
 * settings, so neither the private key nor the push credentials ever touch
 * plaintext SQLite, logs, or IPC. Same lazy-repository pattern as the
 * browser session store.
 */
import {
  DELETE_SECURE_SETTINGS,
  SecureSettingsRepository,
} from "../../electron/database/SecureSettingsRepository";
import type { WebPushState, WebPushStore } from "../web/web-push";

const CATEGORY = "web-push" as const;
const STATE_VERSION = 1;

interface StoredWebPush {
  version: number;
  state: WebPushState;
}

function readState(value: unknown): WebPushState | null {
  if (!value || typeof value !== "object") return null;
  const stored = value as Partial<StoredWebPush>;
  if (stored.version !== STATE_VERSION || !stored.state) return null;
  const state = stored.state as WebPushState;
  if (
    state.version !== STATE_VERSION ||
    typeof state.vapid?.publicKey !== "string" ||
    state.vapid.publicKey.length === 0 ||
    typeof state.vapid.privateKey !== "string" ||
    state.vapid.privateKey.length === 0 ||
    !Array.isArray(state.subscriptions)
  ) {
    return null;
  }
  // Keep only structurally sound records; a corrupted entry is dropped, not fatal.
  state.subscriptions = state.subscriptions.filter(
    (record) =>
      record &&
      typeof record.id === "string" &&
      typeof record.endpoint === "string" &&
      typeof record.p256dh === "string" &&
      typeof record.auth === "string" &&
      typeof record.createdAt === "number" &&
      typeof record.consecutiveFailures === "number",
  );
  return state;
}

export function createWebPushStore(): WebPushStore {
  const settings = () => SecureSettingsRepository.getInstance();
  return {
    async load() {
      return readState(settings().load(CATEGORY));
    },
    async save(next) {
      settings().update(
        CATEGORY,
        (current) => {
          if (!next) return DELETE_SECURE_SETTINGS;
          const stored = readState(current);
          if (stored && JSON.stringify(stored) === JSON.stringify(next)) {
            return undefined; // No change; avoid churning encrypted rows.
          }
          return { version: STATE_VERSION, state: next } satisfies StoredWebPush;
        },
        { replaceUnreadable: true },
      );
    },
  };
}
