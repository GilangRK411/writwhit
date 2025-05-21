// sw.js
const CACHE_NAME = 'article-draft-v1';
const OFFLINE_URL = '/offline.html';
const ASSETS_TO_CACHE = [
  '/',
  '/offline.html',
  '/css/styles.css',
  '/js/app.js'
];

// Install Event
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Install');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[Service Worker] Caching app shell');
        return cache.addAll(ASSETS_TO_CACHE);
      })
      .then(() => self.skipWaiting())
  );
});

// Activate Event
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activate');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[Service Worker] Deleting old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  return self.clients.claim();
});

// Fetch Event (Cache First Strategy)
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .catch(() => caches.match(OFFLINE_URL))
    );
  } else {
    event.respondWith(
      caches.match(event.request)
        .then((response) => {
          return response || fetch(event.request);
        })
    );
  }
});

// Sync Event
self.addEventListener('sync', (event) => {
  console.log('[Service Worker] Sync event:', event.tag);
  if (event.tag === 'sync-draft') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' })
        .then((clients) => {
          if (clients.length) {
            clients[0].postMessage({ type: 'SYNC_DRAFT' });
          }
          return Promise.resolve();
        })
        .catch(err => {
          console.error('Sync failed:', err);
          return Promise.reject(err);
        })
    );
  }
});

// Message Event
self.addEventListener('message', (event) => {
  if (event.data.type === 'TRIGGER_SYNC') {
    console.log('[Service Worker] Triggering sync');
    self.registration.sync.register('sync-draft')
      .then(() => console.log('Sync registered'))
      .catch(err => console.error('Sync registration failed:', err));
  }
});