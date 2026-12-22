/* Talk Bridge: keeps a copy of the page on the device so it opens with no internet.
   Only this site's own files and its font are stored. Requests to the AI are never touched or stored. */
const CACHE = 'talk-bridge-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('talk-bridge-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isPage = (req, url) => req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

/* The page: the newest copy when the internet answers within 4 seconds, otherwise the stored one. */
function page(req){
  return caches.open(CACHE).then(cache => {
    const stored = () => cache.match('./', {ignoreSearch: true});
    const fresh = fetch(req).then(res => {
      if (res && res.ok) cache.put('./', res.clone());
      return res;
    });
    const slow = new Promise(resolve => setTimeout(resolve, 4000)).then(stored);
    return Promise.race([fresh.catch(() => null), slow]).then(res => res || stored()).then(res => res || fresh);
  });
}
/* Everything else: the stored copy at once, refreshed in the background. */
function asset(req){
  return caches.open(CACHE).then(cache => cache.match(req).then(hit => {
    const fresh = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    });
    if (hit) { fresh.catch(() => {}); return hit; }
    return fresh;
  }));
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin, font = FONT_HOSTS.includes(url.hostname);
  if (!own && !font) return;
  e.respondWith(own && isPage(req, url) ? page(req) : asset(req));
});
