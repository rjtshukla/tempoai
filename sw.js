// Lets TempoAI open without internet. Always tries the newest version first.
const NAME = 'tempoai-2', FILES = ['./', 'app.html', 'live.html', 'report.html', 'privacy.html', 'terms.html', 'styles.css', 'favicon.svg', 'manifest.webmanifest', 'icons/icon-192.png', ...['app', 'config', 'core', 'google', 'home', 'ical', 'ics', 'live', 'pages', 'plan', 'report', 'view'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tempoai-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(NAME); try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; } catch (x) { const r = await c.match(e.request, { ignoreSearch: true }); if (r) return r; throw x; } })());
});
