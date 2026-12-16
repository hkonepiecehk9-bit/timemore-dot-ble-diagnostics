const CACHE_NAME = "dot-ble-diagnostics-v5";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=2", "./app.js?v=5", "./ble-utils.js?v=5", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all(["dot-ble-diagnostics-v1","dot-ble-diagnostics-v2","dot-ble-diagnostics-v3","dot-ble-diagnostics-v4"].map(key => caches.delete(key))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
