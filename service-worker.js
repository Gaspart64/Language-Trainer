const CACHE = 'esdrills-v4';
const CORE = [
  './', './index.html', './manifest.webmanifest', './service-worker.js',
  './app/main.js', './app/checker.js', './app/content.js', './app/state.js', './app/learning-aids.js', './app/styles.css',
  './icons/icon.svg',
  './data/curriculum.json', './data/concepts.json', './data/sentences.json', './data/error_rules.json',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match('./index.html'))));
});
