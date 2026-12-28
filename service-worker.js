const CACHE_NAME = "dot-ble-diagnostics-v33";
const APP_SHELL = ["./", "./index.html", "./styles.css?v=27", "./app.js?v=33", "./target.js?v=33", "./allocation.js?v=32", "./yield.js?v=32", "./recipes.js?v=32", "./pours.js?v=32", "./curve.js?v=32", "./ble-utils.js?v=24", "./manifest.webmanifest?v=32"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all(["v11","v12","v13","v14","v15","v16","v17","v18","v19","v20","v21","v22","v23","v24","v25","v26","v27","v28","v29","v30","v31","v32"].map(v => caches.delete("dot-ble-diagnostics-" + v))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
