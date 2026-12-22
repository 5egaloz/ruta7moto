// Obras, cortes y tránsito diferido en la Ruta 7, desde la plataforma "Planifica tu Viaje"
// de SERNATUR Aysén (aysenpatagonia.cl/planifica-tu-viaje). Ellos arman sus datos con la
// planilla de faenas de la Unidad Ruta 7 del MOP; aquí se baja ese archivo y se deja solo
// lo que sirve a la hoja: dónde está cada obra (km de nuestra ruta) y sus horarios vigentes.
//   node scripts/transito-mop.mjs   →   data/transito.json
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://ruta7-productos-sernatur.pages.dev/';
const FUENTE = 'https://aysenpatagonia.cl/planifica-tu-viaje';
const r = await fetch(BASE + 'assets/generated/datos-corredor.json', {headers:{'user-agent':'ruta7moto (+https://ruta7moto.cl/)'}});
if (!r.ok) throw new Error('SERNATUR respondió ' + r.status);
const D = await r.json();
const hoy = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Santiago'});

// Km de nuestra hoja: el punto de la ruta más cercano a la obra
const R = JSON.parse(readFileSync('data/ruta.json', 'utf8'));
const RAM = JSON.parse(readFileSync('data/ramales.json', 'utf8')).ramales.filter(x => x.linea);
const rad = x => x * Math.PI / 180;
const dist = (a, b) => { const dl = rad(b[0] - a[0]), dg = rad(b[1] - a[1]);
  return 12742 * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dg / 2) ** 2)); };
const acum = [0]; for (let i = 1; i < R.linea.length; i++) acum[i] = acum[i - 1] + dist(R.linea[i - 1], R.linea[i]);
// La línea incluye el mar de las barcazas y los km de la hoja no (desde el 22-12-2026, km 0 en Puerto Montt):
// cada pueblo es un ancla (su punto de la línea = su km) y entre dos pueblos se interpola
const PUEBLOS = Function('return ' + readFileSync('index.html', 'utf8').match(/const PUEBLOS = (\[[\s\S]*?\]);/)[1])();
const anclas = PUEBLOS.filter(p => R.km[p.n] != null).map(p => {
  let b = {d:Infinity, i:0}; R.linea.forEach((q, i) => { const d = dist([p.lat, p.lng], q); if (d < b.d) b = {d, i}; });
  return [acum[b.i], R.km[p.n]];
}).sort((x, y) => x[0] - y[0]);
const kmDeAcum = a => {
  for (let j = 1; j < anclas.length; j++) if (a <= anclas[j][0]) {
    const [a0, k0] = anclas[j - 1], [a1, k1] = anclas[j];
    return k0 + (k1 - k0) * (a1 > a0 ? (a - a0) / (a1 - a0) : 0);
  }
  return anclas[anclas.length - 1][1];
};
function ubicar(p){
  let best = {d:Infinity, i:0};
  R.linea.forEach((q, i) => { const d = dist(p, q); if (d < best.d) best = {d, i}; });
  if (best.d <= 3) return {km:Math.round(kmDeAcum(acum[best.i]))};
  // Fuera de la Austral: la ruta lateral más cercana
  let ram = {d:Infinity};
  RAM.forEach(x => x.linea.forEach(q => { const d = dist(p, q); if (d < ram.d) ram = {d, id:x.id}; }));
  return ram.d <= 5 ? {ramal:ram.id} : {};
}

const campos = ['tipo', 'sectorDesde', 'sectorHasta', 'puntoReferencia', 'sentido', 'dias', 'diasTexto', 'festivos', 'inicio', 'fin',
  'cruzaMedianoche', 'vigenteDesde', 'vigenteHasta', 'esperaMaxima', 'esperaPorConfirmar', 'detenciones', 'minutosPorDetencion', 'llegarAntes', 'observaciones'];
