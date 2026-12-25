// IITGN Walk service worker — offline PWA support.
//
// Strategy overview:
//   • Precache: app shell entry ("/"), manifest, logo.
//   • Static assets (/_next/static/*, images, fonts, css, js): cache-first —
//     these are content-hashed by Next.js, so caching aggressively is safe.
//   • Navigations (HTML): network-first, falling back to the cached app shell
//     when offline. Never caches non-GET.
//   • Read-only GET APIs (locations, profiles, analytics, journeys, weather,
//     campus): network-first with stale-cache fallback, and successful
//     responses are cached (bounded by an LRU-style cap).
//   • Everything else (POST/PATCH, map tiles from third-party tile servers):
//     passed through to the network — no caching, no offline queue.
//
// Version bumps: change CACHE_VERSION when the strategy changes so old
// caches are cleaned up on activation.

const CACHE_VERSION = "v2";
const SHELL_CACHE = `shell-${CACHE_VERSION}`;
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const API_CACHE = `api-${CACHE_VERSION}`;
const API_CACHE_CAP = 60; // max entries kept in the API cache

const PRECACHE_URLS = [
  "/",
  "/manifest.json",
  "/logo.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/opengraph.png",
];

// API prefixes whose GET responses are safe to serve offline.
// Write endpoints (journeys POST/PATCH, route-compute, tts) are excluded —
// they need fresh data and must never be served stale.
const CACHEABLE_API_PREFIXES = [
  "/api/locations",
  "/api/profiles",
  "/api/analytics",
  "/api/journeys",
  "/api/journey",
  "/api/weather",
  "/api/campus",
  "/api/events",
  "/api/announcements",
  "/api/campus-activity",
];

const STATIC_EXT_RE =
  /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|woff2?|ttf|otf|json)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => ![SHELL_CACHE, STATIC_CACHE, API_CACHE].includes(k))
        .map((k) => caches.delete(k)),
    );
    await self.clients.claim();
  })());
});

/** Trim the API cache to the most recent API_CACHE_CAP entries. */
async function trimApiCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= API_CACHE_CAP) return;
  // keys() is insertion-ordered → drop the oldest.
  await Promise.all(keys.slice(0, keys.length - API_CACHE_CAP).map((k) => cache.delete(k)));
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
      if (cacheName === API_CACHE) trimApiCache(cache);
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

function isCacheableApi(url) {
  return CACHEABLE_API_PREFIXES.some((p) => url.pathname.startsWith(p));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // third-party (tiles, etc.): pass through

  // Navigations: network-first, offline fallback to cached shell.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          const cache = await caches.open(SHELL_CACHE);
          cache.put("/", response.clone());
          return response;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match("/")) || Response.error();
        }
      })(),
    );
    return;
  }

  // Next.js static bundles + other static assets: cache-first.
  if (url.pathname.startsWith("/_next/static/") || STATIC_EXT_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Read-only API GETs: network-first with stale fallback.
  if (isCacheableApi(url)) {
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }
  // Everything else: default network behavior.
});
