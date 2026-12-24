// The offline copy of the app. The build (vite.config.js) fills in the list of files and
// a version, and writes the result to /sw.js. Only this site's own files are kept; calls
// to the account server always go to the network.
const CACHE = 'forge-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

// Keep this version and the one before it, so a page opened before an update can still
// load the parts it has not fetched yet.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const mine = keys.filter((k) => k.startsWith('forge-')).sort();
        return Promise.all(mine.slice(0, -2).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Opening the app: the saved page at once, so a weak signal never leaves a blank screen.
  // It belongs to this same version, like the files it asks for. The browser looks for a new
  // version of this script each time the app is opened, and that brings the next page.
  if (req.mode === 'navigate') {
    if (new URL(req.url).pathname !== '/') return;
    e.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match('/', { ignoreVary: true }))
        .then((hit) => hit ?? fetch(req)),
    );
    return;
  }
  // Everything else is named by its content, so a saved copy is always the right one.
  e.respondWith(
    // ignoreVary: these files are the same for everyone, whatever headers the request has.
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ??
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
