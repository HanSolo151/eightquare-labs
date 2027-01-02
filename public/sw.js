const STATIC_CACHE = "eightsquare-static-v1";
const MODEL_CACHE = "eightsquare-maia-models-v1";
const PRIVATE_CACHE = "eightsquare-spar-private-v1";
const MODEL_PATHS = new Set(["/models/maia2_rapid_fp16.onnx"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll(["/offline.html", "/offline-shell.js"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith("eightsquare-static-") && name !== STATIC_CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "CLEAR_PRIVATE_SPAR_CACHE") {
    event.waitUntil(caches.delete(PRIVATE_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () =>
      await caches.match("/offline.html") ?? new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } })));
    return;
  }

  if (url.pathname.startsWith("/__offline_spar__/")) {
    event.respondWith(caches.open(PRIVATE_CACHE).then(async (cache) =>
      await cache.match(request) ?? new Response("Position is not cached on this device.", { status: 404 })));
    return;
  }

  const model = MODEL_PATHS.has(url.pathname);
  const offlineScript = url.pathname === "/offline-shell.js";
  if (!model && !offlineScript && !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(model ? MODEL_CACHE : STATIC_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  })());
});
