// Pedazo de camino real entre la Ruta 7 y el inicio de cada ruta lateral (data/empalmes.json). La lateral se dibuja desde unos
// 300 m después del cruce (trazar-ramales.mjs, 'recortar') y la línea del recorrido unía ese hueco con una recta fuera del camino.
// Por cada lateral guarda dos caminos hasta su inicio: desde el punto de la Ruta 7 anterior al cruce y desde el siguiente.
// Volver a correrlo cada vez que se vuelva a trazar la ruta o un ramal, después de ruta-fina.mjs.   node scripts/empalmes.mjs
import { readFile, writeFile } from 'node:fs/promises';
const lee = async f => JSON.parse(await readFile(new URL('../data/' + f, import.meta.url), 'utf8'));
const osrm = async pts => { const j = await (await fetch('https://router.project-osrm.org/route/v1/driving/' + pts.map(p => p[1] + ',' + p[0]).join(';') + '?overview=full&geometries=geojson', {headers:{'User-Agent':'Ruta7Moto/1.0 empalmes.mjs'}, signal:AbortSignal.timeout(40000)})).json();
  if (j.code !== 'Ok') throw new Error('OSRM ' + j.code); return j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]); };
const m = (a, b) => 111320 * Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180));
const largo = l => l.slice(1).reduce((s, p, i) => s + m(l[i], p), 0);
// Punto de la línea más cercano a p: distancia en metros y trozo
function pie(l, p){ let r = {d:1e9}; const c = Math.cos(p[0] * Math.PI / 180) * 111320;
  for (let i = 1; i < l.length; i++) { const ax = (l[i-1][1] - p[1]) * c, ay = (l[i-1][0] - p[0]) * 111320, dx = (l[i][1] - l[i-1][1]) * c, dy = (l[i][0] - l[i-1][0]) * 111320, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + t * dx, ay + t * dy); if (d < r.d) r = {d, i:i - 1, t}; }
  return r; }
const R = (await lee('ruta.json')).linea, T = (await lee('ramales.json')).ramales, F = (await lee('ruta-fina.json')).main, fina = [], trozo = [];
R.forEach((p, i) => { fina.push(p); trozo.push(i); let [y, x] = p.map(v => Math.round(v * 1e5)); const d = F[i] || []; for (let k = 0; k < d.length; k += 2) { fina.push([(y += d[k]) / 1e5, (x += d[k + 1]) / 1e5]); trozo.push(i); } });
const out = {_nota:'Camino real entre la Ruta 7 y el inicio de cada ruta lateral. Lo genera scripts/empalmes.mjs'};
for (const r of T) {
  const ini = r.linea[0], a = pie(fina, ini); if (a.d < 20 || a.d > 1500) { console.log(r.id, 'sin empalme:', Math.round(a.d), 'm'); continue; }
  let via = await osrm(r.puntos.slice(0, 2)); await new Promise(s => setTimeout(s, 1100));
  // La lateral puede partir en el pueblo mismo, a un lado de la Ruta 7: entonces se busca la calle entre la ruta y ese punto
  if (!via.slice(0, pie(via, ini).i + 1).some(p => pie(fina, p).d < 9)) { via = await osrm([fina[a.i], ini]); await new Promise(s => setTimeout(s, 1100)); }
  const b = pie(via, ini);
  if (b.d > 30) { console.log(r.id, 'OJO: el camino pasa a', Math.round(b.d), 'm del inicio'); continue; }
  // Hacia atrás desde el inicio de la lateral hasta tocar la Ruta 7
  let k = b.i; while (k > 0 && pie(fina, via[k]).d > 9) k--;
  const j = pie(fina, via[k]), i = trozo[j.i], tramo = via.slice(k, b.i + 1).map(p => p.map(v => +v.toFixed(5)));
  if (j.d > 15) { console.log(r.id, 'OJO: no toca la Ruta 7,', Math.round(j.d), 'm'); continue; }
  const antes = fina.slice(trozo.indexOf(i) + 1, j.i + 1), desp = fina.slice(j.i + 1).slice(0, trozo.slice(j.i + 1).filter(x => x === i).length).reverse();
  out[r.id] = {i, a:[...antes, ...tramo], b:[...desp, ...tramo]};
  console.log(r.id, 'cruce en el punto', i, '| hueco', Math.round(a.d), 'm | camino', Math.round(largo([...tramo, ini])), 'm | puntos', out[r.id].a.length, out[r.id].b.length);
}
await writeFile(new URL('../data/empalmes.json', import.meta.url), JSON.stringify(out));
