/* Minimal service worker: makes the app installable, caches NOTHING (stale caches broke updates once).
   It also wipes caches left by older versions of this file. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", () => {
  /* no respondWith: the browser handles every request itself */
});
