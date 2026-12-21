/**
 * Web Push for the ThWork PWA companion — VAPID key handling and the browser
 * push wire protocol (JWS ES256 authorization + AES-128-GCM payload), with no
 * third-party dependencies. Subscriptions and keys are persisted by the caller
 * through an injected store (the host wires encrypted settings).
 */
import * as nodeCrypto from "node:crypto";

export interface PushSubscriptionRecord {
  /** SHA-256 hex of the endpoint; the stable per-host subscription identity. */
  id: string;
  endpoint: string;
  /** Base64url ECDH P-256 public key. */
  p256dh: string;
  /** Base64url AES-128-GCM auth key. */
  auth: string;
  userAgent?: string;
  createdAt: number;
  consecutiveFailures: number;
}

export interface WebPushState {
  version: 1;
  vapid: { publicKey: string; privateKey: string };
  subscriptions: PushSubscriptionRecord[];
}

export interface PushNotificationPayload {
  kind: "notification";
  id: string;
  title: string;
  body: string;
  taskId?: string;
  url?: string;
}

export interface WebPushStore {
  load(): Promise<WebPushState | null>;
  save(next: WebPushState | null): Promise<void>;
}

export interface WebPushServiceOptions {
  store: WebPushStore;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  log?: (...args: unknown[]) => void;
  /** Max encrypted payload size (the push services cap it at 4096 bytes). */
  maxPayloadBytes?: number;
  ttlSeconds?: number;
}

export interface WebPushService {
  /** Load persisted state (and mint the VAPID keys on first use). */
  initialize(): Promise<void>;
  /** The VAPID public key (base64url) for `pushManager.subscribe`. Empty until loaded. */
  vapidPublicKey(): string;
  subscribe(input: {
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string;
  }): Promise<void>;
  unsubscribe(endpoint: string): Promise<void>;
  /** Send one notification to every registered subscription. */
  dispatch(payload: PushNotificationPayload): Promise<{ sent: number; pruned: number }>;
  subscriptions(): Promise<PushSubscriptionRecord[]>;
}

const STORE_VERSION = 1;
const MAX_PAYLOAD_BYTES = 4096;
const TTL_SECONDS = 2_419_200; // 28 days: the browser push TTL cap.
const B64URL = /^[A-Za-z0-9_-]+$/;

export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = nodeCrypto.generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const publicJwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const privateJwk = privateKey.export({ format: "jwk" }) as { d: string };
  const rawPublic = Buffer.concat([
    Buffer.from([0x04]),
    base64urlToBytes(publicJwk.x),
    base64urlToBytes(publicJwk.y),
  ]);
  return {
    publicKey: rawPublic.toString("base64url"),
    privateKey: Buffer.from(privateJwk.d, "base64url").toString("base64url"),
  };
}

function base64urlToBytes(value: string): Buffer {
  if (!B64URL.test(value)) throw new Error("Value must be base64url");
  return Buffer.from(value, "base64url");
}

export function pushSubscriptionId(endpoint: string): string {
  return nodeCrypto.createHash("sha256").update(endpoint).digest("hex");
}

function vapidPublicJwk(publicKey: string): { kty: string; crv: string; x: string; y: string } {
  const bytes = base64urlToBytes(publicKey);
  if (bytes.length !== 65 || bytes[0] !== 0x04) {
    throw new Error("The stored VAPID public key is not a P-256 point.");
  }
  return {
    kty: "EC",
    crv: "P-256",
    x: bytes.subarray(1, 33).toString("base64url"),
    y: bytes.subarray(33, 65).toString("base64url"),
  };
}

