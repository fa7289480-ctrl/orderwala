/* OrderWala Service Worker extension for offline navigation & customer menu caching */
const MENU_DATA_CACHE = 'orderwala-customer-menu-v1';
const NAV_SHELL_CACHE = 'orderwala-nav-shell-v2';
const LEGACY_NAV_CACHES = ['orderwala-nav-shell-v1'];
const MENU_CACHE_PREFIX = '/__menu-cache/';
const NAV_TIMEOUT_MS = 7000;

function isMenuCacheRequest(url) {
  return url.origin === self.location.origin && url.pathname.startsWith(MENU_CACHE_PREFIX);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => LEGACY_NAV_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .catch(() => {})
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (payload.type === 'CACHE_CUSTOMER_MENU' && payload.slug && payload.data) {
    const slug = String(payload.slug).toLowerCase();
    const cacheUrl = `${MENU_CACHE_PREFIX}${encodeURIComponent(slug)}`;
    const body = JSON.stringify(payload.data);

    event.waitUntil(
      (async () => {
        const cache = await caches.open(MENU_DATA_CACHE);
        await cache.put(
          cacheUrl,
          new Response(body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'X-OrderWala-Cached-At': String(Date.now()),
            },
          })
        );

        // Ensure navigation shell is primed in NAV_SHELL_CACHE for offline reload
        if (payload.pageUrl) {
          try {
            const navCache = await caches.open(NAV_SHELL_CACHE);
            const res = await fetch('/index.html', { cache: 'no-cache' });
            const contentType = res.headers.get('content-type') || '';
            if (res && res.ok && contentType.includes('text/html')) {
              await navCache.put('/index.html', res.clone());
            }
          } catch {
            // Ignore warm-up network errors when offline
          }
        }
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Virtual endpoint for Service Worker customer menu cache
  if (isMenuCacheRequest(url)) {
    if (request.method === 'GET') {
      event.respondWith(
        caches.open(MENU_DATA_CACHE).then(async (cache) => {
          const hit = await cache.match(url.pathname);
          if (hit) return hit;
          return new Response(JSON.stringify({ cached: false }), {
            status: 404,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          });
        })
      );
      return;
    }

    if (request.method === 'PUT') {
      event.respondWith(
        request
          .clone()
          .text()
          .then(async (body) => {
            const cache = await caches.open(MENU_DATA_CACHE);
            await cache.put(
              url.pathname,
              new Response(body, {
                status: 200,
                headers: {
                  'Content-Type': 'application/json; charset=utf-8',
                  'X-OrderWala-Cached-At': String(Date.now()),
                },
              })
            );
            return new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            });
          })
      );
      return;
    }
  }

  // 2. Intermittent-connection-resilient SPA navigation handler (mobile QR deep links included)
  if (
    request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/__') &&
    !url.pathname.startsWith('/api')
  ) {
    event.respondWith(
      (async () => {
        const navCache = await caches.open(NAV_SHELL_CACHE);

        const networkFetchWithTimeout = () =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Navigation timeout')), NAV_TIMEOUT_MS);
            fetch(request)
              .then((res) => {
                clearTimeout(timer);
                const contentType = res.headers.get('content-type') || '';
                if (res && res.ok && contentType.includes('text/html')) {
                  navCache.put('/index.html', res.clone()).catch(() => {});
                  resolve(res);
                } else {
                  reject(new Error('Non-OK navigation response'));
                }
              })
              .catch((err) => {
                clearTimeout(timer);
                reject(err);
              });
          });

        try {
          return await networkFetchWithTimeout();
        } catch {
          // Prefer Workbox precached index.html first so chunk hashes stay in sync
          const precacheMatch = await caches.match('/index.html', { ignoreSearch: true });
          if (precacheMatch) return precacheMatch;

          const navMatch = await navCache.match('/index.html');
          if (navMatch) return navMatch;

          const offlineMatch = await caches.match('/offline.html', { ignoreSearch: true });
          if (offlineMatch) return offlineMatch;

          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        }
      })()
    );
  }
});
