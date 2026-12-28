// Sube la versión de la página antes de publicar. Cloudflare guarda los .js y .css hasta 4 horas:
// con ?v=VERSION cada publicación pide archivos nuevos y nadie queda con piezas antiguas.
//   node scripts/version.mjs 2026-12-23a
import { readFileSync, writeFileSync } from 'node:fs';
const v = process.argv[2]; if (!/^\d{4}-\d\d-\d\d[a-z]*$/.test(v || '')) { console.error('Uso: node scripts/version.mjs 2026-12-23a'); process.exit(1); }
const f = n => new URL('../' + n, import.meta.url);
const sw = readFileSync(f('sw.js'), 'utf8'), ix = readFileSync(f('index.html'), 'utf8');
// No se puede repetir ni retroceder: con una versión ya usada, los teléfonos y Cloudflare muestran archivos viejos.
const actual = (sw.match(/VERSION = 'r7-([^']*)'/) || [])[1] || '', orden = x => x.slice(0, 10) + String(x.length).padStart(3, '0') + x.slice(10);
if (orden(v) <= orden(actual)) { console.error('La versión actual es', actual + '. Usa una posterior; ' + v + ' ya pasó.'); process.exit(1); }
const sw2 = sw.replace(/VERSION = 'r7-[^']*'/, `VERSION = 'r7-${v}'`);
let n = 0; const ix2 = ix.replace(/((?:src="|href="|register\('|import\('\.\/)(?:ruta-viva\.css|ruta-d\.css|mi-ruta\.css|mi-ruta\.js|i18n\.js|ruta-viva\.js|ruta-d\.js|clima\.js|cortes\.js|cne\.mjs|sw\.js))(?:\?v=[^"']*)?(?=["'])/g, (_, a) => { n++; return a + '?v=' + v; });
if (n !== 11 || !sw2.includes(v)) { console.error('Esperaba 11 archivos en index.html y encontré', n, '- no se guarda nada'); process.exit(1); }
writeFileSync(f('sw.js'), sw2); writeFileSync(f('index.html'), ix2); console.log('Versión', v, 'en', n, 'archivos');
