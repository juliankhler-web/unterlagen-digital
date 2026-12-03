// Offline-Speicher: Nach dem ersten Öffnen läuft die App ohne Internet.
// Bei jeder Änderung an den Dateien die Versionsnummer erhöhen.
const V = 'unterlagen-v2.2';
const FILES = [
  './', './index.html', './style.css', './app.js', './scan.js', './pdf.js', './erkennung.js', './archiv.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './vendor/tesseract/tesseract.min.js', './vendor/tesseract/worker.min.js',
  './vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js', './vendor/tesseract/core/tesseract-core-lstm.wasm.js',
  './vendor/tesseract/lang/deu.traineddata',
  './vendor/pdfjs/pdf.min.mjs', './vendor/pdfjs/pdf.worker.min.mjs',
];
self.addEventListener('install', (e) => {
  // cache: 'reload' = immer frisch vom Server holen, nie aus dem Browser-Zwischenspeicher
  e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// App-Dateien: Netz zuerst (damit Updates ankommen), sonst aus dem Speicher.
// Große Bausteine (Texterkennung, PDF-Leser): direkt aus dem Speicher.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.url.includes('/vendor/')) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
    return;
  }
  // cache: 'no-cache' = beim Server nachfragen, ob es eine neuere Fassung gibt (sonst evtl. alte Datei bis 10 Min.)
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(req, c)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
