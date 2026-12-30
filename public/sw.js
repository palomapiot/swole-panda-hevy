// Shows the panda's notifications. It keeps nothing on the phone.
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => { let m = {}; try { m = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(m.title ?? 'Your panda', { body: m.body ?? 'Come and say hello.', tag: m.tag ?? 'panda', icon: '/icon-192.png', data: {} })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const c = l.find((x) => new URL(x.url).pathname === '/'); return c ? c.focus() : self.clients.openWindow('/'); })); });
