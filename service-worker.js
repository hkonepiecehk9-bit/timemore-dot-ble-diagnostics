const CACHE_NAME = "dot-ble-diagnostics-v14";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=14", "./app.js?v=14", "./precision.js?v=13", "./capture.js?v=6", "./ble-utils.js?v=13", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all(["v11","v12","v13"].map(v => caches.delete("dot-ble-diagnostics-" + v))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
