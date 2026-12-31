/* Service worker для push-уведомлений вкладки «Общение». Ничего не кеширует — только показывает
   уведомления, пришедшие с моста (см. bridge/app/push.py и chat.js). */
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// Подтверждение относится к одному push. Не передаём данные входа и содержимое уведомления.
async function reportPush(ack, event) {
  if (!ack || !/^[A-Za-z0-9_-]{32}$/.test(ack.token) ||
      !/^https:\/\/[a-zA-Z0-9.-]+\/api\/crm\/notifications\/push-receipt$/.test(ack.url)) return;
  try {
    await fetch(ack.url, {method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ack.token,event:event})});
  } catch (e) { /* подтверждение возможно только при доступной сети */ }
}

self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  var title = data.title || 'МПБ';
  var url = data.url || './index.html#/chat';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      list.forEach(function (c) { c.postMessage({ type: 'push', title: title }); });   // открытая вкладка сама проиграет сигнал
      return self.registration.showNotification(title, {
        body: data.body || '',
        icon: 'icon-512.png',
        badge: 'icon-180.png',
        tag: data.tag || 'mpb-chat',
        renotify: true,
        silent: false,                  // звук — системный, как у обычных уведомлений телефона
        vibrate: [200, 100, 200],
        data: { url: url, ack: data.ack }
      }).then(function () { return reportPush(data.ack, 'shown'); });
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.waitUntil(reportPush(event.notification.data && event.notification.data.ack, 'clicked'));
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './index.html';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if ('focus' in c) { if ('navigate' in c) c.navigate(url); return c.focus(); }
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  }));
});
