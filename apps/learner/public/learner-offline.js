const scope = new URL(self.registration.scope);
const cacheKey = `sargow-learner-shell-v1:${scope.pathname}`;
const assetPath = new URL('assets/', scope).pathname;

function isAsset(url) {
  return url.origin === scope.origin && url.pathname.startsWith(assetPath);
}

async function cacheShell(response) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return;
  const html = await response.clone().text();
  const entries = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => new URL(match[1], scope)).filter(isAsset);
  if (!entries.length) throw new Error('The study space assets could not be located.');
  const cache = await caches.open(cacheKey);
  const missing = await Promise.all(entries.map(async (entry) => await cache.match(entry.href) ? null : entry.href));
  await cache.addAll(missing.filter(Boolean));
  await cache.put(scope.href, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await cacheShell(await fetch(scope.href, { cache: 'reload', credentials: 'omit' }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (event.request.mode === 'navigate' && url.origin === scope.origin
    && [scope.pathname, new URL('index.html', scope).pathname].includes(url.pathname)) {
    const network = fetch(event.request);
    const update = network.then((response) => cacheShell(response.clone())).catch(() => undefined);
    event.waitUntil(update);
    event.respondWith(network.catch(async () => (await caches.match(scope.href, { cacheName: cacheKey })) ?? Response.error()));
  } else if (isAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheKey);
      return await cache.match(event.request) ?? fetch(event.request);
    })());
  }
});
