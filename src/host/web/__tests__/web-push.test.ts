import assert from "node:assert/strict";
import * as nodeCrypto from "node:crypto";
import {
  createWebPushService,
  encryptPushPayload,
  generateVapidKeys,
  pushSubscriptionId,
  type WebPushState,
} from "../web-push";

const crypto = globalThis.crypto;

function memoryStore(initial: WebPushState | null) {
  let state = initial;
  return {
    store: {
      async load() {
        return state;
      },
      async save(next: WebPushState | null) {
        state = next;
      },
    },
    getState: () => state,
  };
}

/** ECDH P-256 + AES-128 auth material shaped like a browser PushSubscription. */
function fakeSubscription() {
  const ecdh = nodeCrypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = ecdh.publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const raw = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(jwk.x, "base64url"),
    Buffer.from(jwk.y, "base64url"),
  ]);
  return {
    endpoint: "https://push.example.net/subscriptions/1",
    p256dh: raw.toString("base64url"),
    auth: nodeCrypto.randomBytes(16).toString("base64url"),
  };
}

async function verifyVapidJwt(
  jwt: string,
  publicKeyB64Url: string,
  audience: string,
): Promise<void> {
  const segments = jwt.split(".");
  assert.equal(segments.length, 3, "a JWS has exactly three base64url segments");
  const [headerB64, payloadB64, signatureB64] = segments;
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  assert.equal(header.alg, "ES256");
  assert.equal(payload.aud, audience);
  assert.ok(payload.exp > payload.nbf);

  const publicBytes = Buffer.from(publicKeyB64Url, "base64url");
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: publicBytes.subarray(1, 33).toString("base64url"),
    y: publicBytes.subarray(33, 65).toString("base64url"),
  };
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new Uint8Array(Buffer.from(signatureB64, "base64url")),
    new Uint8Array(Buffer.from(`${headerB64}.${payloadB64}`, "utf8")),
  );
  assert.ok(valid, "the VAPID JWT must carry a valid ES256 signature");
}

describe("web-push", () => {
  it("generates P-256 VAPID keys in the raw wire format", () => {
    const keys = generateVapidKeys();
    const publicBytes = Buffer.from(keys.publicKey, "base64url");
    assert.equal(publicBytes.length, 65);
    assert.equal(publicBytes[0], 0x04);
    assert.equal(Buffer.from(keys.privateKey, "base64url").length, 32);
    assert.equal(pushSubscriptionId("a") !== pushSubscriptionId("b"), true);
  });

  it("round-trips the AES-128-GCM encrypted payload", async () => {
    const auth = nodeCrypto.randomBytes(16).toString("base64url");
    const plaintext = JSON.stringify({ kind: "notification", title: "Done" });
    const encrypted = await encryptPushPayload(plaintext, auth);
    assert.ok(encrypted.length > 12 + 16);
    const iv = new Uint8Array(encrypted.subarray(0, 12));
    const ciphertext = new Uint8Array(encrypted.subarray(12));
    const key = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(Buffer.from(auth, "base64url")),
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    assert.equal(new TextDecoder().decode(decrypted), plaintext);
  });

  it("subscribes, dispatches with valid VAPID headers, and prunes dead subscriptions", async () => {
    const { store, getState } = memoryStore(null);
    const sent: Array<{ url: string; init: RequestInit }> = [];
    let nextStatus = 200;
    const fetchImpl = async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return new Response(null, { status: nextStatus });
    };
    const service = createWebPushService({ store, fetchImpl });
    await service.initialize();
    const publicKey = service.vapidPublicKey();
    assert.ok(publicKey.length >= 80);

    const sub = fakeSubscription();
    await service.subscribe({ ...sub, userAgent: "vitest" });
    const records = await service.subscriptions();
    assert.equal(records.length, 1);
    assert.equal(records[0].endpoint, new URL(sub.endpoint).href);
    assert.equal(records[0].userAgent, "vitest");

    // Reject malformed input instead of storing it.
    await service.subscribe({
      endpoint: "http://insecure.example.net/x",
      p256dh: sub.p256dh,
      auth: sub.auth,
    });
    await service.subscribe({
      endpoint: sub.endpoint,
      p256dh: "!!not-base64url!!",
      auth: sub.auth,
    });
    assert.equal((await service.subscriptions()).length, 1);

    const result = await service.dispatch({
      kind: "notification",
      id: "note-1",
      title: "Task finished",
      body: "The summary is ready.",
      taskId: "task-9",
    });
    assert.deepEqual(result, { sent: 1, pruned: 0 });
    const first = sent[0];
    assert.equal(first.url, new URL(sub.endpoint).href);
    const headers = first.init.headers as Record<string, string>;
    assert.match(headers["Crypto-Key"], new RegExp(`^p256ecdsa=${publicKey}$`));
    assert.equal(headers["Content-Encoding"], "aes128");
    assert.equal(headers.TTL, "2419200");
    assert.equal(headers["Content-Length"], String((first.init.body as Uint8Array).length));
    await verifyVapidJwt(
      headers.Authorization.replace(/^Bearer /, ""),
      publicKey,
      "https://push.example.net",
    );

    // A 404 is a gone subscription: it is pruned from the store.
    nextStatus = 404;
    const pruned = await service.dispatch({
      kind: "notification",
      id: "n2",
      title: "t",
      body: "b",
    });
    assert.equal(pruned.pruned, 1);
    assert.equal((await getState()!.subscriptions).length, 0);

    await service.unsubscribe(sub.endpoint);
    assert.equal((await service.subscriptions()).length, 0);
  });

  it("keeps the wire payload under the 4096-byte cap", async () => {
    const { store, getState } = memoryStore(null);
    let bodyBytes = 0;
    const fetchImpl = async (_url: string, init: RequestInit) => {
      bodyBytes = (init.body as Uint8Array).length;
      return new Response(null, { status: 200 });
    };
    const service = createWebPushService({ store, fetchImpl });
    await service.initialize();
    const sub = fakeSubscription();
    await service.subscribe(sub);
    const huge = "x".repeat(20_000);
    await service.dispatch({ kind: "notification", id: "n3", title: huge, body: huge });
    assert.ok(bodyBytes <= 4096, `encrypted payload exceeded the cap: ${bodyBytes}`);
    assert.equal(
      (await getState()!.subscriptions).length,
      1,
      "transient failures keep the subscription",
    );
  });
});
