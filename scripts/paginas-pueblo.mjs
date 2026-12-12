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

// Páginas: los 13 pueblos de la hoja + los desvíos con pueblo (Cisnes, Aysén, Guadal, Tortel, Futaleufú) + Chile Chico e Ibáñez
const coord = n => L.pueblos.find(p => p.n === n);
const PAG = PUEBLOS.map((p, i) => ({n:p.n, lat:p.lat, lng:p.lng, km:p.km, enRuta:true, texto:p.t, foto:p.foto,
  antes:PUEBLOS[i - 1], despues:PUEBLOS[i + 1]}));
D.filter(d => d.id !== 'exploradores').forEach(d => PAG.push({n:d.n, lat:d.lat, lng:d.lng, texto:d.texto, fuentes:d.fuentes,
  foto:(d.fotos || [])[0], desvio:d}));
[['Chile Chico', 'chilechico'], ['Puerto Ingeniero Ibáñez', 'ibanez']].forEach(([n, id]) => {
  const r = RAM.find(x => x.id === id), pt = r.pueblos.find(x => x.n === n);
  PAG.push({n, lat:pt.lat, lng:pt.lng, ramal:r, kmRamal:pt.km});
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
  const dest = DEST.filter(d => d.loc === p.n && activo(d));
  const destIds = new Set(dest.map(d => d.id));

  // Dónde queda
  let queda;
  if (p.enRuta) {
    queda = p.n + ' está en el <b>km ' + p.km + '</b> de la Carretera Austral (Ruta 7), contando desde Chaitén.';
    const tr = [];
    if (p.antes) tr.push('Al norte: <a href="/' + slug(p.antes.n) + '/">' + esc(p.antes.n) + '</a>, a ' + (p.km - p.antes.km) + ' km.');
    if (p.despues) tr.push('Al sur: <a href="/' + slug(p.despues.n) + '/">' + esc(p.despues.n) + '</a>, a ' + (p.despues.km - p.km) + ' km.');
    queda += ' ' + tr.join(' ');
  } else if (p.desvio) {
    const d = p.desvio;
    queda = p.n + ' queda fuera de la Ruta 7, en un desvío: ' + (d.desde === d.hasta
      ? d.a + ' km desde <a href="/' + slug(d.desde) + '/">' + esc(d.desde) + '</a> (ida, y la misma vuelta).'
      : d.a + ' km desde <a href="/' + slug(d.desde) + '/">' + esc(d.desde) + '</a> y ' + d.b + ' km hasta <a href="/' + slug(d.hasta) + '/">' + esc(d.hasta) + '</a>.');
  } else {
    const r = p.ramal;
    queda = p.n + ' queda en la ' + esc(r.ruta) + ', a ' + p.kmRamal + ' km de <a href="/' + slug(r.desde) + '/">' + esc(r.desde) + '</a>'
      + (r.ripio != null ? ' (' + r.ripio + ' % de ripio en ese camino, según OpenStreetMap).' : '.');
  }
  const tramos = p.enRuta ? TRAMOS.filter(t => t.a === p.n || t.b === p.n) : [];
  const tramosHtml = tramos.map(t => '<div class="tramo"><h3>' + esc(t.a) + ' a ' + esc(t.b) + ': ' + (kmDe(t.b) - kmDe(t.a)) + ' km, '
    + t.ripio + ' % ripio</h3><p class="sub">Dificultad ' + esc(t.dif.toLowerCase()) + ' · mejor época: ' + esc(t.temp) + '</p>'
    + lista(t.ojo, o => '<li>' + esc(o) + '</li>') + '</div>').join('');

  // Bencina
  let benc = '';
  if (est.length) {
    benc = est.map(e => {
      const c = [...e.comb].sort((a, b) => ORDEN_COMB.indexOf(a.t) - ORDEN_COMB.indexOf(b.t));
      const soloDiesel = c.length && c.every(x => x.t === 'Diésel');
      const f = c.map(x => x.fecha).sort().pop();
      return '<div class="estacion"><h3>' + esc(MARCA[e.marca] || e.nombre) + ' · ' + esc(e.direccion) + '</h3>'
        + (soloDiesel ? '<p class="ojo">Solo diésel: no hay gasolina.</p>' : '')
        + '<p class="precios">' + c.map(x => '<span><b>' + esc(x.t) + '</b> $' + fmt(x.precio) + '</span>').join('') + '</p>'
        + '<p class="sub">Precio informado a la CNE el ' + fecha(f) + '. <a href="https://www.google.com/maps/dir/?api=1&amp;destination=' + e.lat + ',' + e.lng + '" target="_blank" rel="noopener">Cómo llegar</a></p></div>';
    }).join('');
  } else benc = '<p class="ojo">No hay bencinera informada a la CNE en ' + esc(p.n) + '. Carga antes de llegar.</p>';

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
    const wa = d.whatsapp ? 'https://wa.me/' + d.whatsapp + '?text=' + encodeURIComponent('Hola, vengo de Ruta 7 Moto (https://ruta7moto.cl/) y quería consultar por ' + d.nombre + '.') : '';
    return '<div class="destacado"><span class="sello">Destacado</span><h3>' + esc(d.nombre) + '</h3><p class="sub">' + esc(l.sub) + (d.horario ? ' · ' + esc(d.horario) : '') + '</p>'
      + (d.desc ? '<p>' + esc(d.desc) + '</p>' : '')
      + (wa ? '<p><a class="boton" href="' + wa + '" target="_blank" rel="noopener" data-wa="' + esc(d.id) + '">Escribir por WhatsApp</a></p>' : '') + '</div>'; }).join('');

  const nAloj = aloj.length, nCom = comida.length, nTal = taller.length;
  const partes = [est.length ? est.length + (est.length === 1 ? ' bencinera' : ' bencineras') + ' con precio CNE' : 'sin bencinera',
    nAloj + ' alojamientos', nTal ? nTal + (nTal === 1 ? ' taller' : ' talleres') : 'sin taller registrado', nCom + ' lugares para comer'];
  const titulo = p.n + (p.enRuta ? ' en moto por la Ruta 7' : ' en moto, desvío de la Ruta 7') + ': bencina, alojamiento y talleres';
  const desc = p.n + (p.enRuta ? ', km ' + p.km + ' de la Carretera Austral' : ', Carretera Austral') + ': ' + partes.join(', ') + '. Obras del MOP y km al pueblo siguiente.';

  const ld = {'@context':'https://schema.org', '@graph':[
    {'@type':'BreadcrumbList', itemListElement:[{'@type':'ListItem', position:1, name:'Ruta 7 en moto', item:SITIO},
      {'@type':'ListItem', position:2, name:p.n, item:p.url}]},
    {'@type':'WebPage', '@id':p.url, url:p.url, name:titulo, description:desc, inLanguage:'es', dateModified:hoy,
      isPartOf:{'@id':SITIO + '#web'}, about:{'@type':'Place', name:p.n + ', Región de Aysén, Chile',
        geo:{'@type':'GeoCoordinates', latitude:p.lat, longitude:p.lng}}, ...(foto ? {primaryImageOfPage:SITIO + foto.src.replace(/^\//, '')} : {})},
  ]};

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
.pueblos{columns:2;gap:24px;padding-left:18px}
@media (min-width:640px){.pueblos{columns:3}}
.pie{background:var(--tinta);color:#fff;padding:24px 16px;font-size:14px}
.pie a{color:#fff}
.pie div{max-width:760px;margin:0 auto}
</style>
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
<script>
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
