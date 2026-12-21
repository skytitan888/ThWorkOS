/**
 * Browser side of ThWork PWA Web Push: permission + pushManager.subscribe
 * against the host's VAPID key, registered over the browser session's push
 * routes. The service worker (sw.js) turns pushes into notifications.
 */
import { webEndpoint } from "./transport";

const SUBSCRIBED_FLAG = "thwork-pwa-push-subscribed";

export type PwaPushStatus =
  | { supported: false; reason: "unsupported" | "insecure" }
  | { supported: true; permission: NotificationPermission; subscribed: boolean };

function readFlag(): boolean {
  try {
    return window.localStorage.getItem(SUBSCRIBED_FLAG) === "1";
  } catch {
    return false;
  }
}

function writeFlag(value: boolean): void {
  try {
    if (value) window.localStorage.setItem(SUBSCRIBED_FLAG, "1");
    else window.localStorage.removeItem(SUBSCRIBED_FLAG);
  } catch {
    // Private mode: the host still keeps the subscription until it dies.
  }
}

export function pwaPushStatus(): PwaPushStatus {
  const insecure =
    typeof location !== "undefined" &&
    location.protocol !== "https:" &&
    location.hostname !== "localhost" &&
    location.hostname !== "127.0.0.1";
  if (
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator) ||
    typeof PushManager === "undefined" ||
    typeof Notification === "undefined" ||
    insecure
  ) {
    return { supported: false, reason: insecure ? "insecure" : "unsupported" };
  }
  return {
    supported: true,
    permission: Notification.permission,
    subscribed: readFlag(),
  };
}

async function vapidKeyBytes(publicKeyB64Url: string): Promise<BufferSource> {
  const raw = Uint8Array.from(atob(publicKeyB64Url.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
  // PushManager wants the raw 65-byte P-256 point, not the JWK encoding.
  return raw.buffer as ArrayBuffer;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.getRegistration();
  } catch {
    return null;
  }
}

async function postSubscription(
  url: "push/subscribe" | "push/unsubscribe",
  body: Record<string, unknown>,
  csrfToken: string,
): Promise<void> {
  await fetch(webEndpoint(url).toString(), {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-CoWork-CSRF": csrfToken },
    body: JSON.stringify(body),
  });
}

/**
 * Ask permission (when needed) and register a push subscription with the host.
 * Resolves true when a subscription is live. Denials never throw — the caller
 * shows its off-state instead.
 */
export async function pwaPushSubscribe(
  publicKeyB64Url: string,
  csrfToken: string,
): Promise<boolean> {
  if (!publicKeyB64Url) return false;
  const registration = await getRegistration();
  if (!registration?.pushManager) return false;

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") return false;

  const applicationServerKey = await vapidKeyBytes(publicKeyB64Url);
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  }
  const raw = subscription.toJSON();
  await postSubscription(
    "push/subscribe",
    {
      endpoint: raw.endpoint,
      expirationTime: raw.expirationTime ?? null,
      keys: { p256dh: raw.keys?.p256dh, auth: raw.keys?.auth },
    },
    csrfToken,
  );
  writeFlag(true);
  return true;
}

/** Drop the local subscription and tell the host. */
export async function pwaPushUnsubscribe(csrfToken: string): Promise<void> {
  const registration = await getRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  writeFlag(false);
  if (subscription) {
    await postSubscription("push/unsubscribe", { endpoint: subscription.endpoint }, csrfToken);
    await subscription.unsubscribe().catch(() => undefined);
  }
}
