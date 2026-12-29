// Ruta 7 Moto sin señal: guarda la página, los datos y lo que se va mirando (fotos y mapa)
// para que la hoja de ruta y "Estoy aquí" abran en los tramos sin cobertura.
// Antes de publicar, subir la versión con: node scripts/version.mjs AAAA-MM-DDx
const VERSION = 'r7-2026-12-29j';
const PAGINA = [
  './', 'index.html', 'i18n.js', 'ruta-viva.css', 'ruta-viva.js', 'ruta-d.css', 'ruta-d.js', 'mi-ruta.css', 'mi-ruta.js', 'clima.js', 'cortes.js', 'cne.mjs', 'manifest.webmanifest',
  'compartir/icono-180.png', 'compartir/icono-192.png', 'compartir/icono-512.png', 'compartir/motos-castillo.jpg',
  'data/lugares.json', 'data/casas.json', 'data/fotos.json', 'data/bencina.json', 'data/desvios.json', 'data/ramales.json',
  'data/precios.json', 'data/destacados.json', 'data/transito.json', 'data/cortes.json', 'data/ruta.json', 'data/empalmes.json', 'data/frontera.json', 'data/que-hacer.json', 'data/emergencias.json', 'data/buses.json',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js',
];
// Los .js y .css propios se piden con la misma ?v= que usa index.html (ver scripts/version.mjs)
const conVersion = u => /^[\w-]+\.(js|mjs|css)$/.test(u) ? u + '?v=' + VERSION.slice(3) : u;
const MAX_MAPA = 2500, MAX_FOTOS = 600;

// Guarda la versión nueva sin perder la copia anterior si la señal es mala:
// - datos, imágenes y librerías que no bajan se copian de la versión anterior;
// - si falla la página o su código no se mezclan versiones: la instalación se cancela, sigue la copia anterior y el navegador reintenta en otra visita.
// En la primera visita no hay copia anterior: se guarda lo que se pueda.
async function guardarPagina(){
  const c = await caches.open(VERSION), viejas = [];
  for (const k of await caches.keys()) if (/^r7-\d/.test(k) && k !== VERSION) viejas.unshift(await caches.open(k));
  await Promise.all(PAGINA.map(async u => {
    try { await c.add(new Request(conVersion(u), {cache:'reload'})); }
    catch (err) {
      if (!viejas.length) return;
      if (u === './' || /^[\w-]+\.(html|js|mjs|css)$/.test(u)) throw err;
      for (const v of viejas) { const r = await v.match(u); if (r) { await c.put(u, r); return; } }
    }
  }));
}
self.addEventListener('install', e => {
  e.waitUntil(guardarPagina().then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'r7-mapa' && k !== 'r7-fotos').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// La copia de cada versión se queda con su propia página y su propio código: si llega una página más nueva se muestra, pero no se guarda aquí
async function guardarSiCalza(c, req, r){
  const u = new URL(req.url), v = u.searchParams.get('v');
  if (v && v !== VERSION.slice(3)) return;
  if (u.pathname.endsWith('/index.html') && !(await r.clone().text()).includes('?v=' + VERSION.slice(3))) return;
  await c.put(req, r);
}
// Red primero (para tener lo último), pero si en 4 s no responde o no hay señal, lo guardado
async function redPrimero(req){
  const c = await caches.open(VERSION);
  // no-cache: pregunta siempre al servidor si hay versión nueva (el caché del navegador de GitHub Pages dura 10 min)
  const red = fetch(req, {cache:'no-cache'}).then(r => { if (r.ok) guardarSiCalza(c, req, r.clone()).catch(() => {}); return r; });
  const guardado = await c.match(req) || await c.match(req, {ignoreSearch:true});
  if (!guardado) return red;
  return Promise.race([red.catch(() => guardado), new Promise(ok => setTimeout(() => ok(guardado), 4000))]);
}
// Guardado primero: fotos, mosaicos del mapa, letras y librerías no cambian
async function guardadoPrimero(req, nombre, max){
  const c = await caches.open(nombre);
  const g = await c.match(req);
  if (g) return g;
  const r = await pedirAbierto(req);
  // Guardar va aparte: si el teléfono no tiene espacio, la imagen se muestra igual y se sueltan las más antiguas
  if (r.ok || r.type === 'opaque') {
    const soltar = n => c.keys().then(ks => Promise.all(ks.slice(0, Math.max(0, n(ks.length))).map(k => c.delete(k))));
    c.put(req, r.clone()).then(() => max && soltar(n => n - max), () => max && soltar(() => 60)).catch(() => {});
  }
  return r;
}
// Las imágenes de otro sitio pedidas sin CORS cuentan como varios MB cada una en el espacio del navegador.
// OpenStreetMap y Wikimedia permiten CORS: pedidas así cuentan lo que pesan.
function pedirAbierto(req){
  if (req.mode !== 'no-cors') return fetch(req);
  return fetch(new Request(req.url, {mode:'cors', credentials:'omit', referrer:req.referrer, referrerPolicy:req.referrerPolicy})).catch(() => fetch(req));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname.endsWith('tile.openstreetmap.org')) return e.respondWith(guardadoPrimero(req, 'r7-mapa', MAX_MAPA));
  if (u.hostname === 'upload.wikimedia.org' || u.hostname === 'thumb.wikimedia.org' || (u.origin === location.origin && u.pathname.includes('/fotos/'))) return e.respondWith(guardadoPrimero(req, 'r7-fotos', MAX_FOTOS));
  if (u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(guardadoPrimero(req, VERSION));
  const raiz = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' && u.origin === location.origin && u.pathname !== raiz && u.pathname !== raiz + 'index.html') {
    // Las páginas de pueblo y las fichas no se guardan: sin señal se abre lo mismo en la hoja, que sí está guardada
    const [, lg, tipo, id] = u.pathname.slice(raiz.length - 1).match(/^(?:\/(en|pt))?(?:\/(ficha))?(?:\/([\w-]+))?/) || [], q = new URLSearchParams();
    if (lg) q.set('lang', lg);
    if (id && !/^(yo|r|conoces|novedades|privacidad|privacy|privacidade)$/.test(id)) q.set(tipo || 'pueblo', id);
    return e.respondWith(fetch(req).catch(() => Response.redirect(raiz + (String(q) ? '?' + q : ''))));
  }
  if (u.origin === location.origin && (req.mode === 'navigate' || /\.(html|css|js|mjs|json|webmanifest|png|jpg)$/.test(u.pathname)))
    return e.respondWith(redPrimero(req.mode === 'navigate' ? new Request('index.html') : req));
  // Lo demás (CNE en vivo, GoatCounter, Google Maps) va directo a la red
});
