/* Offline shell: app files are cached, API data is always fetched fresh (it is private). */
const CACHE = "rodoslovnaya-shell-v2";
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./manifest.webmanifest", "./favicon.svg"])));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  // Hashed files of an old build are gone after a deploy: never serve a failed fetch as if it were the file.
  // Pages: network first, fall back to the cached shell. Assets: cache first.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req, { cache: "no-cache" }).catch(() => caches.match("./")));
    return;
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
