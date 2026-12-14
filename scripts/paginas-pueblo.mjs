// Una página por pueblo para Google (ruta7moto.cl/cochrane/, /chaiten/…): la gente busca "bencina Cochrane"
// o "alojamiento Villa O'Higgins", no "Carretera Austral". Todo sale de los mismos datos de la hoja:
// PUEBLOS y TRAMOS de index.html, data/lugares.json (OSM), data/bencina.json (CNE), data/transito.json (MOP),
// data/desvios.json, data/ramales.json, data/destacados.json y data/fotos.json. Sin texto inventado.
//   node scripts/paginas-pueblo.mjs   →   <slug>/index.html + sitemap.xml
// Corre solo en GitHub Actions cada vez que cambian los datos (.github/workflows/paginas.yml).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';

const SITIO = 'https://ruta7moto.cl/';
const leer = f => JSON.parse(readFileSync(f, 'utf8'));
const L = leer('data/lugares.json'), B = leer('data/bencina.json'), T = leer('data/transito.json');
const D = leer('data/desvios.json').desvios, RAM = leer('data/ramales.json').ramales;
const DEST = leer('data/destacados.json').destacados || [], F = leer('data/fotos.json');
const QH = existsSync('data/que-hacer.json') ? leer('data/que-hacer.json').pueblos : [];
const html = readFileSync('index.html', 'utf8');
const hoy = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Santiago'});

// PUEBLOS y TRAMOS se leen de index.html para que haya una sola fuente
const bloque = nombre => { const i = html.indexOf('const ' + nombre + ' = ['); if (i < 0) throw new Error('No encontré ' + nombre);
  const j = html.indexOf('\n];', i); return Function('"use strict";return ' + html.slice(i + nombre.length + 9, j + 2))(); };
const PUEBLOS = bloque('PUEBLOS'), TRAMOS = bloque('TRAMOS');
const kmDe = n => PUEBLOS.find(p => p.n === n).km;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug = n => n.replace(/['’]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = n => n.toLocaleString('es-CL');
const fecha = f => !f ? '' : new Date(f.slice(0, 10) + 'T12:00').toLocaleDateString('es-CL', {day:'numeric', month:'long', year:'numeric'});
const rad = x => x * Math.PI / 180;
const dist = (a, b) => { const dl = rad(b.lat - a.lat), dg = rad(b.lng - a.lng);
  return 12742 * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dg / 2) ** 2)); };
// Mismo nombre de archivo local que index.html (archivoLocal)
const archivoLocal = u => decodeURIComponent(u.split('?')[0].split('/').pop().replace(/^\d+px-/, ''))
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120);

// Páginas: los pueblos de la hoja + los desvíos con pueblo (Cisnes, Aysén, Guadal, Tortel, Futaleufú) + Chile Chico, Ibáñez, Raúl Marín Balmaceda
// + caseríos (Puerto Ramírez, Mallín Grande, Bahía Murta, El Amarillo, Puerto Cárdenas, Puerto Edén)
const coord = n => L.pueblos.find(p => p.n === n);
const PAG = PUEBLOS.map((p, i) => ({n:p.n, lat:p.lat, lng:p.lng, km:p.km, enRuta:true, texto:p.t, foto:p.foto,
  antes:PUEBLOS[i - 1], despues:PUEBLOS[i + 1]}));
D.filter(d => d.id !== 'exploradores').forEach(d => PAG.push({n:d.n, lat:d.lat, lng:d.lng, texto:d.texto, fuentes:d.fuentes,
  foto:(d.fotos || [])[0], desvio:d}));
[['Chile Chico', 'chilechico'], ['Puerto Ingeniero Ibáñez', 'ibanez'], ['Puerto Raúl Marín Balmaceda', 'raulmarin']].forEach(([n, id]) => {
  const r = RAM.find(x => x.id === id), pt = r.pueblos.find(x => x.n === n);
  PAG.push({n, lat:pt.lat, lng:pt.lng, ramal:r, kmRamal:pt.km});
});
// Caseríos sin pueblo en la hoja ni ruta lateral (2026-12-14): su distancia es en línea recta al pueblo de la Austral más cercano
[['Puerto Ramírez', 'futaleufu'], ['Mallín Grande', 'chilechico']].forEach(([n, id]) => {
  const r = RAM.find(x => x.id === id), pt = r.pueblos.find(x => x.n === n);
  PAG.push({n, lat:pt.lat, lng:pt.lng, ramal:r, kmRamal:pt.km});
});
[
  ['Bahía Murta', false, 'Queda fuera de la Ruta 7, a orillas del lago General Carrera; se entra por un camino de ripio que sale de la Austral al norte de Puerto Río Tranquilo.'],
  ['El Amarillo', true, 'Está sobre la Carretera Austral, al sur de Chaitén, junto a la entrada sur del Parque Pumalín y a las termas de El Amarillo.'],
  ['Puerto Cárdenas', true, 'Está sobre la Carretera Austral, a orillas del lago Yelcho, entre Chaitén y Villa Santa Lucía.'],
  ['Puerto Edén', false, 'No hay camino: Puerto Edén está en la isla Wellington y solo se llega por mar.'],
].forEach(([n, enAustral, texto]) => {
  const c = L.pueblos.find(x => x.n === n);
  const base = PAG.filter(x => x.enRuta).sort((a, b) => dist(c, a) - dist(c, b))[0];
  // A Puerto Edén no se llega por tierra: una distancia en línea recta no le sirve a nadie
  const km = Math.round(dist(c, base));
  PAG.push({n, lat:c.lat, lng:c.lng, caserio:{texto, enAustral, base:km < 60 ? base : null, km}});
});
PAG.forEach(p => { p.slug = slug(p.n); p.url = SITIO + p.slug + '/'; });

