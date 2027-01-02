/* HeyChum service worker v29a.
   Navigation: network-first (never a stale app shell).
   Versioned app.js/styles.css (?v=...) and the pinned Firebase
   CDN files are immutable URLs, so they are cache-first: repeat
   opens skip the network for ~360 KB gzip of JS/CSS.
   A new deploy bumps ?v=, which is a cache miss -> fresh fetch. */
const HC_SW_VERSION = "v29a";
const CACHE = "heychum-" + HC_SW_VERSION + "-" + // v28s
  (self.location.pathname.includes("/chat/") ? "chat" : "root") + "-static";
const STATIC = [
  "./",
  "index.html",
  "app.js?v=20270101v29a",
  "styles.css?v=20270101v29a",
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
  "icons/mascot.webp",
  "icons/mascot-full.webp",
  "gifts/super-bike.webp",
  "gifts/supercar.webp",
  "gifts/luxury-watch.webp",
  "gifts/helicopter.webp",
  "gifts/golden-lion.webp",
  "gifts/yacht.webp",
  "gifts/royal-castle.webp",
  "gifts/plane.webp",
  "gifts/golden-dragon.webp",
  "gifts/private-jet.webp",
  "gifts/private-island.webp",
  "sounds/golden-lion-roar.mp3?v=20261230v27s",
  "sounds/golden-dragon-roar.mp3?v=20261230v27s",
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
  if (u === "./" || String(u).includes("index.html")) {
    // v24k: never precache a stale shell as the new version —
    // install fails instead and the old worker keeps serving.
    const t = await res.clone().text();
    if (!t.includes(HC_SW_VERSION))
      throw new Error("stale index.html during deploy");
  }
  await cache.put(u, res);
}
self.addEventListener("install", (event) => {
  const CORE = STATIC.filter((u) =>
    u === "./" || u === "index.html" || u.startsWith("app.js") ||
    u.startsWith("styles.css") || u === "offline.html" ||
    u === "terms.html" || u === "privacy.html" ||
    u === "manifest.webmanifest" ||
    u === "icons/icon-192.png" || u === "icons/logo-mark.png" ||
    u === "icons/mascot.webp" || u === "icons/mascot-full.webp" ||
    u.includes("gstatic.com/firebasejs/"));
  const OPTIONAL = STATIC.filter((u) => !CORE.includes(u));
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await Promise.all(CORE.map((u) => hcVerifiedAdd(cache, u)));
    // v27r: Firebase + logo + policy pages are CORE, so the
    // first offline reopen is not a dead splash. Remaining
    // OPTIONAL assets runtime-cache on first use.
    await Promise.allSettled(OPTIONAL.map((u) =>
      hcVerifiedAdd(cache, u)));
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
  // v24k: page asks the WAITING worker its version so the
  // update-dismiss key is per worker version, not per page.
  if (event.data && event.data.type === "HC_VERSION_QUERY" &&
      event.ports && event.ports[0])
    event.ports[0].postMessage(
      { type: "HC_VERSION", version: HC_SW_VERSION });
});
/* v24x: during deploy propagation a navigation can return
   the OLD shell; caching it under this version poisons the
   offline shell. Cache only a shell carrying this version;
   the fresh response is still returned either way. */
