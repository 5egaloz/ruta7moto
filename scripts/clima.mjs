// Pronóstico hora a hora a lo largo de la ruta → data/clima.json
// Fuente: MET Norway, api.met.no (CC BY 4.0, permite uso comercial citándola). Guarda 36 horas,
// así la página siempre encuentra la hora actual aunque una corrida se atrase.
//   node scripts/clima.mjs      (GitHub lo corre cada 2 horas: .github/workflows/clima.yml)
import { readFileSync, writeFileSync } from 'node:fs';

const lee = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * Math.PI / 180));
const ramales = lee('ramales.json'), lineas = [lee('ruta.json').linea, ...(Array.isArray(ramales) ? ramales : ramales.ramales).map(r => r.linea)];

// Un punto cada unos 22 km, sin repetir donde se juntan los caminos
const pts = [];
for (const l of lineas) for (const p of l) if (!pts.some(q => km(p, q) < 22)) pts.push(p);

// Tipo de tiempo, del símbolo de MET: T tormenta, N nieve, A aguanieve, LF/L/LL lluvia fuerte/lluvia/llovizna, B niebla, C nublado, P parcial, D despejado
const tipo = s => /thunder/.test(s) ? 'T' : /snow/.test(s) ? 'N' : /sleet/.test(s) ? 'A' : /heavyrain/.test(s) ? 'LF' : /lightrain/.test(s) ? 'LL' : /rain/.test(s) ? 'L' : /fog/.test(s) ? 'B' : /^cloudy/.test(s) ? 'C' : /partly|fair/.test(s) ? 'P' : 'D';
// La intensidad de la lluvia sale de los milímetros, para que la palabra y el número calcen: llovizna < 0,5 · lluvia < 4 · fuerte desde 4 mm/h
const lluvia = (k, mm) => !/^L/.test(k) ? k : mm < .5 ? 'LL' : mm < 4 ? 'L' : 'LF';
const espera = ms => new Promise(r => setTimeout(r, ms));
async function pedir(p, vez = 0){
  const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${p[0].toFixed(3)}&lon=${p[1].toFixed(3)}`, {headers:{'User-Agent':'guia-ruta/1.0'}, signal:AbortSignal.timeout(15000)}).catch(() => null);
  if (r && r.ok) return (await r.json()).properties.timeseries;
  if (vez < 2) { await espera(1500 * (vez + 1)); return pedir(p, vez + 1); }
  return null;
}
const desde = Math.floor(Date.now() / 36e5) * 36e5, salida = [];
for (let i = 0; i < pts.length; i += 5) {
  await Promise.all(pts.slice(i, i + 5).map(async p => {
    const s = await pedir(p); if (!s) return;
    const horas = [];
    for (let h = 0; h < 36; h++) {
      const x = s.find(y => Date.parse(y.time) === desde + h * 36e5), n = x && x.data.next_1_hours, d = x && x.data.instant.details;
      horas.push(n ? [lluvia(tipo(n.summary.symbol_code), n.details.precipitation_amount ?? 0), Math.round(d.air_temperature), Math.round(d.wind_speed * 3.6), Math.round(d.wind_from_direction), n.details.precipitation_amount ?? 0] : null);
    }
    salida.push([+p[0].toFixed(3), +p[1].toFixed(3), horas]);
  }));
  await espera(300);
}
// Si la fuente falla a medias, no se pisa el archivo bueno
if (salida.length < pts.length * .8) { console.error('Solo respondieron', salida.length, 'de', pts.length, 'puntos: no se guarda nada.'); process.exit(1); }
writeFileSync(new URL('../data/clima.json', import.meta.url), JSON.stringify({fuente:'MET Norway', url:'https://api.met.no/', desde:new Date(desde).toISOString(), puntos:salida}) + '\n');
console.log('Puntos:', salida.length, 'de', pts.length, '| ahora:', JSON.stringify(salida.reduce((a, x) => { const t = x[2][0] && x[2][0][0]; a[t] = (a[t] || 0) + 1; return a; }, {})), '| viento máx:', Math.max(...salida.map(x => x[2][0] ? x[2][0][2] : 0)), 'km/h');
