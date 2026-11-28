// Service worker do UNIcidade: abre rápido e mostra o sistema mesmo com internet instável.
// Dados (Supabase, IBGE, clima, mapas) NUNCA são guardados aqui: sempre vêm da internet.
const VERSAO = 'uc-v1';
const CASCA = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // API e terceiros: direto na rede
  if (req.mode === 'navigate') { // páginas: rede primeiro, cópia guardada se cair a internet
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(VERSAO).then((x) => x.put('/index.html', c)); return r; })
      .catch(() => caches.match('/index.html')));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/logos/')) { // arquivos com hash: cache primeiro
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(VERSAO).then((x) => x.put(req, c)); return r; })));
  }
});
