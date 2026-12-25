const CACHE_NAME = "dot-ble-diagnostics-v22";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=22", "./app.js?v=22", "./precision.js?v=15", "./target.js?v=21", "./capture.js?v=6", "./curve.js?v=22", "./ble-utils.js?v=21", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all(["v11","v12","v13","v14","v15","v16","v17","v18","v19","v20","v21"].map(v => caches.delete("dot-ble-diagnostics-" + v))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
