/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Application monopage : toute navigation sert index.html (hors ligne compris).
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));

// Liens de la V0, modifiables sans redéployer : réseau d'abord, cache en secours.
registerRoute(({ url }) => url.pathname.startsWith('/config/'), new NetworkFirst({ cacheName: 'config' }));

// Lectures publiques de l'API : la dernière version chargée sert hors ligne (lecture seule).
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.pathname.includes('/rest/v1/'),
  new NetworkFirst({ cacheName: 'api-read', networkTimeoutSeconds: 6, plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 7 * 24 * 3600 })] })
);
registerRoute(({ request }) => request.destination === 'font', new StaleWhileRevalidate({ cacheName: 'fonts' }));

// Bibliothèque de carte (lot 2) : hors du précache (800 Ko), gardée en cache après la première visite de « Bons plans ».
registerRoute(({ url }) => url.pathname.startsWith('/assets/maplibre-gl-'), new StaleWhileRevalidate({ cacheName: 'map-lib', plugins: [new ExpirationPlugin({ maxEntries: 4 })] }));

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') void self.skipWaiting();
});

// Notifications push (J7).
self.addEventListener('push', (event) => {
  const data = (() => {
    try { return event.data?.json() as { title?: string; body?: string; url?: string; tag?: string }; } catch { return {}; }
  })();
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Enjoy', {
      body: data.body ?? '',
      tag: data.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url ?? '/' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if ('focus' in c) {
          await (c as WindowClient).navigate(url);
          return (c as WindowClient).focus();
        }
      }
      return self.clients.openWindow(url);
    })()
  );
});
