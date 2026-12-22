// Trazado real de la Ruta 7 entre los pueblos de la hoja y km por camino desde el km 0 de Puerto Montt.
// Los km no cuentan el mar: se restan los tramos en barcaza (La Arena–Puelche, Hornopirén–Leptepú, Fiordo Largo–Caleta Gonzalo),
// igual que el letrero del km 0, que pone Chaitén a 160 km.
// Usa OSRM (router.project-osrm.org, datos de OpenStreetMap) y guarda data/ruta.json.
//   node scripts/trazar-ruta.mjs
// Los pueblos se leen de la constante PUEBLOS de index.html, así hay una sola lista.
import { readFile, writeFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const PUEBLOS = Function('return ' + html.match(/const PUEBLOS = (\[[\s\S]*?\]);/)[1])();

// Pasos obligados entre dos pueblos, para seguir un camino que no es el más corto: {'Pueblo': [lat, lng]}.
// Mañihuales → Coyhaique: desde el 12-12-2026 la hoja va por Villa Ortega (Ruta 7 original, pedido de Fer);
// el pavimento por el lado de Puerto Aysén (X-500 y 240) queda como alternativa en su casilla.
const VIA = {};
const pts = PUEBLOS.flatMap(p => VIA[p.n] ? [{p}, {via:VIA[p.n]}] : [{p}]);
const coords = pts.map(x => x.p ? x.p.lng + ',' + x.p.lat : x.via[1] + ',' + x.via[0]).join(';');
const r = await fetch('https://router.project-osrm.org/route/v1/driving/' + coords + '?overview=full&geometries=geojson&steps=true');
const j = await r.json();
if (j.code !== 'Ok') throw new Error('OSRM: ' + j.code + ' ' + (j.message || ''));

// Douglas-Peucker en grados: 0,0004 son unos 40 m, suficiente para el mapa
function simplificar(pts, tol){
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.abs(dy * x - dx * y + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(dx, dy) || 1);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [a, b];
  return simplificar(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplificar(pts.slice(idx), tol));
}
const linea = simplificar(j.routes[0].geometry.coordinates, 0.0004).map(([lng, lat]) => [+lat.toFixed(5), +lng.toFixed(5)]);

let acc = 0;
const km = { [PUEBLOS[0].n]: 0 };
j.routes[0].legs.forEach((l, i) => {
  const mar = l.steps.filter(s => s.mode === 'ferry').reduce((a, s) => a + s.distance, 0);
  acc += (l.distance - mar) / 1000; if (pts[i + 1].p) km[pts[i + 1].p.n] = Math.round(acc);
});

await writeFile(new URL('../data/ruta.json', import.meta.url), JSON.stringify({
  generado: new Date().toISOString().slice(0, 10),
  fuente: 'OSRM sobre OpenStreetMap',
  km, linea,
}));
// Los km de PUEBLOS en index.html y el total de la portada quedan iguales a los del trazado
let html2 = html;
for (const [n, k] of Object.entries(km)) {
  const nombre = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(\\{n:([\'"])' + nombre + '\\2, km:)\\d+');
  if (!re.test(html2)) throw new Error('No encontré ' + n + ' en PUEBLOS');
  html2 = html2.replace(re, '$1' + k);
}
html2 = html2.replace(/(<dd id="fKm">)\d+( km<\/dd>)/, '$1' + km[PUEBLOS[PUEBLOS.length - 1].n] + '$2');
if (html2 !== html) await writeFile(new URL('../index.html', import.meta.url), html2);
console.log('Puntos:', j.routes[0].geometry.coordinates.length, '→', linea.length);
console.log(km);
