// Zugzwang offline cache (local version only)
const CACHE = 'zugzwang-v6';
const CORE = ['./', './index.html', './engine.js', './data.js', './openings.js', './core.js', './play.js', './tactics.js', './learn.js', './pieces.js', './stockfish.js', './review.js', './ai.js', './ratings.js', './extra.js', './feel.js', './eco.js', './duo.js', './feed.js', './modes.js', './tv.js', './legal-config.js', './legal.js', './supa-config.js', './supa.js', './online.js', './profile.js', './main.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/api/') || u.hostname === 'lichess.org' || u.hostname.endsWith('twitch.tv')) return;
  const cacheable = u.origin === location.origin || u.hostname === 'cdn.jsdelivr.net' || u.hostname.endsWith('gstatic.com') || u.hostname.endsWith('googleapis.com');
  if (!cacheable) return;
  // network first (so updates arrive), cache as fallback when offline
  e.respondWith(fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || (u.pathname === './' ? caches.match('./index.html') : Response.error()))));
});
