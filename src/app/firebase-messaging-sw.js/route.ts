import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

const SW_SCRIPT = `/* NIAT x SNS Campus Connect — Standards-Compliant Web Push Service Worker */
/* Zero external CDN dependencies so push delivery stays resilient offline & on campus networks. */

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  event.waitUntil((async function () {
    let payload = {};
    if (event.data) {
      try {
        payload = event.data.json();
      } catch (_err) {
        const text = event.data.text();
        payload = { notification: { title: 'NIAT x SNS Campus Connect', body: text || '' } };
      }
    }

    const data = payload && typeof payload.data === 'object' && payload.data !== null ? payload.data : {};
    const notif = payload && typeof payload.notification === 'object' && payload.notification !== null ? payload.notification : {};

    const title = data.title || notif.title || 'NIAT × SNS Campus Connect';
    const body = data.body || notif.body || '';
    const icon = data.icon || notif.icon || '/icons/icon-192x192.png';
    const badge = data.badge || notif.badge || '/icons/icon-192x192.png';
    const tag = data.tag || notif.tag || undefined;
    const rawUrl = data.url || (payload && payload.fcmOptions && payload.fcmOptions.link) || '/dashboard';
    const targetUrl = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/dashboard';

    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    let hasFocusedClient = false;
    for (let i = 0; i < windowClients.length; i++) {
      const client = windowClients[i];
      if (client.visibilityState === 'visible' && client.focused) {
        hasFocusedClient = true;
      }
      // Forward to active tab so @firebase/messaging onMessage listeners fire cleanly.
      try {
        client.postMessage({
          isFirebaseMessaging: true,
          messageType: 'push-received',
          from: payload.from || '',
          collapseKey: payload.collapseKey || '',
          notification: { title: title, body: body, icon: icon },
          data: Object.assign({}, data, { url: targetUrl, title: title, body: body, tag: tag || '' }),
        });
      } catch (_postErr) {
        // Ignore closed or unreachable client
      }
    }

    // Only show an OS-level notification when the app is NOT actively focused in front of the user.
    if (!hasFocusedClient && (title || body)) {
      await self.registration.showNotification(title, {
        body: body,
        icon: icon,
        badge: badge,
        tag: tag,
        renotify: Boolean(tag),
        data: Object.assign({}, data, { url: targetUrl }),
      });
    }
  })());
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const rawUrl = (event.notification && event.notification.data && event.notification.data.url) || '/dashboard';
  const targetPath = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/dashboard';
  const fullTargetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil((async function () {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    for (let i = 0; i < windowClients.length; i++) {
      const client = windowClients[i];
      if (client.url && client.url.indexOf(self.location.origin) === 0) {
        if (typeof client.focus === 'function') {
          await client.focus();
        }
        if (typeof client.navigate === 'function' && client.url !== fullTargetUrl) {
          try {
            await client.navigate(fullTargetUrl);
          } catch (_navErr) {
            // Navigation may fail on non-navigable state; focus is still applied.
          }
        }
        return;
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow(fullTargetUrl);
    }
  })());
});
`;

export function GET() {
  return new NextResponse(SW_SCRIPT, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Service-Worker-Allowed': '/',
    },
  });
}