// Fotos: la del pueblo (p-…/c-…) o la primera del desvío; si no hay, la de un atractivo del pueblo
const FOTO_ID = Object.fromEntries([...F.lugares.map(l => [l.id, l.foto]), ...Object.entries(F.pueblos)]);
function fotoDe(p){
  let f = typeof p.foto === 'string' ? FOTO_ID[p.foto] : p.foto;
  if (!f) f = L.lugares.find(l => l.loc === p.n && l.foto)?.foto;
  if (!f) return null;
  const local = 'fotos/' + archivoLocal(f.url);
  return {...f, src:existsSync(local) ? '/' + local : f.url.split('?')[0]};
}

const MARCA = {4:'Shell', 5:'Copec', 151:'Aramco'};
const ORDEN_COMB = ['93', '95', '97', 'Diésel'];
function bencinas(p){
  return B.estaciones.filter(e => dist(p, e) <= 12).sort((a, b) => dist(p, a) - dist(p, b));
}
// Obras del MOP entre el pueblo anterior y el siguiente (km de la hoja)
function obras(p){
  const desde = p.enRuta ? (p.antes?.km ?? 0) : null, hasta = p.enRuta ? (p.despues?.km ?? 9999) : null;
  return (T.obras || []).filter(o => p.enRuta ? o.km != null && o.km >= desde && o.km <= hasta
    : o.ramal && (o.ramal === p.desvio?.id || o.ramal === p.ramal?.id || (RAM.find(r => r.id === o.ramal)?.pueblos || []).some(x => x.n === p.n)));
}
const activo = d => (!d.desde || d.desde <= hoy) && (!d.hasta || d.hasta >= hoy);

function lista(items, fila){ return items.length ? '<ul class="lista">' + items.map(fila).join('') + '</ul>' : ''; }
const telLink = t => t ? ' · <a href="tel:' + esc(t.replace(/[^+\d]/g, '')) + '">' + esc(t) + '</a>' : '';
const gm = l => 'https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(l.n + ', ' + l.loc + ', Aysén, Chile');
const filaLugar = l => '<li><a class="nombre" href="' + gm(l) + '" target="_blank" rel="noopener">' + esc(l.n) + '</a>'
  + ' <span class="sub">' + esc(l.cocina ? l.sub + ', ' + [].concat(l.cocina).join(', ') : l.sub) + '</span>' + telLink(l.tel) + '</li>';

