const CACHE = 'looktictac-v8';
const SHELL = [
    './',
    './index.html',
    './app.js',
    './exit-back.js',
    './app.css',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-512.png',
    './apple-touch-icon.png',
];

// Code files are always fetched from the network first, so a newer version is
// never held back by the saved copy. The saved copy is only the offline fallback.
const FRESH = ['./', './index.html', './app.js', './exit-back.js', './app.css', './manifest.webmanifest'];

const SCOPE_PATH = new URL(self.registration.scope).pathname;

function relativePath(url) {
    const path = new URL(url).pathname;
    if (!path.startsWith(SCOPE_PATH)) return null;
    const rest = path.slice(SCOPE_PATH.length);
    return rest === '' ? './' : './' + rest;
}

function isFresh(url) {
    return FRESH.includes(relativePath(url));
}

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
    event.waitUntil((async () => {
        const keys = await caches.keys();
        const old = keys.filter((key) => key !== CACHE);
        await Promise.all(old.map((key) => caches.delete(key)));
        await self.clients.claim();
        if (old.length) {
            // This is an update over an older version: pull already-open windows
            // onto the new files once, so an installed copy cannot stay on old code.
            const scope = self.registration.scope;
            const windows = await self.clients.matchAll({ type: 'window' });
            setTimeout(() => {
                windows.forEach((client) => {
                    if (client.url.startsWith(scope)) client.navigate(client.url).catch(() => {});
                });
            }, 1200);
        }
    })());
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate' || isFresh(request.url)) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE);
            try {
                const response = await fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' });
                if (response && response.ok) {
                    try { await cache.put(request, response.clone()); } catch { /* not storable: still fine */ }
                }
                return response;
            } catch {
                const hit = await cache.match(request, { ignoreSearch: true });
                return hit || (await cache.match('./index.html')) || Response.error();
            }
        })());
        return;
    }

    // Icons and anything else: saved copy first, refreshed in the background.
    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(request, { ignoreSearch: true });
        if (hit) {
            fetch(new Request(request, { cache: 'no-cache' }))
                .then((response) => { if (response && response.ok) cache.put(request, response.clone()); })
                .catch(() => {});
            return hit;
        }
        try {
            const response = await fetch(request);
            if (response && response.ok) {
                try { await cache.put(request, response.clone()); } catch { /* ignore */ }
            }
            return response;
        } catch {
            return Response.error();
        }
    })());
});
