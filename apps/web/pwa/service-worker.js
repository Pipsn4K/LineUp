const cachePrefix = `lineup-assets:${self.registration.scope}:`;
const cacheName = cachePrefix + buildVersion;
const assets = new Set(assetPaths.map((path) => new URL(path, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(cacheName).then((cache) =>
      cache.addAll([...assets].map((url) => new Request(url, { cache: "reload" }))),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Only serve the exact files produced by this build. Pages and API calls use the network.
  if (request.method !== "GET" || request.mode === "navigate" || !assets.has(request.url)) return;

  event.respondWith(
    caches.open(cacheName).then((cache) => cache.match(request)).then((response) =>
      response ?? fetch(request),
    ),
  );
});