const solo = o => Object.fromEntries(campos.filter(k => o[k] !== undefined && o[k] !== '').map(k => [k, o[k]]));
const obras = [];
D.segmentos.forEach(s => s.intervenciones.forEach(i => {
  const tz = D.trazadoObras[i.codigo] || D.trazadoObras[i.id];
  if (!tz || !tz.punto) return;
  const restr = (i.restricciones || []).filter(x => !x.vigenteHasta || x.vigenteHasta >= hoy).map(solo);
  // Los cortes totales vienen también en D.cortes, con la misma obra
  D.cortes.filter(c => c.obraCodigo === i.codigo && c.segmentoId === s.id && (!c.vigenteHasta || c.vigenteHasta >= hoy))
    .forEach(c => { if (!restr.some(x => x.tipo === c.tipo && x.inicio === c.inicio && x.vigenteDesde === c.vigenteDesde)) restr.push(solo(c)); });
  obras.push({codigo:i.codigo, tramo:s.referenciaVisitante || (s.desde + ' – ' + s.hasta), nombre:i.obraNombre, obra:i.obra,
    estado:i.estadoObra, termino:i.terminoVigente, lat:tz.punto[0], lng:tz.punto[1], ...ubicar(tz.punto), restricciones:restr});
}));
// Cortes en rutas laterales (Guadal, Chacabuco…): no vienen en los segmentos de la Austral
D.cortes.filter(c => (!c.vigenteHasta || c.vigenteHasta >= hoy) && !obras.some(o => o.codigo === c.obraCodigo)).forEach(c => {
  const tz = D.trazadoObras[c.obraCodigo] || D.trazadoObras[c.obraCodigo.toLowerCase()];
  if (!tz || !tz.punto) return;
  const o = obras.find(x => x.codigo === c.obraCodigo && x.lat === tz.punto[0]);
  if (o) { o.restricciones.push(solo(c)); return; }
  obras.push({codigo:c.obraCodigo, tramo:tz.tramo || c.referenciaVisitante, nombre:c.sectorDesde + (c.sectorHasta && c.sectorHasta !== c.sectorDesde ? ' – ' + c.sectorHasta : ''),
    obra:c.obra, lat:tz.punto[0], lng:tz.punto[1], ...ubicar(tz.punto), restricciones:[solo(c)]});
});
// Una misma obra en dos segmentos (OB-02) sale dos veces en el mismo punto: un solo pin, con dónde rige cada restricción
for (let i = obras.length - 1; i > 0; i--) {
  const j = obras.findIndex(x => x.codigo === obras[i].codigo && x.lat === obras[i].lat && x.lng === obras[i].lng);
  if (j === i) continue;
  const marca = (o, x) => ({...x, donde:x.puntoReferencia || o.tramo});
  if (!obras[j].fundida) { obras[j].restricciones = obras[j].restricciones.map(x => marca(obras[j], x)); obras[j].fundida = true; }
  obras[j].restricciones.push(...obras[i].restricciones.map(x => marca(obras[i], x)));
  obras.splice(i, 1);
}
obras.forEach(o => delete o.fundida);
const porConfirmar = (D.planilla.omitidas || []).filter(o => /confirmar/i.test(o.estado || ''))
  .map(o => ({codigo:o.obraCodigo, tipo:o.tipoTexto, observaciones:o.observaciones}));
const fo = (D.fuentes || []).find(f => f.id === 'obras') || {};
const out = {generado:hoy, emitidaEl:fo.emitidaEl || D.planilla.emitidaEl, venceEl:fo.venceEl, fuente:fo.nombre || 'Planilla de faenas Ruta 7, MOP', url:FUENTE,
  feriados:(D.calendarioFaenas || {}).feriados || [], obras, porConfirmar};
if (obras.length < 5) throw new Error('Muy pocas obras (' + obras.length + '): no se pisa el archivo');
writeFileSync('data/transito.json', JSON.stringify(out, null, 1) + '\n');
console.log(obras.length + ' obras, ' + obras.reduce((n, o) => n + o.restricciones.length, 0) + ' restricciones vigentes; planilla del ' + out.emitidaEl);
obras.forEach(o => console.log(' ', o.codigo, o.km != null ? 'km ' + o.km : o.ramal ? 'ramal ' + o.ramal : '¿?', o.tramo, '·', o.restricciones.map(x => x.tipo + ' ' + x.inicio + '-' + x.fin + ' ' + x.diasTexto).join(' | ')));
