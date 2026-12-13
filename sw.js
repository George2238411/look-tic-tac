const CACHE = 'looktictac-v4';
const SHELL = ['./', './index.html', './app.js', './app.css', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

async function save(cache, url) {
    try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response && response.ok) await cache.put(url, response);
    } catch {
        /* offline: keep whatever we already have */
    }
}

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await Promise.all(SHELL.map((url) => save(cache, url)));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

// Serve the saved copy straight away and refresh it from the network in the background,
// so a newer version lands on the next open without ever blocking the app.
self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    if (new URL(request.url).origin !== self.location.origin) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(request, { ignoreSearch: true });
        const fresh = fetch(new Request(request, { cache: 'no-cache' }))
            .then(async (response) => {
                if (response && response.ok) await cache.put(request, response.clone());
                return response;
            })
            .catch(() => hit || cache.match('./index.html'));
        return hit || fresh;
    })());
});
