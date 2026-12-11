// Baja de la CNE (Bencina en Línea, api.bencinaenlinea.cl) las bencineras de Aysén y del sur de Los Lagos,
// con qué combustible venden y su precio, y guarda data/bencina.json.
// Es la fuente oficial: las estaciones informan sus precios a la CNE. La página pide los precios en vivo
// y usa este archivo de respaldo si la CNE no responde. GitHub lo corre solo cada día
// (.github/workflows/bencina.yml); a mano:
//   node scripts/bencina-cne.mjs
import { writeFile } from 'node:fs/promises';
import { API_CNE, estacionesCNE, MINIMO_ESTACIONES } from '../cne.mjs';

const r = await fetch(API_CNE);
if (!r.ok) throw new Error('CNE respondió ' + r.status);
const estaciones = estacionesCNE(await r.json());

// Si la CNE responde vacío o a medias, no pisar el archivo bueno: la página se quedaría sin precios
if (estaciones.length < MINIMO_ESTACIONES) { console.error('La CNE devolvió solo', estaciones.length, 'bencineras: no se guarda nada.'); process.exit(1); }
await writeFile(new URL('../data/bencina.json', import.meta.url),
  JSON.stringify({fuente:'CNE, Bencina en Línea (bencinaenlinea.cl)', generado:new Date().toISOString().slice(0, 10), estaciones}, null, 1));
console.log('Bencineras:', estaciones.length, '| con gasolina:', estaciones.filter(e => e.comb.some(c => c.t !== 'Diésel')).length);
