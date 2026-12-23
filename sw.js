/* HeyChum service worker v23c.
   Navigation: network-first (never a stale app shell).
   Versioned app.js/styles.css (?v=...) and the pinned Firebase
   CDN files are immutable URLs, so they are cache-first: repeat
   opens skip the network for ~360 KB gzip of JS/CSS.
   A new deploy bumps ?v=, which is a cache miss -> fresh fetch. */
const CACHE = "heychum-v23c-static";
const STATIC = [
  "offline.html",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/logo-mark.png"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(STATIC)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("heychum-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) await cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: false }) ||
      await cache.match(request, { ignoreSearch: true }) ||
      await cache.match("index.html", { ignoreSearch: true }) ||
      await cache.match("./", { ignoreSearch: true });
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
  if (fresh && (fresh.ok || fresh.type === "opaque"))
    await cache.put(request, fresh.clone());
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
