/* Firebase Cloud Messaging service worker for VYBE web push. */
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDe4SflNGLPLkMx69vVQ2m9x8o6PjxawIY',
  authDomain: 'gen-lang-client-0618182643.firebaseapp.com',
  projectId: 'gen-lang-client-0618182643',
  storageBucket: 'gen-lang-client-0618182643.firebasestorage.app',
  messagingSenderId: '521242717083',
  appId: '1:521242717083:web:fcfb824d2ff81f246f8f3e',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'VYBE';
  const options = {
    body: payload.notification?.body || 'You have a new update on VYBE.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: payload.data || { url: '/' },
    tag: payload.data?.notificationId || 'vybe-update',
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/';
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});
