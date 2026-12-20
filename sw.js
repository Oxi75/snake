// Service Worker: hält alle Dateien im Cache, damit das Spiel offline läuft.
// Strategie: sofort aus dem Cache antworten und im Hintergrund aktualisieren
// (Änderungen sind beim nächsten Laden da). VERSION erhöhen, wenn Dateien wegfallen/hinzukommen.
const VERSION = 'snake-v4';
const FILES = [
  './',
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/editor-192.png",
  "./assets/icons/editor-512.png",
  "./assets/icons/favicon-32.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/levels/levels.json",
  "./assets/levels/neue-level.json",
  "./assets/sprites/apfel.png",
  "./assets/sprites/body.png",
  "./assets/sprites/herz.png",
  "./assets/sprites/kopf_d.png",
  "./assets/sprites/kopf_l.png",
  "./assets/sprites/kopf_r.png",
  "./assets/sprites/kopf_u.png",
  "./assets/sprites/mauer.png",
  "./assets/sprites/sende_d.png",
  "./assets/sprites/sende_l.png",
  "./assets/sprites/sende_r.png",
  "./assets/sprites/sende_u.png",
  "./css/style.css",
  "./editor.html",
  "./index.html",
  "./js/editor.js",
  "./js/game.js",
  "./js/level.js",
  "./js/main.js",
  "./js/render.js",
  "./js/sound.js",
  "./js/storage.js",
  "./js/ui.js",
  "./manifest.webmanifest"
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const update = fetch(req).then((res) => {
      if (res.ok) cache.put(req.url.split('?')[0], res.clone());
      return res;
    }).catch(() => hit);
    if (hit) { event.waitUntil(update); return hit; }
    return update;
  }));
});
