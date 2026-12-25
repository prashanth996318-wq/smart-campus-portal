const CACHE_VERSION = 'smart-campus-static-v20';
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  // Activate immediately only on initial install when no controller exists
  if (!self.registration.active) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('smart-campus-') && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

const isPrivateOrApiRequest = (request, url) => {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (request.headers.has('Authorization')) return true;
  const cc = request.headers.get('Cache-Control') || '';
  if (cc.includes('no-store')) return true;
  return false;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Strictly network-only for all APIs, auth, personal data, and non-GET requests
  if (isPrivateOrApiRequest(request, url)) {
    return;
  }

  // Navigation requests: network-first with offline.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_VERSION);
        const offlineRes = await cache.match(OFFLINE_URL);
        return offlineRes || new Response("You're currently offline.", { status: 503 });
      })
    );
    return;
  }

  // Static assets (/assets/*, /icons/*, /manifest.webmanifest): cache-first for immutable hashed bundles,
  // network-first for manifest/sw
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok && networkRes.type === 'basic') {
          const resCc = networkRes.headers.get('Cache-Control') || '';
          if (!resCc.includes('no-store')) {
            cache.put(request, networkRes.clone());
          }
        }
        return networkRes;
      })
    );
  }
});

const sanitizeTargetUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return '/portal/notifications';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/portal')) return '/portal/notifications';
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return '/portal/notifications';
  if (/token=|refresh=|password=|secret=/i.test(trimmed)) return '/portal/notifications';
  return trimmed;
};

self.addEventListener('push', (event) => {
  let payload = {
    title: 'SMART CAMPUS',
    body: 'You have a new campus update. Open Smart Campus to view details.',
    tag: 'smart-campus-update',
    url: '/portal/notifications',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' ? parsed.title.slice(0, 100) : payload.title,
          body: typeof parsed.body === 'string' ? parsed.body.slice(0, 220) : payload.body,
          tag: typeof parsed.tag === 'string' ? parsed.tag.slice(0, 64) : payload.tag,
          url: sanitizeTargetUrl(parsed.url),
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
        };
      }
    } catch {
      // Ignore malformed push payload and show safe generic notification
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = sanitizeTargetUrl(event.notification?.data?.url);
  const fullUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(fullUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(fullUrl);
      }
      return undefined;
    })
  );
});
