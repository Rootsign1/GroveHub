const CACHE_NAME = 'grovehub-cache-v6';
const NAV_TIMEOUT_MS = 3000;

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
      .then((cache) =>
        Promise.all(
          ASSETS.map((asset) =>
            fetch(new Request(asset, { cache: 'reload' })).then((response) => {
              if (!response || !response.ok) {
                throw new Error('Precache failed for ' + asset + ' (HTTP ' + (response ? response.status : 0) + ')');
              }
              return cache.put(asset, response);
            })
          )
        )
      )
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

function isNavigationOrHtml(request, url) {
  if (request.mode === 'navigate') return true;
  const pathname = url.pathname || '';
  return pathname.endsWith('.html') || pathname.endsWith('/');
}

function isStaticSubresource(url) {
  return /\.(?:js|css|svg|png|json)$/i.test(url.pathname || '');
}

function matchPageInCache(cache, request, url, allowRootFallback) {
  return cache.match(request).then((cached) => {
    if (cached) return cached;
    return cache.match(request, { ignoreSearch: true }).then((alt) => {
      if (alt) return alt;
      const pathname = url.pathname || '';
      if (pathname.endsWith('/')) {
        const dirIndexUrl = new URL('index.html', url.href).href;
        return cache.match(dirIndexUrl).then((dirCached) => {
          if (dirCached) return dirCached;
          if (allowRootFallback && request.mode === 'navigate' && !pathname.includes('/apps/')) {
            return cache.match('./index.html');
          }
          return undefined;
        });
      }
      if (allowRootFallback && request.mode === 'navigate' && !pathname.includes('/apps/')) {
        return cache.match('./index.html');
      }
      return undefined;
    });
  });
}

function handleNavigationNetworkFirst(event, request, url) {
  return caches.open(CACHE_NAME).then((cache) =>
    new Promise((resolve, reject) => {
      let settled = false;
      let timerId = null;
      let putPromise = Promise.resolve();

      const finishResolve = (res) => {
        if (settled) return;
        settled = true;
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        resolve(res);
      };

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        reject(err);
      };

      const networkPromise = fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          putPromise = cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      });

      if (typeof event.waitUntil === 'function') {
        event.waitUntil(networkPromise.then(() => putPromise, () => {}));
      }

      timerId = setTimeout(() => {
        timerId = null;
        if (settled) return;
        matchPageInCache(cache, request, url, false)
          .then((cached) => {
            if (cached) {
              finishResolve(cached);
            }
          })
          .catch(() => {});
      }, NAV_TIMEOUT_MS);

      networkPromise
        .then((response) => {
          finishResolve(response);
        })
        .catch((err) => {
          if (settled) return;
          matchPageInCache(cache, request, url, true)
            .then((cached) => {
              if (cached) {
                finishResolve(cached);
              } else {
                finishReject(err);
              }
            })
            .catch(() => finishReject(err));
        });
    })
  );
}

function handleStaticSWR(event, request) {
  return caches.open(CACHE_NAME).then((cache) =>
    cache
      .match(request)
      .then((exact) => exact || cache.match(request, { ignoreSearch: true }))
      .then((cached) => {
        let putPromise = Promise.resolve();
        const networkFetch = fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            putPromise = cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        });

        if (typeof event.waitUntil === 'function') {
          event.waitUntil(networkFetch.then(() => putPromise, () => {}));
        }

        if (cached) {
          return cached;
        }

        return networkFetch;
      })
  );
}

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

  if (isNavigationOrHtml(event.request, url)) {
    event.respondWith(handleNavigationNetworkFirst(event, event.request, url));
    return;
  }

  if (isStaticSubresource(url)) {
    event.respondWith(handleStaticSWR(event, event.request));
    return;
  }

  event.respondWith(handleNavigationNetworkFirst(event, event.request, url));
});
