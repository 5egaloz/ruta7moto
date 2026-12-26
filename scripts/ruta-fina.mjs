// Curvas finas del camino para la vista "Cerca" (data/ruta-fina.json). No toca data/ruta.json ni data/ramales.json:
// por cada par de puntos seguidos de esas líneas guarda los puntos que van entre medio, a unos 6 m del camino real.
// Volver a correrlo cada vez que se vuelva a trazar la ruta o un ramal.   node scripts/ruta-fina.mjs
import { readFile, writeFile } from 'node:fs/promises';
const lee = async f => JSON.parse(await readFile(new URL('../data/' + f, import.meta.url), 'utf8'));
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const PUEBLOS = Function('return ' + html.match(/const PUEBLOS = (\[[\s\S]*?\]);/)[1])();
const osrm = async pts => { const j = await (await fetch('https://router.project-osrm.org/route/v1/driving/' + pts.map(p => p[1] + ',' + p[0]).join(';') + '?overview=full&geometries=geojson', {headers:{'User-Agent':'Ruta7Moto/1.0 ruta-fina.mjs'}, signal:AbortSignal.timeout(40000)})).json();
  if (j.code !== 'Ok') throw new Error('OSRM ' + j.code); return j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]); };
const m = (a, b) => 111320 * Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180));
function simplificar(p, tol){   // Douglas-Peucker en metros
  if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], k = Math.cos(a[0] * Math.PI / 180), X = q => (q[1] - a[1]) * k * 111320, Y = q => (q[0] - a[0]) * 111320, dx = X(b), dy = Y(b), L = Math.hypot(dx, dy); let max = 0, i = 0;
  for (let j = 1; j < p.length - 1; j++) { const d = L ? Math.abs(dy * X(p[j]) - dx * Y(p[j])) / L : Math.hypot(X(p[j]), Y(p[j])); if (d > max) { max = d; i = j; } }
  return max <= tol ? [a, b] : simplificar(p.slice(0, i + 1), tol).slice(0, -1).concat(simplificar(p.slice(i), tol)); }
function entre(gruesa, fina){
  let j = 0, sueltos = 0; const pos = gruesa.map(g => { let k = -1; for (let i = j; i < fina.length; i++) if (m(fina[i], g) < 15) { k = i; break; } if (k >= 0) j = k; else sueltos++; return k; });
  const s = gruesa.slice(1).map((b, i) => { const x = pos[i], y = pos[i + 1]; if (x < 0 || y < 0 || y <= x) return [];
    let ant = gruesa[i].map(v => Math.round(v * 1e5)); return simplificar(fina.slice(x, y + 1), 6).slice(1, -1).flatMap(q => { const r = q.map(v => Math.round(v * 1e5)), d = [r[0] - ant[0], r[1] - ant[1]]; ant = r; return d; }); });
  return {s, sueltos}; }
const out = {}, R = await lee('ruta.json'), T = (await lee('ramales.json')).ramales;
for (const [id, linea, puntos] of [['main', R.linea, PUEBLOS.map(p => [p.lat, p.lng])], ...T.map(r => [r.id, r.linea, r.puntos])]) {
  const {s, sueltos} = entre(linea, await osrm(puntos)); out[id] = s;
  console.log(id, linea.length, '→', linea.length + s.reduce((a, x) => a + x.length / 2, 0), sueltos ? 'sin calce: ' + sueltos : ''); await new Promise(r => setTimeout(r, 1100)); }
await writeFile(new URL('../data/ruta-fina.json', import.meta.url), JSON.stringify(out));
