/* HeyChum service worker v24j.
   Navigation: network-first (never a stale app shell).
   Versioned app.js/styles.css (?v=...) and the pinned Firebase
   CDN files are immutable URLs, so they are cache-first: repeat
   opens skip the network for ~360 KB gzip of JS/CSS.
   A new deploy bumps ?v=, which is a cache miss -> fresh fetch. */
const HC_SW_VERSION = "v24j";
const CACHE = "heychum-v24j-" +
  (self.location.pathname.includes("/chat/") ? "chat" : "root") + "-static";
const STATIC = [
  "./",
  "index.html",
  "app.js?v=20261223v24j",
  "styles.css?v=20261223v24j",
  "terms.html",
  "privacy.html",
  "offline.html",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/logo-mark.png",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js"
];

async function hcVerifiedAdd(cache, u) {
  const res = await fetch(u, { cache: "no-cache" });
  if (!res.ok) throw new Error("precache " + u + " " + res.status);
  if (String(u).includes("app.js")) {
    const t = await res.clone().text();
    if (!t.includes('HC_VERSION = "' + HC_SW_VERSION + '"'))
      throw new Error("stale app.js during deploy");
  }
  if (String(u).includes("styles.css")) {
    const t = await res.clone().text();
    if (!t.includes("HeyChum styles " + HC_SW_VERSION))
      throw new Error("stale styles.css during deploy");
  }
  await cache.put(u, res);
}
self.addEventListener("install", (event) => {
  const CORE = STATIC.filter((u) =>
    u === "./" || u === "index.html" || u.startsWith("app.js") ||
    u.startsWith("styles.css"));
  const OPTIONAL = STATIC.filter((u) => !CORE.includes(u));
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await Promise.all(CORE.map((u) => hcVerifiedAdd(cache, u)));
    await Promise.allSettled(OPTIONAL.map((u) => cache.add(u)));
  }));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only delete THIS scope's old caches: root activating must
    // never delete /chat/ cache under its live worker (or reverse).
    const scopeSuffix = self.location.pathname.includes("/chat/")
      ? "-chat-static" : "-root-static";
    await Promise.all(keys.filter((k) => k.startsWith("heychum-") &&
      k.endsWith(scopeSuffix) && k !== CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await Promise.race([fetch(request),
      new Promise((_, reject) => setTimeout(
        () => reject(new Error("timeout")), 8000))]);
    if (fresh && fresh.ok) {
      // Canonical shell key: ?ref=/?post= must not grow cache.
      const key = request.mode === "navigate" ? "index.html" : request;
      cache.put(key, fresh.clone()).catch(() => {});
      return fresh;
    }
    if (fresh && fresh.status >= 500) throw new Error("server");
    return fresh;
  } catch (err) {
    const isAppPath = /\/(chat\/?|index\.html)?$/.test(new URL(request.url).pathname);
    const cached = await cache.match(request, { ignoreSearch: false }) ||
      await cache.match(request, { ignoreSearch: true }) ||
      (isAppPath ? await cache.match("index.html", { ignoreSearch: true }) ||
        await cache.match("./", { ignoreSearch: true }) : null);
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    throw err;
  }
}
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh && fresh.ok)
    cache.put(request, fresh.clone()).catch(() => {});
  return fresh;
}
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Pinned Firebase compat SDK on gstatic: immutable, cache-first.
  if (url.hostname === "www.gstatic.com" &&
      url.pathname.startsWith("/firebasejs/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (url.origin !== self.location.origin) return; // Firebase RTDB: network only
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, "offline.html"));
    return;
  }
  // Versioned assets are immutable per ?v= stamp.
  if (/\/(app\.js|styles\.css)$/.test(url.pathname) &&
      url.searchParams.has("v")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (/\/(app\.js|styles\.css)$/.test(url.pathname) ||
      url.pathname.endsWith(".html")) {
    event.respondWith(networkFirst(req));
    return;
  }
  if (url.pathname.includes("/icons/") || url.pathname.endsWith("manifest.webmanifest")) {
    event.respondWith(cacheFirst(req));
  }
});
