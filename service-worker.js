const CACHE_NAME = "dot-ble-diagnostics-v29";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=27", "./app.js?v=29", "./target.js?v=29", "./recipes.js?v=29", "./pours.js?v=29", "./curve.js?v=23", "./ble-utils.js?v=24", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all(["v11","v12","v13","v14","v15","v16","v17","v18","v19","v20","v21","v22","v23","v24","v25","v26","v27","v28"].map(v => caches.delete("dot-ble-diagnostics-" + v))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