function pagina(p){
  const del = L.lugares.filter(l => l.loc === p.n);
  const de = c => del.filter(l => l.cat === c).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  const aloj = de('alojamiento'), comida = de('comida'), taller = de('taller'), ver = de('atractivo'), balsa = de('balsa');
  const est = bencinas(p), foto = fotoDe(p); let ob = obras(p);
  // Bencineras de OpenStreetMap en el pueblo que no informan precios a la CNE (p. ej. Mañihuales): existen, pero sin precio
  const sinCne = L.lugares.filter(l => l.cat === 'bencina' && l.loc === p.n && !est.some(e => dist(l, e) < 0.5));
  const nBenc = est.length + sinCne.length;
  const horaOsm = h => String(h).replace('24/7', 'las 24 horas').replace(/Mo-Su/g, 'lunes a domingo').replace(/Mo-Sa/g, 'lunes a sábado').replace(/Mo-Fr/g, 'lunes a viernes');
  // cerca: el negocio queda en un lugar sin página propia (p. ej. Puerto Sánchez) y se muestra en el pueblo más cercano
  const dest = DEST.filter(d => (d.loc === p.n || d.cerca === p.n) && activo(d));
  const destIds = new Set(dest.map(d => d.id));
  // Mapa del pueblo: [lat, lng, capa, nombre, detalle, teléfono, destacado]
  const pin = (l, capa, det) => [l.lat, l.lng, capa, l.n, det || '', l.tel || '', destIds.has(l.id) ? 1 : 0];
  const PINES = [
    ...sinCne.map(l => [l.lat, l.lng, 'bencina', l.n, (l.aviso || 'No informa precios a la CNE') + (l.horario ? ' · ' + horaOsm(l.horario) : ''), l.tel || '', 0]),
    ...est.map(e => [e.lat, e.lng, 'bencina', MARCA[e.marca] || e.nombre,
      e.comb.slice().sort((a, b) => ORDEN_COMB.indexOf(a.t) - ORDEN_COMB.indexOf(b.t)).map(c => c.t + ' $' + fmt(c.precio)).join(' · '), '', 0]),
    ...aloj.map(l => pin(l, 'alojamiento', l.sub)),
    ...taller.map(l => pin(l, 'taller', l.desc ? l.sub + ': ' + l.desc : l.sub)),
    ...comida.map(l => pin(l, 'comida', l.cocina ? l.sub + ', ' + [].concat(l.cocina).join(', ') : l.sub)),
  ].filter(x => x[0] != null);

  // Dónde queda
  let queda;
  if (p.enRuta) {
    queda = esc(p.n) + ' está en el <b>km ' + p.km + '</b> de la Carretera Austral (Ruta 7), contando desde Chaitén.';
    const tr = [];
    if (p.antes) tr.push('Al norte: <a href="/' + slug(p.antes.n) + '/">' + esc(p.antes.n) + '</a>, a ' + (p.km - p.antes.km) + ' km.');
    if (p.despues) tr.push('Al sur: <a href="/' + slug(p.despues.n) + '/">' + esc(p.despues.n) + '</a>, a ' + (p.despues.km - p.km) + ' km.');
    queda += ' ' + tr.join(' ');
  } else if (p.desvio) {
    const d = p.desvio;
    queda = esc(p.n) + ' queda fuera de la Ruta 7, en un desvío: ' + (d.desde === d.hasta
      ? d.a + ' km desde <a href="/' + slug(d.desde) + '/">' + esc(d.desde) + '</a> (ida, y la misma vuelta).'
      : d.a + ' km desde <a href="/' + slug(d.desde) + '/">' + esc(d.desde) + '</a> y ' + d.b + ' km hasta <a href="/' + slug(d.hasta) + '/">' + esc(d.hasta) + '</a>.');
  } else if (p.caserio) {
    const c = p.caserio;
    queda = esc(c.texto) + (c.base ? ' El pueblo de la hoja de ruta más cercano es <a href="/' + slug(c.base.n) + '/">' + esc(c.base.n) + '</a>, a unos ' + c.km + ' km en línea recta.' : '');
  } else {
    const r = p.ramal;
    queda = esc(p.n) + ' queda en la ' + esc(r.ruta) + ', a ' + p.kmRamal + ' km de <a href="/' + slug(r.desde) + '/">' + esc(r.desde) + '</a>'
      + (r.ripio != null ? ' (' + r.ripio + ' % de ripio en ese camino, según OpenStreetMap).' : '.');
  }
  const tramos = p.enRuta ? TRAMOS.filter(t => t.a === p.n || t.b === p.n) : [];
  const tramosHtml = tramos.map(t => '<div class="tramo"><h3>' + esc(t.a) + ' a ' + esc(t.b) + ': ' + (kmDe(t.b) - kmDe(t.a)) + ' km, '
    + t.ripio + ' % ripio</h3><p class="sub">Dificultad ' + esc(t.dif.toLowerCase()) + ' · mejor época: ' + esc(t.temp) + '</p>'
    + lista(t.ojo, o => '<li>' + esc(o) + '</li>') + '</div>').join('');

  // Bencina
  let benc = '';
  if (nBenc) {
    benc = est.map(e => {
      const c = [...e.comb].sort((a, b) => ORDEN_COMB.indexOf(a.t) - ORDEN_COMB.indexOf(b.t));
      const soloDiesel = c.length && c.every(x => x.t === 'Diésel');
      const f = c.map(x => x.fecha).sort().pop();
      return '<div class="estacion"><h3>' + esc(MARCA[e.marca] || e.nombre) + ' · ' + esc(e.direccion) + '</h3>'
        + (soloDiesel ? '<p class="ojo">Solo diésel: no hay gasolina.</p>' : '')
        + '<p class="precios">' + c.map(x => '<span><b>' + esc(x.t) + '</b> $' + fmt(x.precio) + '</span>').join('') + '</p>'
        + '<p class="sub">Precio informado a la CNE el ' + fecha(f) + '. <a href="https://www.google.com/maps/dir/?api=1&amp;destination=' + e.lat + ',' + e.lng + '" target="_blank" rel="noopener">Cómo llegar</a></p></div>';
    }).join('') + sinCne.map(l => '<div class="estacion"><h3>' + esc(l.n) + '</h3>'
      + (l.aviso ? '<p class="ojo">' + esc(l.aviso) + '</p>' : '')
      + '<p class="sub">Esta bencinera no informa precios a la CNE' + (l.horario ? '. Horario en OpenStreetMap: ' + esc(horaOsm(l.horario)) : '') + '. Confirma antes de contar con ella. '
      + '<a href="https://www.google.com/maps/dir/?api=1&amp;destination=' + l.lat + ',' + l.lng + '" target="_blank" rel="noopener">Cómo llegar</a></p></div>').join('');
  } else benc = '<p class="ojo">No hay bencinera registrada en ' + esc(p.n) + '. Carga antes de llegar.</p>';

  // Obras
  const obSin = ob.filter(o => !(o.restricciones || []).length).length; ob = ob.filter(o => (o.restricciones || []).length);
  const obHtml = (ob.length ? ob.map(o => '<div class="obra"><h3>' + esc(o.nombre) + '</h3><p class="sub">' + esc(o.tramo) + (o.km != null ? ' · km ' + o.km : '') + ' · ' + esc(o.obra) + '</p>'
    + lista(o.restricciones || [], r => '<li>' + (r.tipo === 'corte' ? '<b>Corte</b>' : r.tipo === 'diferido' ? '<b>Tránsito diferido</b>' : '<b>' + esc(r.tipo) + '</b>')
      + ', ' + esc(r.diasTexto || '') + (r.inicio ? ', de ' + esc(r.inicio) + ' a ' + esc(r.fin) : '')
      + (r.esperaMaxima ? '; espera de hasta ' + r.esperaMaxima + ' min' : '') + (r.vigenteHasta ? ' (hasta el ' + fecha(r.vigenteHasta) + ')' : '') + '.</li>')
    + '</div>').join('') : '<p>Sin cortes ni tránsito diferido en este tramo según la planilla del MOP.</p>')
    + (obSin ? '<p class="sub">Además hay ' + obSin + (obSin === 1 ? ' obra' : ' obras') + ' sin restricción de tránsito informada.</p>' : '');
  const vencida = T.venceEl && T.venceEl < hoy;
  const obFuente = '<p class="sub">Fuente: ' + esc(T.fuente) + ', planilla emitida el ' + fecha(T.emitidaEl) + (T.venceEl ? ', vigente hasta el ' + fecha(T.venceEl) : '') + '. '
    + (vencida ? '<b>La planilla ya venció: confirma en la fuente antes de salir.</b> ' : '')
    + 'Revisado el ' + fecha(T.generado) + '. <a href="' + esc(T.url) + '" target="_blank" rel="noopener">Ver la fuente</a>.</p>';

  // Destacados primero
  const destHtml = dest.map(d => { const l = L.lugares.find(x => x.id === d.id) || {n:d.nombre, sub:'', loc:p.n};
    const wa = d.whatsapp ? 'https://wa.me/' + String(d.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent('Hola, vengo de Ruta 7 Moto (https://ruta7moto.cl/) y quería consultar por ' + d.nombre + '.') : '';
    return '<div class="destacado"><span class="sello">Destacado</span><h3>' + esc(d.nombre) + '</h3><p class="sub">' + esc(l.sub) + (d.loc !== p.n ? ' · queda en <b>' + esc(d.loc) + '</b>' : '') + (d.horario ?' · ' + esc(d.horario) : '') + '</p>'
      + (d.desc ? '<p>' + esc(d.desc) + '</p>' : '')
      + (wa ? '<p><a class="boton" href="' + wa + '" target="_blank" rel="noopener" data-wa="' + esc(d.id) + '">Escribir por WhatsApp</a></p>' : '') + '</div>'; }).join('');

  const nAloj = aloj.length, nCom = comida.length, nTal = taller.length;
  const partes = [est.length ? est.length + (est.length === 1 ? ' bencinera' : ' bencineras') + ' con precio CNE' : sinCne.length ? 'bencinera sin precio CNE' : 'sin bencinera',
    nAloj ? nAloj + (nAloj === 1 ? ' alojamiento' : ' alojamientos') : 'sin alojamiento registrado', nTal ? nTal + (nTal === 1 ? ' taller' : ' talleres') : 'sin taller registrado', nCom ? nCom + (nCom === 1 ? ' lugar para comer' : ' lugares para comer') : 'sin lugar para comer registrado'];
  const titulo = p.n + (p.enRuta || p.caserio?.enAustral ? ' en moto por la Ruta 7' : ' en moto, desvío de la Ruta 7') + ': bencina, alojamiento y talleres';
  const desc = p.n + (p.enRuta ? ', km ' + p.km + ' de la Carretera Austral' : ', Carretera Austral') + ': ' + partes.join(', ') + '. Obras del MOP y km al pueblo siguiente.';

  const ld = {'@context':'https://schema.org', '@graph':[
    {'@type':'BreadcrumbList', itemListElement:[{'@type':'ListItem', position:1, name:'Ruta 7 en moto', item:SITIO},
      {'@type':'ListItem', position:2, name:p.n, item:p.url}]},
    {'@type':'WebPage', '@id':p.url, url:p.url, name:titulo, description:desc, inLanguage:'es', dateModified:hoy,
      isPartOf:{'@id':SITIO + '#web'}, about:{'@type':'Place', name:p.n + ', Región de Aysén, Chile',
        geo:{'@type':'GeoCoordinates', latitude:p.lat, longitude:p.lng}}, ...(foto ? {primaryImageOfPage:SITIO + foto.src.replace(/^\//, '')} : {})},
  ]};

  // Qué hacer: investigado en sitios oficiales, blogs y foros de motoqueros (data/que-hacer.json); lo no confirmado se marca
  const qh = QH.find(x => x.loc === p.n);
  const dominio = u => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  const qhHtml = qh ? (qh.resumen ? '<p>' + esc(qh.resumen) + '</p>' : '') + lista(qh.actividades, a => '<li><b>' + esc(a.t) + '</b>'
      + (a.verificar ? ' <span class="pc">Por confirmar</span>' : '') + '<br>' + esc(a.d)
      + (a.km != null || a.ripio ? '<br><span class="sub">' + [a.km != null ? 'a unos ' + a.km + ' km' : '', a.ripio ? 'camino de ripio' : ''].filter(Boolean).join(', ') + '</span>' : '')
      + (a.fuentes.length ? '<br><span class="sub">Fuente: ' + a.fuentes.slice(0, 2).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(dominio(u)) + '</a>').join(', ') + '</span>' : '') + '</li>')
    + '<p class="sub">Recopilado de sitios oficiales, blogs de viaje y foros de motoqueros. Lo marcado <span class="pc">Por confirmar</span> conviene preguntarlo en el pueblo. ¿Sabes algo que falte? Escribe a <a href="mailto:contacto@ruta7moto.cl">contacto@ruta7moto.cl</a>.</p>' : '';

  const otros = PAG.filter(x => x !== p);
  const seccion = (id, h, cuerpo) => cuerpo ? '<section id="' + id + '"><h2>' + h + '</h2>' + cuerpo + '</section>' : '';

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} | Ruta 7 Moto</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${p.url}">
<meta name="theme-color" content="#0B6B3A">
<link rel="icon" href="/compartir/icono-192.png">
<link rel="apple-touch-icon" href="/compartir/icono-180.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ruta 7 Moto">
<meta property="og:url" content="${p.url}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${foto ? SITIO + esc(foto.src.replace(/^\//, '')) : SITIO + 'compartir/tarjeta.jpg'}">
<meta property="og:locale" content="es_CL">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&display=swap" rel="stylesheet">
<style>
:root{--papel:#fff;--tinta:#1E2124;--tinta-2:#575C61;--regla:#CDD1D4;--rojo:#D11A1A;--lago:#0F7F8C;--verde:#0B6B3A;--oro:#B8860B}
*{box-sizing:border-box}
body{margin:0;background:var(--papel);color:var(--tinta);font:16px/1.55 "Bricolage Grotesque",system-ui,sans-serif}
a{color:var(--lago)}
.cab{background:var(--verde);color:#fff;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.cab a{color:#fff;text-decoration:none;font-weight:700}
.cab .hoja{border:1px solid #fff;border-radius:6px;padding:6px 10px;font-weight:600;font-size:15px}
main{max-width:760px;margin:0 auto;padding:0 16px 48px}
.migas{font-size:14px;color:var(--tinta-2);margin:14px 0 4px}
h1{font-size:clamp(28px,6vw,42px);line-height:1.1;margin:4px 0 12px;font-stretch:80%;font-weight:800}
h2{font-size:24px;margin:36px 0 10px;padding-top:12px;border-top:2px solid var(--tinta);font-stretch:85%}
h3{font-size:17px;margin:14px 0 2px}
figure{margin:0 0 14px}
figure img{width:100%;height:auto;max-height:420px;object-fit:cover;display:block;border-radius:4px}
figcaption,.sub{font-size:14px;color:var(--tinta-2)}
.lead{font-size:18px}
.ojo{color:var(--rojo);font-weight:600}
.precios{display:flex;flex-wrap:wrap;gap:6px 18px;margin:6px 0;font-size:18px}
.estacion,.obra,.tramo,.destacado{padding:10px 0;border-bottom:1px solid var(--regla)}
.destacado{border:2px solid var(--oro);border-radius:6px;padding:12px 14px;margin:10px 0}
.sello{display:inline-block;background:var(--oro);color:#fff;font-size:13px;font-weight:700;padding:2px 8px;border-radius:3px}
.boton{display:inline-block;background:#1E8E3E;color:#fff;text-decoration:none;font-weight:700;padding:10px 14px;border-radius:6px}
.lista{padding-left:18px;margin:6px 0}
.lista li{margin:4px 0}
.nombre{font-weight:600}
.pc{display:inline-block;background:#FFF3CD;color:#6B4E00;font-size:12px;font-weight:700;padding:1px 6px;border-radius:3px;vertical-align:1px}
.pueblos{columns:2;gap:24px;padding-left:18px}
@media (min-width:640px){.pueblos{columns:3}}
.pie{background:var(--tinta);color:#fff;padding:24px 16px;font-size:14px}
.pie a{color:#fff}
.pie div{max-width:760px;margin:0 auto}
#mapa{height:380px;margin:8px 0 4px;border:1px solid var(--regla);border-radius:4px;background:#e8e8e8}
@media (min-width:640px){#mapa{height:460px}}
.pin{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--pc);border:2px solid #fff;box-shadow:0 1px 4px rgb(0 0 0 / .45)}
.pin svg{width:15px;height:15px}
.pin-prem{width:36px;height:36px;outline:3px solid #E8B923}.pin-prem svg{width:19px;height:19px}
.grupo{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--pc);color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgb(0 0 0 / .45);font:700 13px/1 "Bricolage Grotesque",system-ui,sans-serif}
.leaflet-popup-content{font:15px/1.4 "Bricolage Grotesque",system-ui,sans-serif;margin:10px 12px}
.leaflet-popup-content b{display:block}.leaflet-popup-content .t{display:block;color:var(--tinta-2);font-size:13px}
.leaflet-popup-content .acc{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px}
.leaflet-control-layers label{font:15px "Bricolage Grotesque",system-ui,sans-serif}
</style>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" integrity="sha512-h9FcoyWjHcOcmEVkxOfTLnmZFWIH0iZhZT1H2TbOq55xssQGEJHEaIm+PgoUaZbRvQTNTluNOEfb1ZRy6D3BOw==" crossorigin="anonymous">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css" integrity="sha512-mQ77VzAakzdpWdgfL/lM1ksNy89uFgibRQANsNneSTMD/bj0Y/8+94XMwYhnbzx8eki2hrbPpDm0vD0CiT2lcg==" crossorigin="anonymous">
</head>
<body>
<header class="cab"><a href="/">Ruta 7 Moto</a><a class="hoja" href="/#hoja">Abrir la hoja de ruta</a></header>
<main>
<p class="migas"><a href="/">Ruta 7 en moto</a> › ${esc(p.n)}</p>
<h1>${esc(titulo)}</h1>
${foto ? '<figure><img src="' + esc(foto.src) + '" alt="' + esc(p.n) + '" width="960" height="540" fetchpriority="high"><figcaption>Foto: ' + esc(foto.autor) + ', ' + esc(foto.licencia) + ' (<a href="' + esc(foto.fuente) + '" target="_blank" rel="noopener">Wikimedia Commons</a>)</figcaption></figure>' : ''}
<p class="lead">${queda}</p>
${p.texto ? '<p>' + esc(p.texto) + '</p>' : ''}
${p.fuentes ? '<p class="sub">Fuentes: ' + p.fuentes.map(f => '<a href="' + esc(f.u) + '" target="_blank" rel="noopener">' + esc(f.t) + '</a>').join(', ') + '</p>' : ''}
<p class="sub">En ${esc(p.n)}: ${partes.join(' · ')}.</p>
${seccion('que-hacer', 'Qué hacer en ' + esc(p.n), qhHtml)}
${PINES.length ? '<section id="en-el-mapa"><h2>' + esc(p.n) + ' en el mapa</h2><div id="mapa" role="region" aria-label="' + esc('Mapa de ' + p.n + ' con bencineras, alojamientos, talleres y lugares para comer') + '"></div><p class="sub">Muestra u oculta cada tipo arriba a la derecha del mapa. Mapa: © colaboradores de OpenStreetMap.</p></section>' : ''}
${seccion('bencina', 'Bencina en ' + esc(p.n), benc + '<p class="sub">Precios de <a href="https://www.bencinaenlinea.cl/" target="_blank" rel="noopener">Bencina en Línea (CNE)</a>, revisados el ' + fecha(B.generado) + '. En la <a href="/#hoja">hoja de ruta</a> calculas si te alcanza el estanque hasta la próxima.</p>')}
${seccion('obras', 'Obras y esperas cerca de ' + esc(p.n), obHtml + obFuente)}
${tramosHtml ? seccion('tramos', 'Los tramos', tramosHtml + '<p class="sub">Km por camino; el % de ripio sale de OpenStreetMap y es aproximado.</p>') : ''}
${seccion('dormir', 'Dónde dormir en ' + esc(p.n), destHtml + lista(aloj.filter(l => !destIds.has(l.id)), filaLugar))}
${seccion('talleres', 'Talleres y gomerías', lista(taller, l => filaLugar(l).replace('</li>', (l.desc ? '<br><span class="sub">' + esc(l.desc) + '</span>' : '') + '</li>')))}
${seccion('comer', 'Dónde comer', lista(comida, filaLugar))}
${seccion('balsas', 'Balsas y barcazas', lista(balsa, filaLugar) + (balsa.length ? '<p class="sub">Revisa horarios y tarifas con el operador antes de salir.</p>' : ''))}
${seccion('ver', 'Qué ver', lista(ver, filaLugar))}
<p class="sub">Negocios y lugares: © colaboradores de OpenStreetMap (ODbL). Si falta tu negocio o un dato está mal, escribe a <a href="mailto:contacto@ruta7moto.cl">contacto@ruta7moto.cl</a>. Página revisada el ${fecha(hoy)}.</p>
<section id="pueblos"><h2>Otros pueblos de la ruta</h2><ul class="pueblos">${otros.map(x => '<li><a href="/' + x.slug + '/">' + esc(x.n) + '</a></li>').join('')}</ul></section>
</main>
<footer class="pie"><div><a href="/">Ruta 7 Moto</a>: la Carretera Austral en moto, de Chaitén a Villa O'Higgins, kilómetro a kilómetro. Hecha en Coyhaique.</div></footer>
${PINES.length ? `<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js" integrity="sha512-puJW3E/qXDqYp9IfhAI54BJEaWIfloJ7JWs7OeD5i6ruC9JZL1gERT1wjtwXFlh7CjE7ZJ+/vcRZRkIYIb6p4g==" crossorigin="anonymous"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js" integrity="sha512-OFs3W4DIZ5ZkrDhBFtsCP6JXtMEDGmhl0QPlmWYBJay40TT1n3gt2Xuw8Pf/iezgW9CdabjkNChRqozl/YADmg==" crossorigin="anonymous"></script>
<script>
(function(){
if (!window.L) { document.getElementById('mapa').innerHTML = '<p style="padding:16px">No se pudo cargar el mapa. Revisa tu señal.</p>'; return; }
var PINES = ${JSON.stringify(PINES).replace(/</g, '\\u003c')}, CENTRO = [${p.lat}, ${p.lng}], PUEBLO = ${JSON.stringify(p.n).replace(/</g, '\\u003c')};
var COLOR = {bencina:'#0F7F8C', alojamiento:'#7048E8', taller:'#1E2124', comida:'#E8590C'};
var ICONO = {
  bencina:'<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 9h6M14 11h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  alojamiento:'<path d="M3 19V6M3 14h18v5M21 14a3.5 3.5 0 0 0-3.5-3.5H11V14"/><circle cx="7" cy="11" r="1.8"/>',
  taller:'<path d="M14.7 6.3a4 4 0 0 0-5.3 5.3L3 18l3 3 6.4-6.4a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  comida:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 0-3.5 2.5-3.5 6v4H17"/>'};
var NOMBRE = {bencina:'Bencineras', alojamiento:'Alojamientos', taller:'Talleres', comida:'Dónde comer'};
var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var icono = function(c, prem){ return L.divIcon({className:'', iconSize: prem ? [36, 36] : [26, 26],
  html:'<span class="pin' + (prem ? ' pin-prem' : '') + '" style="--pc:' + COLOR[c] + '"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONO[c] + '</svg></span>'}); };
var mapa = L.map('mapa', {scrollWheelZoom:false}).setView(CENTRO, 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(mapa);
var capas = {}, todos = [];
['bencina', 'alojamiento', 'taller', 'comida'].forEach(function(c){
  if (!PINES.some(function(x){ return x[2] === c; })) return;
  capas[c] = c === 'alojamiento' || c === 'comida'
    ? L.markerClusterGroup({showCoverageOnHover:false, maxClusterRadius:40, iconCreateFunction:function(g){
        return L.divIcon({className:'', iconSize:[32, 32], html:'<span class="grupo" style="--pc:' + COLOR[c] + '">' + g.getChildCount() + '</span>'}); }})
    : L.layerGroup();
});
PINES.forEach(function(x){
  var q = encodeURIComponent(x[3] + ', ' + PUEBLO + ', Aysén, Chile');
  var m = L.marker([x[0], x[1]], {icon:icono(x[2], x[6]), title:x[3], keyboard:true, zIndexOffset: x[6] ? 1000 : 0})
    .bindPopup('<b>' + esc(x[3]) + '</b>' + (x[6] ? '<span class="t">Destacado</span>' : '') + (x[4] ? '<span class="t">' + esc(x[4]) + '</span>' : '')
      + '<div class="acc"><a href="https://www.google.com/maps/search/?api=1&query=' + q + '" target="_blank" rel="noopener">Ver en Google Maps</a>'
      + '<a href="https://www.google.com/maps/dir/?api=1&destination=' + x[0] + ',' + x[1] + '" target="_blank" rel="noopener">Cómo llegar</a>'
      + (x[5] ? '<a href="tel:' + esc(x[5].replace(/[^+\\d]/g, '')) + '">' + esc(x[5]) + '</a>' : '') + '</div>', {maxWidth:250});
  capas[x[2]].addLayer(m); todos.push([x[0], x[1]]);
});
var filtro = {};
Object.keys(capas).forEach(function(c){ capas[c].addTo(mapa); filtro[NOMBRE[c]] = capas[c]; });
L.control.layers(null, filtro, {collapsed:false, position:'topright'}).addTo(mapa);
// Encuadra lo que está cerca del pueblo (dentro de 5 km), sin irse a los alojamientos lejanos
var cerca = todos.filter(function(t){ return mapa.distance(CENTRO, t) < 5000; });
if (cerca.length > 1) mapa.fitBounds(cerca, {padding:[24, 24], maxZoom:15});
})();
</script>
` : ''}<script>
// GoatCounter: la misma cuenta de la hoja; los clics al WhatsApp de un Destacado cuentan como wa/<id>
(function(){var s=document.createElement('script');s.async=true;s.src='https://gc.zgo.at/count.js';s.dataset.goatcounter='https://ruta7moto.goatcounter.com/count';document.head.append(s);
document.addEventListener('click',function(e){var a=e.target.closest('[data-wa]');if(a&&window.goatcounter&&goatcounter.count)goatcounter.count({path:'wa/'+a.dataset.wa,title:'WhatsApp destacado',event:true});});})();
</script>
</body>
</html>
`;
}

// Borra páginas de pueblos que ya no existen (solo carpetas que este script creó: tienen la marca)
const MARCA_ARCHIVO = '.pagina-pueblo';
for (const d of readdirSync('.', {withFileTypes:true}))
  if (d.isDirectory() && existsSync(d.name + '/' + MARCA_ARCHIVO) && !PAG.some(p => p.slug === d.name)) rmSync(d.name, {recursive:true});
for (const p of PAG) {
  if (existsSync(p.slug) && !existsSync(p.slug + '/' + MARCA_ARCHIVO)) throw new Error('La carpeta ' + p.slug + ' ya existe y no es una página de pueblo');
  mkdirSync(p.slug, {recursive:true});
  writeFileSync(p.slug + '/index.html', pagina(p));
  writeFileSync(p.slug + '/' + MARCA_ARCHIVO, '');
}

// Sitemap: la hoja (3 idiomas) + una entrada por pueblo
const alt = '\n    <xhtml:link rel="alternate" hreflang="es" href="' + SITIO + '"/>\n    <xhtml:link rel="alternate" hreflang="en" href="' + SITIO + '?lang=en"/>\n    <xhtml:link rel="alternate" hreflang="pt" href="' + SITIO + '?lang=pt"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="' + SITIO + '"/>';
const url = (loc, extra = '') => '  <url>\n    <loc>' + loc + '</loc>\n    <lastmod>' + hoy + '</lastmod>' + extra + '\n  </url>';
writeFileSync('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
  + [url(SITIO, alt), url(SITIO + '?lang=en', alt), url(SITIO + '?lang=pt', alt), ...PAG.map(p => url(p.url))].join('\n') + '\n</urlset>\n');

// Lista de enlaces para index.html (entre las marcas <!-- pueblos --> … <!-- /pueblos -->), para que Google llegue a las páginas
const ini = '<!-- pueblos -->', fin = '<!-- /pueblos -->';
if (html.includes(ini)) {
  const enlaces = PAG.map(p => '<a href="' + p.slug + '/">' + esc(p.n) + '</a>').join(' · ');
  const nuevo = html.slice(0, html.indexOf(ini) + ini.length) + enlaces + html.slice(html.indexOf(fin));
  if (nuevo !== html) writeFileSync('index.html', nuevo);
}
console.log(PAG.length + ' páginas: ' + PAG.map(p => p.slug).join(', '));
