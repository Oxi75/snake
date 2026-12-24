// Service Worker: hält alle Dateien einer Version im Cache, damit das Spiel offline läuft.
// Strategie: Cache zuerst. Eine neue Version (anderer VERSION-String) wird im Hintergrund
// vollständig geladen und wartet, bis der Nutzer im Hinweisfenster auf „Aktualisieren“ tippt.
// VERSION und FILES werden von tools/release.py erzeugt (läuft automatisch vor jedem Commit).
const VERSION = 'snake-2.0.2';
// Inhalts-Hash: 5542b5222f8b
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
  "./js/update.js",
  "./manifest.webmanifest"
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) =>
    c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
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
    return hit || fetch(req);
  }));
});
