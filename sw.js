// Service worker de la Calculadora.
// IMPORTANTE: al cambiar cualquier archivo, sube la versión (calc-v1 → calc-v2)
// para que los usuarios reciban la actualización.
const CACHE = 'calc-v1';

// App shell: rutas relativas para funcionar en una subruta de GitHub Pages.
const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/calculator.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

// Instalación: precarga el app shell y activa el nuevo SW sin esperar.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activación: borra cachés antiguas y toma el control de las pestañas abiertas.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Peticiones: cache-first con respaldo de red.
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Solo GET del mismo origen.
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request)
        .then((response) => {
          // Guarda en caché las respuestas válidas para la próxima vez.
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          // Sin conexión: las navegaciones reciben la página principal.
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
    })
  );
});