async function hcShellCacheable(res) {
  try {
    const t = await res.clone().text();
    return t.includes(HC_SW_VERSION);
  } catch (e) { return false; }
}
async function networkFirst(request, fallbackUrl, event) {
  const cache = await caches.open(CACHE);
  const fetchPromise = fetch(request);
  // v24r: if the 8s race times out and cached shell is served,
  // still cache the late fresh shell in the background.
  if (event && event.waitUntil) event.waitUntil(
    fetchPromise.then(async (late) => {
      if (!late || !late.ok || request.mode !== "navigate") return;
      const path = new URL(request.url).pathname;
      const scopePath = new URL(self.registration.scope).pathname;
      const isAppShell = scopePath === "/chat/"
        ? /^\/chat\/(index\.html)?$/.test(path)
        : /^\/(index\.html)?$/.test(path);
      if (isAppShell && await hcShellCacheable(late))
        await Promise.all([
          cache.put("index.html", late.clone()),
          cache.put("./", late.clone())]).catch(() => {});
    }).catch(() => {}));
  try {
    // v25r: repeat opens serve the cached shell after ~1.2s on
    // slow data (update banner handles new versions); first
    // opens with no cache still wait up to 8s.
    const hasShell = !!(await cache.match("index.html",
      { ignoreSearch: true }).catch(() => null));
    const fresh = await Promise.race([fetchPromise,
      new Promise((_, reject) => setTimeout(
        () => reject(new Error("timeout")), hasShell ? 1200 : 8000))]);
    if (fresh && fresh.ok) {
      // v24m: only the APP shell gets the canonical key.
      // Terms/Privacy navigations used to overwrite it, so
      // opening HeyChum offline showed the Terms page.
      const path = new URL(request.url).pathname;
      const scopePath = new URL(self.registration.scope).pathname;
      const isAppShell = scopePath === "/chat/"
        ? /^\/chat\/(index\.html)?$/.test(path)
        : /^\/(index\.html)?$/.test(path);
      if (request.mode !== "navigate" || isAppShell) {
        if (request.mode === "navigate") {
          // v24n: refresh BOTH shell keys ("./" precache used to
          // serve a stale shell offline) and await the writes.
          // v24x: only if this shell carries HC_SW_VERSION.
          if (await hcShellCacheable(fresh))
            await Promise.all([
              cache.put("index.html", fresh.clone()),
              cache.put("./", fresh.clone())]).catch(() => {});
        } else {
          await cache.put(request, fresh.clone()).catch(() => {});
        }
      } else {
        // Terms/Privacy refresh under their OWN url only.
        await cache.put(request, fresh.clone()).catch(() => {});
      }
      return fresh;
    }
    if (fresh && (fresh.status >= 500 || fresh.status === 404)) throw new Error("server"); // v25t deploy 404 -> cached shell
    return fresh;
  } catch (err) {
    const reqPath = new URL(request.url).pathname;
    const scopePath2 = new URL(self.registration.scope).pathname;
    const isAppPath = scopePath2 === "/chat/"
      ? /^\/chat\/(index\.html)?$/.test(reqPath)
      : /^\/(index\.html)?$/.test(reqPath);
    // v24n: app path prefers refreshed index.html over "./".
    const cached = isAppPath
      ? await cache.match("index.html", { ignoreSearch: true }) ||
        await cache.match("./", { ignoreSearch: true }) ||
        await cache.match(request, { ignoreSearch: true })
      : await cache.match(request, { ignoreSearch: false }) ||
        await cache.match(request, { ignoreSearch: true });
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
  if (fresh && fresh.ok) {
    // v24k: verify version markers before caching app assets.
    // During deploy propagation a ?v=<new> URL can still return
    // the old file; caching it would poison this version's
    // cache until the next deploy. Serve it, but do not store.
    let cacheable = true;
    try {
      const path = new URL(request.url).pathname;
      if (/\/app\.js$/.test(path)) {
        const t = await fresh.clone().text();
        cacheable = t.includes('HC_VERSION = "' + HC_SW_VERSION + '"');
      } else if (/\/styles\.css$/.test(path)) {
        const t = await fresh.clone().text();
        cacheable = t.includes("HeyChum styles " + HC_SW_VERSION);
      }
    } catch (e) { cacheable = false; }
    if (cacheable)
      await cache.put(request, fresh.clone()).catch(() => {});
  }
  return fresh;
}
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return; // v25t: never cache 206 video
  const url = new URL(req.url);
  // Pinned Firebase compat SDK on gstatic: immutable, cache-first.
  if (url.hostname === "www.gstatic.com" &&
      url.pathname.startsWith("/firebasejs/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (url.origin !== self.location.origin) return; // Firebase RTDB: network only
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, "offline.html", event));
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
    event.respondWith(networkFirst(req, null, event));
    return;
  }
  // v27i: gift images runtime-cache too (were network-only,
  // so premium gifts re-downloaded / broke offline).
  if (url.pathname.includes("/icons/") || url.pathname.includes("/frames/") || url.pathname.includes("/gifts/") || url.pathname.includes("/sounds/") || url.pathname.includes("/videos/") ||
      url.pathname.endsWith("manifest.webmanifest")) {
    event.respondWith(cacheFirst(req));
  }
});
