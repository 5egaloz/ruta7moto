// Pronóstico hora a hora a lo largo de la ruta → data/clima.json
// Fuente: MET Norway, api.met.no (CC BY 4.0, permite uso comercial citándola). Guarda 36 horas,
// así la página siempre encuentra la hora actual aunque una corrida se atrase.
//   node scripts/clima.mjs      (GitHub lo corre cada hora: .github/workflows/clima.yml)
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
// Mediciones reales de los aeródromos (METAR, aviationweather.gov, datos públicos). Mandan sobre el pronóstico cerca de ellos.
const NOMBRE = {SCTE:'Puerto Montt', SCTN:'Chaitén', SCFT:'Futaleufú', SCAS:'Puerto Aysén', SCCY:'Coyhaique', SCBA:'Balmaceda', SCCC:'Chile Chico', SCHR:'Cochrane', SCOH:"Villa O'Higgins"};
const visto = (w, c) => /TS/.test(w) ? 'T' : /RASN|SNRA|PL/.test(w) ? 'A' : /SN|SG/.test(w) ? 'N' : /\+\w*(RA|DZ)/.test(w) ? 'LF' : /-\w*RA|DZ/.test(w) ? 'LL' : /RA/.test(w) ? 'L' : /(^| )FG/.test(w) ? 'B' : /OVC|BKN|OVX/.test(c) ? 'C' : /SCT|FEW/.test(c) ? 'P' : 'D';
const metar = await fetch('https://aviationweather.gov/api/data/metar?format=json&ids=' + Object.keys(NOMBRE).join(), {headers:{'User-Agent':'guia-ruta/1.0'}, signal:AbortSignal.timeout(15000)}).then(r => r.ok ? r.json() : []).catch(() => []);
const medido = metar.filter(m => NOMBRE[m.icaoId] && m.temp != null && m.wspd != null).map(m => {
  // "VCSH" es chubasco en los alrededores, no en el lugar
  const w = String(m.wxString || '').split(' ').filter(x => !/^(VC|RE)/.test(x)).join(' '), nubes = (m.clouds || []).map(x => x.cover).join(' ') || m.cover || '';
  return [+(+m.lat).toFixed(3), +(+m.lon).toFixed(3), visto(w, nubes), Math.round(m.temp), Math.round(m.wspd * 1.852), typeof m.wdir === 'number' ? m.wdir : 0, m.obsTime, NOMBRE[m.icaoId]];
});
console.log('Medido:', medido.map(m => m[7] + ' ' + m[2] + ' ' + m[3] + '° ' + m[4] + ' km/h').join(' | ') || 'nada');
writeFileSync(new URL('../data/clima.json', import.meta.url), JSON.stringify({fuente:'MET Norway', url:'https://api.met.no/', desde:new Date(desde).toISOString(), medido, puntos:salida}) + '\n');
console.log('Puntos:', salida.length, 'de', pts.length, '| ahora:', JSON.stringify(salida.reduce((a, x) => { const t = x[2][0] && x[2][0][0]; a[t] = (a[t] || 0) + 1; return a; }, {})), '| viento máx:', Math.max(...salida.map(x => x[2][0] ? x[2][0][2] : 0)), 'km/h');
