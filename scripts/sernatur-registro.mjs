// Alojamientos inscritos en el Registro de SERNATUR, con su correo y teléfono públicos. Región 11 (Aysén) por defecto; REGION=10 para Los Lagos.
//   node scripts/sernatur-registro.mjs [Comuna]   →   revisiones/sernatur-<comuna>.json  (no se publica)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const CACHE = 'revisiones/.cache-sernatur/'; mkdirSync(CACHE, {recursive:true});
const COMUNA = process.argv[2] || 'Coyhaique', REGION = process.env.REGION || '11';
const BASE = 'https://serviciosturisticos.sernatur.cl';
const UA = {headers:{'user-agent':'Mozilla/5.0 (ruta7moto; +https://ruta7moto.cl/)'}};
// curl y no fetch: el fetch de Node corta a los 10 s y este sitio es lento
const get = async u => { for (let i = 0; i < 3; i++) { try { return execFileSync('curl', ['-sL', '--max-time', '40', '-A', UA.headers['user-agent'], u], {encoding:'utf8', maxBuffer:2e7}); } catch {} } return ''; };
const limpio = s => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const fichas = new Set();
for (let page = 1; page < 400; page++) {
  const h = await get(`${BASE}/nueva_busqueda.php?page=${page}&tipo_servicio=1&clase_servicio=0&region=${REGION}&comuna=0&nombre=`);
  const nuevos = [...h.matchAll(/href="\/(\d+-[^"]+)"/g)].map(m => m[1]).filter(x => !fichas.has(x));
  if (!nuevos.length) break;
  nuevos.forEach(x => fichas.add(x));
}
console.log(fichas.size, 'fichas en la región', REGION);
// Fichas en paralelo (8 a la vez) y guardadas: volver a correrlo no las pide de nuevo
const bajar = async f => { const c = CACHE + f + '.html'; if (existsSync(c)) return;
  for (let i = 0; i < 3; i++) { try { const {stdout} = await run('curl', ['-sL', '--max-time', '40', '-A', UA.headers['user-agent'], `${BASE}/${f}`], {maxBuffer:2e7}); if (stdout.includes('tituloperfil')) { writeFileSync(c, stdout); return; } } catch {} } };
const cola = [...fichas]; await Promise.all(Array.from({length:8}, async () => { while (cola.length) await bajar(cola.shift()); }));
const out = [];
for (const f of fichas) {
  if (!existsSync(CACHE + f + '.html')) { console.warn('sin ficha', f); continue; }
  const h = readFileSync(CACHE + f + '.html', 'utf8');
  const campo = k => limpio((h.match(new RegExp(k + ':\\s*<b[^>]*>([^<]*)</b>', 'i')) || ['', ''])[1]);
  const dir = campo('Dirección'), loc = campo('Localidad');
  if (!new RegExp(COMUNA, 'i').test(dir + ' ' + loc)) continue;
  const email = campo('Email').toLowerCase();
  const tel = campo('Teléfono');
  const nombre = limpio((h.match(/class="tituloperfil">([^<]*)</) || ['', f])[1]);
  const tipo = limpio((h.match(/<h5>([^<]*)<\/h5>/) || ['', ''])[1]);
  out.push({ficha:BASE + '/' + f, nombre, tipo, email, tel, dir, loc});
}
writeFileSync(`revisiones/sernatur-${COMUNA.toLowerCase()}.json`, JSON.stringify(out, null, 1));
console.log(out.length, 'en', COMUNA, '·', out.filter(x => x.email).length, 'con correo');
