// Pronóstico hora a hora a lo largo de la ruta → data/clima.json
// Fuente: MET Norway, api.met.no (CC BY 4.0, permite uso comercial citándola). Guarda 36 horas,
// así la página siempre encuentra la hora actual aunque una corrida se atrase.
//   node scripts/clima.mjs      (GitHub lo corre cada media hora: .github/workflows/clima.yml)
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
// Si el archivo ya trae el pronóstico de esta hora, solo se renuevan las mediciones
let previo = null; try { previo = lee('clima.json'); } catch {}
if (previo && Date.parse(previo.desde) === desde && previo.puntos.length >= pts.length * .8) salida.push(...previo.puntos); else {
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
// Estaciones automáticas de la Dirección Meteorológica de Chile (uso público citando la fuente): lluvia minuto a minuto.
// Necesita METEOCHILE_USUARIO y METEOCHILE en el entorno (secretos de GitHub); sin ellos sigue con los aeródromos.
const EMA = {410005:[-41.4475, -73.0958, 'Puerto Montt'], 410027:[-41.4794, -72.9689, 'Puerto Montt'], 420015:[-42.7853, -72.835, 'Chaitén'], 430002:[-43.1889, -71.8522, 'Futaleufú'], 440004:[-44.3233, -72.5553, 'Puyuhuapi'],
  450001:[-45.3994, -72.6772, 'Puerto Aysén'], 450004:[-45.5908, -72.1022, 'Coyhaique'], 450022:[-45.5253, -72.0981, 'Coyhaique'], 450005:[-45.9183, -71.6778, 'Balmaceda'], 480002:[-48.4714, -72.5603, "Villa O'Higgins"]};
const num = x => x == null || x === '' ? null : parseFloat(x), utc = m => Date.parse(m.replace(' ', 'T') + 'Z');
async function estaciones(){
  const {METEOCHILE_USUARIO:usuario, METEOCHILE:token} = process.env; if (!usuario || !token) { console.log('Sin clave de la Dirección Meteorológica.'); return []; }
  try {
    const r = await fetch('https://climatologia.meteochile.gob.cl/application/servicios/getDatosRecientesRedEma?' + new URLSearchParams({usuario, token}), {headers:{'User-Agent':'guia-ruta/1.0'}, signal:AbortSignal.timeout(60000)});
    if (!r.ok) throw new Error('estado ' + r.status);
    return ((await r.json()).datosEstaciones || []).map(e => {
      const E = EMA[+(e.estacion || {}).codigoNacional], filas = (Array.isArray(e.datos) ? e.datos : []).filter(x => x.momento).sort((a, b) => utc(b.momento) - utc(a.momento)), u = filas[0]; if (!E || !u) return null;
      const t = num(u.temperatura), v = num(u.fuerzaDelVientoPromedio10Minutos) ?? num(u.fuerzaDelViento), ll = filas.map(x => [utc(u.momento) - utc(x.momento), num(x.aguaCaidaDelMinuto)]).filter(x => x[1] != null && x[0] <= 36e5);
      if (t == null || v == null || ll.length < 10) return null;   // sin pluviómetro no se afirma nada
      const mm = Math.round(ll.reduce((s, x) => s + x[1], 0) * 10) / 10, llueve = mm > 0 && ll.some(x => x[0] <= 30 * 6e4 && x[1] > 0);
      // El cielo no lo mide la estación: lo pone el aeródromo si informó hace poco; si no, solo se dice que no llueve
      const a = medido.find(m => km(m, E) < 25 && m[7] === E[2] && Date.now() / 1000 - m[6] < 5400), cielo = a ? a[2] : 'S', garua = !llueve && a && !'CPDB'.includes(a[2]);   // garúa: el aeródromo la ve aunque no alcance a marcar
      return [E[0], E[1], a && a[2] === 'T' ? 'T' : llueve ? (t <= 1 ? 'N' : lluvia('L', mm)) : cielo, Math.round(t), Math.round(v * 1.852), Math.round(num(u.direccionDelVientoPromedio10Minutos) || 0), utc(u.momento) / 1000, E[2], llueve ? mm : garua ? null : 0];
    }).filter(Boolean);
  } catch (e) { console.log('La Dirección Meteorológica no respondió:', e.name === 'Error' ? e.message : e.name); return []; }
}
const ema = await estaciones(); medido.unshift(...ema);
console.log('Medido:', medido.map(m => m[7] + ' ' + m[2] + ' ' + m[3] + '° ' + m[4] + ' km/h').join(' | ') || 'nada');
writeFileSync(new URL('../data/clima.json', import.meta.url), JSON.stringify({fuente:'MET Norway', url:'https://api.met.no/', desde:new Date(desde).toISOString(), medido, puntos:salida}) + '\n');
console.log('Puntos:', salida.length, 'de', pts.length, '| ahora:', JSON.stringify(salida.reduce((a, x) => { const t = x[2][0] && x[2][0][0]; a[t] = (a[t] || 0) + 1; return a; }, {})), '| viento máx:', Math.max(...salida.map(x => x[2][0] ? x[2][0][2] : 0)), 'km/h');
