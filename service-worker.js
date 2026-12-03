// Network-first: while online, every visit fetches the newest files (and refreshes the cache), so a new deploy
// shows up without anyone bumping a version number. When offline, the cached copies are used.
// Bump CACHE only to force old caches to be deleted (e.g. after removing files).
const CACHE = 'esdrills-v6';
const CORE = [
  './', './index.html', './manifest.webmanifest', './service-worker.js', './CREDITS.md',
  './app/main.js', './app/checker.js', './app/content.js', './app/state.js', './app/learning-aids.js', './app/reader.js', './app/reader-runtime.js', './app/reader-data.js', './app/render.js', './app/explanation-view.js', './app/styles.css',
  './icons/icon.svg',
  './data/curriculum.json', './data/concepts.json', './data/sentences.json', './data/error_rules.json', './data/reader/samples.json', './data/reader/manifest.json',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then(async (response) => {
      if (response.ok) {
        const copy = response.clone();
        try {
          await caches.open(CACHE).then((cache) => cache.put(request, copy));
        } catch { /* Keep the network response usable if browser storage is full or unavailable. */ }
      }
      return response;
    }).catch(() => caches.match(request).then((cached) => {
      if (cached) return cached;
      // Only page navigations may fall back to the app shell; a missing data/script file must stay an error
      // instead of silently returning HTML.
      if (request.mode === 'navigate') return caches.match('./index.html');
      return Response.error();
    })),
  );
});
