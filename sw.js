/* Shellfall service worker: caches everything so the game plays offline.
   VERSION and ASSETS are rewritten by tools/build.mjs on every release. */
const VERSION = 'a14b535822';
const CACHE = 'score-storm-' + VERSION;
const ASSETS = [
  "./",
  "./css/style.css",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-16.png",
  "./icons/favicon-32.png",
  "./icons/icon-152.png",
  "./icons/icon-167.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/icon.svg",
  "./icons/startup/launch-1125x2436.png",
  "./icons/startup/launch-1170x2532.png",
  "./icons/startup/launch-1179x2556.png",
  "./icons/startup/launch-1206x2622.png",
  "./icons/startup/launch-1242x2688.png",
  "./icons/startup/launch-1260x2736.png",
  "./icons/startup/launch-1284x2778.png",
  "./icons/startup/launch-1290x2796.png",
  "./icons/startup/launch-1320x2868.png",
  "./icons/startup/launch-750x1334.png",
  "./icons/startup/launch-828x1792.png",
  "./index.html",
  "./js/achievements.js",
  "./js/ambient.js",
  "./js/audio.js",
  "./js/config.js",
  "./js/fx.js",
  "./js/game.js",
  "./js/haptics.js",
  "./js/legacy.js",
  "./js/main.js",
  "./js/maps.js",
  "./js/menuscene.js",
  "./js/playscene.js",
  "./js/rng.js",
  "./js/segments.js",
  "./js/sets.js",
  "./js/shells.js",
  "./js/soundpacks.js",
  "./js/storage.js",
  "./js/trails.js",
  "./js/ui.js",
  "./js/view.js",
  "./manifest.webmanifest"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('score-storm-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit; // cache first: instant start, works with no signal
      return fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
