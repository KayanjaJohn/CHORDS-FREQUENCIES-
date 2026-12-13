/* ChordFlow Pro offline-first service worker.
 * App shell is precached; instrument soundfonts are cached as they are first used.
 */
const CACHE_NAME = 'chordflow-pro-v11';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './audio-engine.js',
  './icons/chordflow.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  'https://cdn.jsdelivr.net/npm/soundfont-player@0.12.0/dist/soundfont-player.min.js'
];

const RUNTIME_CACHE = 'chordflow-runtime-v1';
const SOUND_ASSET_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'gleitz.github.io'
]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Install the local app shell even if an optional CDN asset is temporarily unavailable.
    await Promise.all(APP_SHELL.map(async url => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok || response.type === 'opaque') await cache.put(url, response);
      } catch (error) {
        if (url.startsWith('http')) console.warn('Optional offline asset was not cached:', url, error);
        else throw error;
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key.startsWith('chordflow-') && key !== CACHE_NAME && key !== RUNTIME_CACHE
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // Cache the SoundFont library and instrument sample files on first successful use.
    if (SOUND_ASSET_HOSTS.has(url.hostname)) {
      event.respondWith(cacheFirst(request, RUNTIME_CACHE).catch(() => new Response(
        'This instrument has not been downloaded for offline use yet.',
        { status: 503, headers: { 'Content-Type': 'text/plain' } }
      )));
    }
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match(request)) ||
          (await caches.match('./index.html')) ||
          new Response('ChordFlow Pro is not available offline yet. Open it once while connected to the internet.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
