const CACHE_NAME = "dot-ble-diagnostics-v12";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=2", "./app.js?v=12", "./precision.js?v=12", "./capture.js?v=6", "./ble-utils.js?v=11", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.delete("dot-ble-diagnostics-v11"),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