async function signVapidJwt(
  endpoint: string,
  publicKey: string,
  privateKey: string,
): Promise<string> {
  const serviceOrigin = new URL(endpoint).origin;
  const jwk = vapidPublicJwk(publicKey);
  const key = await subtle().importKey(
    "jwk",
    {
      ...jwk,
      d: base64urlToBytes(privateKey).toString("base64url"),
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", typ: "JWT", crv: "P-256" };
  const payload = {
    iss: "https://thwork-os.local",
    sub: "https://thwork-os.local",
    aud: serviceOrigin,
    nbf: nowSec - 30,
    exp: nowSec + 3_600,
  };
  const signingInput = `${Buffer.from(JSON.stringify(header)).toString("base64url")}.${Buffer.from(
    JSON.stringify(payload),
  ).toString("base64url")}`;
  const signature = await subtle().sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
}

/** AES-128-GCM payload: 12-byte salt (IV) followed by ciphertext + tag. */
export async function encryptPushPayload(payload: string, authKey: string): Promise<Buffer> {
  const key = await subtle().importKey(
    "raw",
    new Uint8Array(base64urlToBytes(authKey)),
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const iv = nodeCrypto.randomBytes(12);
  const encrypted = await subtle().encrypt(
    { name: "AES-GCM", iv: new Uint8Array(iv) },
    key,
    new TextEncoder().encode(payload),
  );
  return Buffer.concat([iv, Buffer.from(encrypted)]);
}

function subtle(): Crypto["subtle"] {
  // Node exposes WebCrypto as globalThis.crypto since 19; one code path for
  // host and browser runtimes.
  const webcrypto = (globalThis as { crypto?: Crypto }).crypto;
  if (!webcrypto?.subtle) throw new Error("WebCrypto is unavailable in this host runtime.");
  return webcrypto.subtle;
}

export function createWebPushService(options: WebPushServiceOptions): WebPushService {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const maxPayloadBytes = options.maxPayloadBytes ?? MAX_PAYLOAD_BYTES;
  const ttl = options.ttlSeconds ?? TTL_SECONDS;
  let state: WebPushState | null = null;
  let loading: Promise<void> | null = null;

  const load = async (): Promise<void> => {
    if (state) return;
    if (!loading) {
      loading = (async () => {
        const stored = await options.store.load();
        if (stored) {
          state = stored;
        } else {
          state = {
            version: STORE_VERSION,
            vapid: generateVapidKeys(),
            subscriptions: [],
          };
          await options.store.save(state).catch((error) => {
            options.log?.("[WebPush] Failed to persist freshly generated keys:", error);
          });
        }
      })();
    }
    await loading;
  };

  const persist = (change: (current: WebPushState) => WebPushState): Promise<void> =>
    (async () => {
      await load();
      state = change(state!);
      await options.store.save(state).catch((error) => {
        options.log?.("[WebPush] Failed to persist state:", error);
      });
    })();

  const sanitizeSubscription = (
    input: { endpoint: string; p256dh: string; auth: string; userAgent?: string },
    now: number,
  ): PushSubscriptionRecord | null => {
    if (!B64URL.test(input.p256dh) || !B64URL.test(input.auth)) return null;
    let endpointUrl: URL;
    try {
      endpointUrl = new URL(input.endpoint);
    } catch {
      return null;
    }
    if (endpointUrl.protocol !== "https:") return null;
    const existing = state?.subscriptions.find((record) => record.endpoint === endpointUrl.href);
    return {
      id: pushSubscriptionId(endpointUrl.href),
      endpoint: endpointUrl.href,
      p256dh: input.p256dh,
      auth: input.auth,
      ...(typeof input.userAgent === "string" && input.userAgent
        ? { userAgent: input.userAgent.slice(0, 200) }
        : {}),
      createdAt: existing?.createdAt ?? now,
      consecutiveFailures: existing?.consecutiveFailures ?? 0,
    };
  };

  return {
    initialize: () => load(),
    vapidPublicKey() {
      return state?.vapid.publicKey ?? "";
    },
    async subscribe(input) {
      await load();
      const record = sanitizeSubscription(input, Date.now());
      if (!record) return;
      await persist((current) => {
        const next = current.subscriptions.filter((r) => r.endpoint !== record.endpoint);
        next.push(record);
        return { ...current, subscriptions: next };
      });
    },
    async unsubscribe(endpoint) {
      await load();
      let target: PushSubscriptionRecord | undefined;
      try {
        target = state?.subscriptions.find((r) => r.endpoint === new URL(endpoint).href);
      } catch {
        target = undefined;
      }
      if (!target) return;
      await persist((current) => ({
        ...current,
        subscriptions: current.subscriptions.filter((r) => r.id !== target!.id),
      }));
    },
    async dispatch(payload) {
      await load();
      if (!state || state.subscriptions.length === 0) return { sent: 0, pruned: 0 };

      const message = {
        kind: "notification" as const,
        id: payload.id,
        title: payload.title,
        body: payload.body,
        ...(payload.taskId ? { taskId: payload.taskId } : {}),
        ...(payload.url ? { url: payload.url } : {}),
      };
      let wire = message;
      let bodyText = JSON.stringify(wire);
      // Keep the wire payload under the push service cap; shrink the copy.
      if (Buffer.byteLength(bodyText) > maxPayloadBytes) {
        wire = { ...message, body: clipBytes(message.body, maxPayloadBytes >> 2) };
        bodyText = JSON.stringify(wire);
        if (Buffer.byteLength(bodyText) > maxPayloadBytes) {
          wire = { ...wire, title: clipBytes(wire.title, maxPayloadBytes >> 3), body: "" };
          bodyText = JSON.stringify(wire);
        }
      }

      const vapid = state.vapid;
      const records = state.subscriptions;
      let sent = 0;
      let pruned = 0;
      await Promise.all(
        records.map(async (record) => {
          try {
            const jwt = await signVapidJwt(record.endpoint, vapid.publicKey, vapid.privateKey);
            const encrypted = await encryptPushPayload(bodyText, record.auth);
            const response = await fetchImpl(record.endpoint, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${jwt}`,
                "Crypto-Key": `p256ecdsa=${vapid.publicKey}`,
                "Content-Encoding": "aes128",
                TTL: String(ttl),
                "Content-Length": String(encrypted.length),
              },
              body: new Uint8Array(encrypted),
            });
            if (response.ok) {
              sent += 1;
              return;
            }
            // Gone, revoked, or invalid credentials: the subscription will not heal itself.
            if ([401, 403, 404, 410].includes(response.status)) {
              pruned += 1;
              await persist((current) => ({
                ...current,
                subscriptions: current.subscriptions.filter((r) => r.id !== record.id),
              }));
              return;
            }
            await persist((current) => ({
              ...current,
              subscriptions: current.subscriptions.map((r) =>
                r.id === record.id ? { ...r, consecutiveFailures: r.consecutiveFailures + 1 } : r,
              ),
            }));
          } catch (error) {
            options.log?.("[WebPush] Push send failed:", error);
          }
        }),
      );
      return { sent, pruned };
    },
    async subscriptions() {
      await load();
      return [...(state?.subscriptions ?? [])];
    },
  };
}

function clipBytes(text: string, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  const buffer = Buffer.from(text, "utf8");
  if (buffer.length <= maxBytes) return text;
  // Buffer.toString drops a dangling partial sequence, keeping the cap.
  return buffer.subarray(0, maxBytes).toString("utf8");
}
