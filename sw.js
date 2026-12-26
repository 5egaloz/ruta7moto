// Ruta 7 Moto sin señal: guarda la página, los datos y lo que se va mirando (fotos y mapa)
// para que la hoja de ruta y "Estoy aquí" abran en los tramos sin cobertura.
// Antes de publicar, subir la versión con: node scripts/version.mjs AAAA-MM-DDx
const VERSION = 'r7-2026-12-26c';
const PAGINA = [
  './', 'index.html', 'i18n.js', 'ruta-viva.css', 'ruta-viva.js', 'ruta-d.css', 'ruta-d.js', 'mi-ruta.css', 'mi-ruta.js', 'clima.js', 'cortes.js', 'cne.mjs', 'manifest.webmanifest',
  'compartir/icono-180.png', 'compartir/icono-192.png', 'compartir/icono-512.png', 'compartir/motos-castillo.jpg',
  'data/lugares.json', 'data/casas.json', 'data/fotos.json', 'data/bencina.json', 'data/desvios.json', 'data/ramales.json',
  'data/precios.json', 'data/destacados.json', 'data/transito.json', 'data/cortes.json', 'data/ruta.json', 'data/empalmes.json', 'data/frontera.json', 'data/que-hacer.json', 'data/emergencias.json',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js',
];
// Los .js y .css propios se piden con la misma ?v= que usa index.html (ver scripts/version.mjs)
const conVersion = u => /^[\w-]+\.(js|mjs|css)$/.test(u) ? u + '?v=' + VERSION.slice(3) : u;
const MAX_MAPA = 2500, MAX_FOTOS = 600;

self.addEventListener('install', e => {
  // Uno por uno: si falla un archivo, el resto igual queda guardado
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(PAGINA.map(u => c.add(new Request(conVersion(u), {cache:'reload'})).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'r7-mapa' && k !== 'r7-fotos').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Red primero (para tener lo último), pero si en 4 s no responde o no hay señal, lo guardado
async function redPrimero(req){
  const c = await caches.open(VERSION);
  // no-cache: pregunta siempre al servidor si hay versión nueva (el caché del navegador de GitHub Pages dura 10 min)
  const red = fetch(req, {cache:'no-cache'}).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
  const guardado = await c.match(req, {ignoreSearch:true});
  if (!guardado) return red;
  return Promise.race([red.catch(() => guardado), new Promise(ok => setTimeout(() => ok(guardado), 4000))]);
}
// Guardado primero: fotos, mosaicos del mapa, letras y librerías no cambian
async function guardadoPrimero(req, nombre, max){
  const c = await caches.open(nombre);
  const g = await c.match(req);
  if (g) return g;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    await c.put(req, r.clone());
    if (max) c.keys().then(ks => { if (ks.length > max) ks.slice(0, ks.length - max).forEach(k => c.delete(k)); });
  }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname.endsWith('tile.openstreetmap.org')) return e.respondWith(guardadoPrimero(req, 'r7-mapa', MAX_MAPA));
  if (u.hostname === 'upload.wikimedia.org' || u.hostname === 'thumb.wikimedia.org' || (u.origin === location.origin && u.pathname.includes('/fotos/'))) return e.respondWith(guardadoPrimero(req, 'r7-fotos', MAX_FOTOS));
  if (u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(guardadoPrimero(req, VERSION));
  const raiz = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' && u.origin === location.origin && u.pathname !== raiz && u.pathname !== raiz + 'index.html') return;
  if (u.origin === location.origin && (req.mode === 'navigate' || /\.(html|css|js|mjs|json|webmanifest|png|jpg)$/.test(u.pathname)))
    return e.respondWith(redPrimero(req.mode === 'navigate' ? new Request('index.html') : req));
  // Lo demás (CNE en vivo, GoatCounter, Google Maps) va directo a la red
});
