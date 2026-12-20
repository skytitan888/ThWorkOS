/* ThWork OS minimal PWA service worker.
 *
 * Dependency-free, runtime-caching worker that makes the web workbench
 * installable and usable offline for static assets. It deliberately does not
 * cache API responses (the live task/approval data must stay current), only
 * same-origin static files and the app-shell navigation.
 *
 * Strategy:
 *  - install/activate: nothing pre-cached (hashed asset names are unknown to a
 *    static worker file); the shell is cached on first fetch.
 *  - fetch: navigation requests go network-first and fall back to the cached
 *    app shell when offline. Same-origin static GET requests are cache-first
 *    with background revalidation. Everything else (API, cross-origin) passes
 *    through untouched.
 */
const CACHE_NAME = "thwork-web-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => event.worker && event.worker.clients.claim()),
  );
});

function isSameOrigin(url) {
  try {
    return new URL(url, self.location.href).origin === self.location.origin;
  } catch {
    return false;
  }
}

function isStatic(url) {
  try {
    const u = new URL(url, self.location.href);
    const path = u.pathname;
    // API/socket routes stay live; only static files are cached.
    if (/\/(api|ws|socket\.io|rpc)\b/i.test(path)) return false;
    return /\.(js|css|map|json|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|eot|webmanifest|txt|html?)$/i.test(
      path + (u.search ? "?" : ""),
    );
  } catch {
    return false;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = request.url;

  const isNavigation = request.mode === "navigate";
  const cacheable = isSameOrigin(url) && (isNavigation || isStatic(url));
  if (!cacheable) return; // API / cross-origin: leave to the network.

  if (isNavigation) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const online = await fetch(request);
          if (online && online.ok) cache.put(request, online.clone());
          return online;
        } catch {
          const cached =
            cache.match("./index.html") ||
            (await cache.match("./")) ||
            (await cache.match(request));
          if (cached) return cached;
          return new Response("Offline", { status: 503, statusText: "Offline" });
        }
      })(),
    );
    return;
  }

  // Static assets: cache-first with stale-while-revalidate semantics.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(request);
      if (hit) {
        // Stale-while-revalidate: serve the cached copy now, and quietly
        // refresh it in the background so the next visit is up to date.
        fetch(request)
          .then((fresh) => {
            if (fresh && fresh.ok) cache.put(request, fresh.clone());
          })
          .catch(() => {});
        return hit;
      }
      const online = await fetch(request);
      if (online && online.ok) cache.put(request, online.clone());
      return online;
    })(),
  );
});
