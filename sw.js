// Service Worker для push-сповіщень One Wash
// Показує сповіщення навіть коли застосунок закритий, і відкриває потрібну
// сторінку при кліку на сповіщення.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'One Wash', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'One Wash';
  const options = {
    body: data.body || '',
    icon: data.icon || 'icon-v2-192.png',
    badge: data.badge || 'icon-v2-192.png',
    data: { url: data.url || 'worker.html' },
    vibrate: [100, 50, 100]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openPage(resolveTarget(event.notification)));
});

// Якщо застосунок уже відкритий — переходимо в ньому, інакше відкриваємо вікно
async function openPage(target) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const client = windows.find((c) => isOwnPage(new URL(c.url)));
  if (client) {
    try {
      const focused = await client.focus();
      if (focused.url !== target) await focused.navigate(target);
      return;
    } catch (e) {
      // Браузер не дав перейти у відкритому вікні — відкриваємо нове
    }
  }
  await self.clients.openWindow(target);
}

// Сервер надсилає мийникам url 'index.html', але це сторінка-лендінг платформи.
// Застосунок мийника — worker.html.
function resolveTarget(notification) {
  if (notification.title === 'Записи на завтра') {
    return new URL('calendar.html?day=1', self.registration.scope).href;
  }
  const url = notification.data?.url;
  return new URL(!url || url === 'index.html' ? 'worker.html' : url, self.registration.scope).href;
}

function isOwnPage(url) {
  return /\/(worker|calendar|schedule|checkin)\.html$/.test(url.pathname) && !url.pathname.includes('/admin/');
}
