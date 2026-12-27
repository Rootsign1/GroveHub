const CACHE_NAME = 'grovehub-cache-v3';

const ASSETS = [
  // Root GroveHub shell
  './',
  './index.html',
  './manifest.json',
  './assets/icons/icon.svg',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-512.png',
  './src/css/hub.css',
  './src/js/hub-bus.js',
  './src/js/hub-app.js',

  // 森屿 (GroveDay)
  './apps/groveday/index.html',
  './apps/groveday/assets/icons/icon.svg',
  './apps/groveday/assets/icons/apple-touch-icon.png',
  './apps/groveday/assets/icons/icon-512.png',
  './apps/groveday/src/css/style.css',
  './apps/groveday/src/js/models.js',
  './apps/groveday/src/js/storage.js',
  './apps/groveday/src/js/sync-gist.js',
  './apps/groveday/src/js/audio.js',
  './apps/groveday/src/js/forest-layout.js',
  './apps/groveday/src/js/forest-canvas.js',
  './apps/groveday/src/js/timer.js',
  './apps/groveday/src/js/stats.js',
  './apps/groveday/src/js/app.js',
  './apps/groveday/src/js/hub-bridge.js',

  // 燃林 (GroveFit)
  './apps/grovefit/index.html',
  './apps/grovefit/src/css/fit.css',
  './apps/grovefit/src/js/models.js',
  './apps/grovefit/src/js/catalog.js',
  './apps/grovefit/src/js/calorie-engine.js',
  './apps/grovefit/src/js/storage.js',
  './apps/grovefit/src/js/stats.js',
  './apps/grovefit/src/js/crypto.js',
  './apps/grovefit/src/js/sync-gist.js',
  './apps/grovefit/src/js/sync-groveday.js',
  './apps/grovefit/src/js/app.js',

  // 栖页 (GroveRead)
  './apps/groveread/index.html',
  './apps/groveread/assets/icons/icon.svg',
  './apps/groveread/assets/icons/apple-touch-icon.png',
  './apps/groveread/assets/icons/icon-512.png',
  './apps/groveread/src/css/style.css',
  './apps/groveread/src/css/reader.css',
  './apps/groveread/src/css/reader-draw.css',
  './apps/groveread/src/js/models.js',
  './apps/groveread/src/js/storage.js',
  './apps/groveread/src/js/crypto.js',
  './apps/groveread/src/js/zip.js',
  './apps/groveread/src/js/parser-epub.js',
  './apps/groveread/src/js/parser-txt.js',
  './apps/groveread/src/js/book-engine.js',
  './apps/groveread/src/js/timer.js',
  './apps/groveread/src/js/stats.js',
  './apps/groveread/src/js/sync-gist.js',
  './apps/groveread/src/js/sync-repo.js',
  './apps/groveread/src/js/sync-groveday.js',
  './apps/groveread/src/js/reader-draw.js',
  './apps/groveread/src/js/reader-view.js',
  './apps/groveread/src/js/app.js',
  './apps/groveread/src/js/hub-bridge.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(event.request.url);
  } catch (_) {
    return;
  }

  // Strictly skip any cross-origin request (never intercept or cache https://api.github.com)
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          return caches.match(event.request, { ignoreSearch: true }).then((alt) => {
            if (alt) return alt;
            if (event.request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return undefined;
          });
        })
      )
  );
});
