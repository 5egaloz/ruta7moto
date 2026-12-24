// Pueblos de la Ruta 7 que OpenStreetMap no marca como city/town/village.
// Raúl Marín Balmaceda (2026-12-14): sus negocios quedaban en "La Junta, 49 km" (aviso de una usuaria).
// Sin ellos, los negocios de Villa Santa Lucía quedaban en "Futaleufú", los de Amengual en
// "Puerto Cisnes", los de Bertrand en "Puerto Guadal" y los de Ñirehuao en "Aldea Beleiro" (Argentina). actualizar-datos.mjs los suma a la lista.
// Corrido solo, vuelve a calcular la localidad de data/lugares.json sin bajar nada:
//   node scripts/localidades.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const PUEBLOS_EXTRA = [
  { n: 'Villa Santa Lucía', lat: -43.413, lng: -72.364, peso: 1 },
  { n: 'Villa Amengual', lat: -44.746, lng: -72.208, peso: 1 },
  { n: 'Puerto Bertrand', lat: -47.0159, lng: -72.8277, peso: 1 },
  { n: 'Puerto Yungay', lat: -47.962, lng: -73.383, peso: 1 },
  { n: 'Villa Ortega', lat: -45.372, lng: -71.9927, peso: 1 },
  { n: 'Villa Ñirehuao', lat: -45.2689, lng: -71.7181, peso: 1 },
  { n: 'Villa La Tapera', lat: -44.6478, lng: -71.672, peso: 1 },
  { n: 'Puerto Raúl Marín Balmaceda', lat: -43.7771, lng: -72.9521, peso: 1 },
  // 2026-12-14, revisión de Fer: caseríos cuyos negocios caían en un pueblo lejano (Puerto Edén salía "a 150 km" de Yungay).
  // Coordenadas: centro de sus propios negocios, o las de la ruta lateral en ramales.json.
  // radio: solo se quedan con lo que tienen a 20 km o menos (si no, un glaciar quedaba "en Bahía Murta, a 146 km").
  { n: 'Puerto Edén', lat: -49.1278, lng: -74.4099, peso: 1, radio: 20 },
  { n: 'Bahía Murta', lat: -46.4597, lng: -72.677, peso: 1, radio: 20 },
  { n: 'Puerto Sánchez', lat: -46.5913, lng: -72.5794, peso: 1, radio: 20 },
  { n: 'El Amarillo', lat: -43.0109, lng: -72.488, peso: 1, radio: 20 },
  { n: 'Puerto Cárdenas', lat: -43.1754, lng: -72.4302, peso: 1, radio: 20 },
  { n: 'Caleta Gonzalo', lat: -42.5604, lng: -72.6035, peso: 1, radio: 20 },
  { n: 'El Blanco', lat: -45.8106, lng: -71.9203, peso: 1, radio: 20 },
  { n: 'Los Torreones', lat: -45.4261, lng: -72.4251, peso: 1, radio: 20 },
  { n: 'Puerto Ramírez', lat: -43.4883, lng: -72.1176, peso: 1, radio: 20 },
  { n: 'Mallín Grande', lat: -46.7273, lng: -72.4648, peso: 1, radio: 20 },
  { n: 'Fachinal', lat: -46.5473, lng: -72.2245, peso: 1, radio: 20 },
  { n: 'Valle Chacabuco', lat: -47.117, lng: -72.486, peso: 1, radio: 20 },
  // 2026-12-22: la hoja empieza en Puerto Montt. Caletas de las barcazas y caseríos del tramo norte
  { n: 'Caleta La Arena', lat: -41.6885, lng: -72.6505, peso: 1, radio: 15 },
  { n: 'Caleta Puelche', lat: -41.7422, lng: -72.6499, peso: 1, radio: 10 },
  { n: 'Contao', lat: -41.8025, lng: -72.7187, peso: 1, radio: 15 },
  { n: 'Hornopirén', lat: -41.9661, lng: -72.4707, peso: 2 },
];

const km = (a, b) => {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
};

// Pueblo más cercano; los grandes ganan un poco de margen (mismo criterio que actualizar-datos.mjs)
export function localidad(punto, pueblos){
  let cerca = null, dist = Infinity;
  for (const p of pueblos) {
    if (p.radio && km(punto, p) > p.radio) continue;
    const d = km(punto, p) - (p.peso || 1) * 1.5;
    if (d < dist) { dist = d; cerca = p; }
  }
  return cerca ? { loc: cerca.n, kmLoc: Math.round(km(punto, cerca)) } : { loc: null, kmLoc: null };
}

export function sumarExtra(pueblos){
  const ya = new Set(pueblos.map(p => p.n));
  return pueblos.concat(PUEBLOS_EXTRA.filter(p => !ya.has(p.n)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ruta = new URL('../data/lugares.json', import.meta.url);
  const datos = JSON.parse(await readFile(ruta, 'utf8'));
  // Solo se mueve un lugar si uno de los pueblos agregados le queda más cerca que su localidad actual
  let cambios = 0;
  for (const l of datos.lugares) {
    for (const p of PUEBLOS_EXTRA) {
      const d = km(l, p);
      if (p.radio && d > p.radio) continue;
      if (l.loc !== p.n && (l.kmLoc == null || d < l.kmLoc)) { l.loc = p.n; l.kmLoc = Math.round(d); cambios++; }
    }
  }
  datos.pueblos = sumarExtra(datos.pueblos).map(({ n, lat, lng }) => ({ n, lat, lng }));
  await writeFile(ruta, JSON.stringify(datos, null, 1));
  console.log('Localidades cambiadas:', cambios);
}
