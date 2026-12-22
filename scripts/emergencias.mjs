// Servicios de emergencia de OpenStreetMap: carabineros, bomberos y salud (hospitales, CESFAM, postas rurales, mutuales).
// Misma zona que actualizar-datos.mjs (provincia de Palena + Región de Aysén). Fer, 2026-12-22.
//   node scripts/emergencias.mjs   → data/emergencias.json
// Fuera: lo argentino (Gendarmería, Aldea Beleiro, El Límite), consultas privadas, dentistas, Teletón y salud mental.
// Casi nada trae teléfono en OSM: la página muestra siempre los números nacionales (131, 132, 133).
import { writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sumarExtra } from './localidades.mjs';

const sh = promisify(execFile);
const UA = 'Ruta7Moto/0.1 (github.com/5egaloz/ruta7moto)';
const OVERPASS = [
  'https://lz4.overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
// El mismo polígono de actualizar-datos.mjs
const POLY_PTS = [
  [-42.55,-73.2],[-42.2,-72.9],[-41.8,-72.8],[-41.6,-72.85],[-41.52,-73.02],[-41.42,-73.02],[-41.42,-72.8],[-41.6,-72.55],[-41.9,-72.25],[-42.3,-72.15],[-42.55,-72.05],[-43.0,-71.72],[-43.6,-71.72],[-44.1,-71.68],[-44.5,-71.45],
  [-45.0,-71.33],[-45.6,-71.33],[-46.0,-71.6],[-46.3,-71.66],[-46.7,-71.68],[-47.0,-71.9],
  [-47.3,-71.95],[-47.7,-72.25],[-48.1,-72.35],[-48.6,-72.5],[-49.25,-73.1],[-49.25,-75.9],[-46.5,-75.9],[-43.6,-75.0],[-43.6,-73.2],
];
const POLY = POLY_PTS.map(p => p.join(' ')).join(' ');
function dentro(lat, lng) {
  let ok = false;
  for (let i = 0, j = POLY_PTS.length - 1; i < POLY_PTS.length; j = i++) {
    const [yi, xi] = POLY_PTS[i], [yj, xj] = POLY_PTS[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
const km = (a, b) => {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
};
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function consulta(cuerpo) {
  const q = '[out:json][timeout:180];(' + cuerpo + ');out tags center qt;';
  for (let intento = 0; intento < 3; intento++) {
    for (const url of OVERPASS) {
      try {
        const { stdout } = await sh('curl', ['-s', '-m', '240', '-A', UA, url, '--data-urlencode', 'data=' + q], { maxBuffer: 64 << 20 });
        // Con remark el servidor cortó a medias (timeout o memoria): la respuesta viene incompleta
        if (stdout.startsWith('{')) { const j = JSON.parse(stdout); if (j.elements?.length && !j.remark) return j.elements; if (j.remark) console.log('  ', url, 'incompleto:', j.remark.slice(0, 60)); }
        console.log('  ', url, stdout.slice(0, 60).replace(/\s+/g, ' '));
      } catch (e) { console.log('  ', url, e.message.slice(0, 60)); }
    }
    await new Promise(r => setTimeout(r, 20_000 * (intento + 1)));
  }
  throw new Error('Ningún servidor Overpass respondió');
}

// Lado argentino que cae dentro del polígono aproximado
const ARGENTINA = /gendarmer[ií]a|aldea beleiro|el l[ií]mite/i;
// Mal ubicados en OSM: "Tenencia La Junta" está dibujada a 4 km de Puyuhuapi, a 45 km de La Junta (La Junta ya tiene su retén)
const SACAR = new Set(['w580944378']);
// Islas del golfo Corcovado frente a Chaitén (Chulín, Talcán, Chana, Nayahue): no se llega en moto
const islaCorcovado = (lat, lng) => lat > -43.0 && lat < -42.5 && lng < -72.85;
// Salud que no sirve en una emergencia en ruta
// Clínicas privadas fuera (Fer: públicos y mutuales); la ACHS se reconoce antes como mutual
const FUERA_SALUD = /^cl[ií]nica|teleton|cosam|dental|odonto|rehabilitaci|cl[ií]nico militar|gendarmer|personal de|centro m[eé]dico|sur austral|psic|kine|[oó]ptica/i;

function clasificar(t) {
  const n = t.name || '';
  if (ARGENTINA.test(n)) return null;
  if (t.amenity === 'police') {
    const sub = /subcomisar/i.test(n) ? 'Subcomisaría' : /comisar/i.test(n) ? 'Comisaría' : /tenencia/i.test(n) ? 'Tenencia'
      : /ret[eé]n/i.test(n) ? 'Retén' : /prefectura/i.test(n) ? 'Prefectura' : /fronteriz/i.test(n) ? 'Control fronterizo' : 'Carabineros';
    return ['carabineros', sub, n || 'Carabineros'];
  }
  if (t.amenity === 'fire_station') return /brigada forestal|conaf/i.test(n) ? null : ['bomberos', 'Bomberos', n || 'Bomberos'];
  if (t.emergency === 'ambulance_station') return ['salud', 'Ambulancia (SAMU)', n || 'Base de ambulancias'];
  const salud = t.amenity === 'hospital' || t.amenity === 'clinic' || t.amenity === 'doctors' || t.healthcare;
  if (!salud || !n) return null;
  if (/achs|mutual|ist\b/i.test(n)) return ['salud', 'Mutual (accidentes)', n];
  if (FUERA_SALUD.test(n) || t.amenity === 'dentist' || t.healthcare === 'dentist') return null;
  if (/posta|estaci[oó]n m[eé]dico rural|puesto sanitario/i.test(n)) return ['salud', 'Posta rural', n];
  if (/cesfam|consultorio|cecosf|cescof|cesco|sapu|centro de salud familiar/i.test(n)) return ['salud', 'Consultorio (CESFAM)', n];
  if (t.amenity === 'hospital' || /hospital/i.test(n)) return ['salud', 'Hospital', n];
  return null;
}

const els = (await consulta(
  `node["place"~"^(city|town|village)$"](poly:"${POLY}");` +
  `nwr["amenity"~"^(police|fire_station|hospital|clinic|doctors)$"](poly:"${POLY}");` +
  `nwr["healthcare"~"^(hospital|clinic|centre|doctor)$"](poly:"${POLY}");` +
  `nwr["emergency"="ambulance_station"](poly:"${POLY}");`
)).filter(e => { const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon; return lat != null && dentro(lat, lng); });

const pueblos = sumarExtra(els.filter(e => e.tags?.place && e.tags.name && !ARGENTINA.test(e.tags.name))
  .map(e => ({ n: e.tags.name, lat: e.lat ?? e.center.lat, lng: e.lon ?? e.center.lon, peso: { city: 3, town: 2, village: 1 }[e.tags.place] })));

const items = [];
for (const e of els) {
  const t = e.tags || {};
  if (t.place || SACAR.has(e.type[0] + e.id)) continue;
  const c = clasificar(t);
  if (!c) continue;
  const [tipo, sub, n] = c;
  const lat = e.lat ?? e.center.lat, lng = e.lon ?? e.center.lon;
  if (islaCorcovado(lat, lng)) continue;
  // El mismo lugar mapeado dos veces (nodo y edificio, o tres nodos con el mismo nombre): queda uno.
  // "Carabineros" a secas es el mismo retén del pueblo; dos postas a menos de 1 km también son la misma.
  const generico = x => x === 'Carabineros' || x === 'Bomberos';
  if (items.some(x => x.tipo === tipo && km(x, { lat, lng }) < (sub === 'Posta rural' ? 1 : 0.6)
    && (norm(x.n) === norm(n) || x.sub === sub || generico(x.sub) || generico(sub)))) continue;
  // Pueblo más cercano, igual que en actualizar-datos.mjs
  let cerca = null, dist = Infinity;
  for (const p of pueblos) {
    if (p.radio && km({ lat, lng }, p) > p.radio) continue;
    const d = km({ lat, lng }, p) - (p.peso || 1) * 1.5;
    if (d < dist) { dist = d; cerca = p; }
  }
  const it = { id: e.type[0] + e.id, tipo, sub, n, lat: +lat.toFixed(5), lng: +lng.toFixed(5), loc: cerca?.n || null, kmLoc: cerca ? Math.round(km({ lat, lng }, cerca)) : null };
  const tel = t.phone || t['contact:phone'] || t['emergency:phone'];
  if (tel) it.tel = tel;
  items.push(it);
}
items.sort((a, b) => b.lat - a.lat);

const cuenta = {};
items.forEach(i => cuenta[i.tipo] = (cuenta[i.tipo] || 0) + 1);
console.log('Servicios de emergencia:', items.length, cuenta);
await writeFile(new URL('../data/emergencias.json', import.meta.url), JSON.stringify({
  generado: new Date().toISOString().slice(0, 10),
  fuente: 'OpenStreetMap',
  numeros: [
    { tipo: 'salud', n: 'Ambulancia (SAMU)', tel: '131' },
    { tipo: 'bomberos', n: 'Bomberos', tel: '132' },
    { tipo: 'carabineros', n: 'Carabineros', tel: '133' },
  ],
  items,
}, null, 1) + '\n');
