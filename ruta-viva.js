/* Propuesta C: la ruta viva.
   El vehículo avanza por el camino real al bajar por la hoja, pinta lo recorrido, gasta estanque y se sube a la barcaza.
   Se carga después del script de index.html y usa sus datos (PUEBLOS, RAMALES, mapa, carga, VIAJE...). */
(() => {
if (!mapa) return;
const cont = document.getElementById('mapa'), lista = document.getElementById('listaHoja');
const ES_PC = () => innerWidth > 1000;   // tamaño de las piezas del mapa; para saber dónde está el mapa: mapaAlLado() de index.html
/* Tres cámaras (Fer, 25-12-2026): Cerca va pegada a la carretera, Medio muestra el tramo y Lejos la zona completa.
   Se recuerda la elegida. Con ahorro de datos se parte en Medio: Cerca baja más pedazos de mapa. */
const VISTAS = {cerca:[13, 13], medio:[10, 9], lejos:[8, 7]};
let vista = 'cerca'; try { vista = localStorage.getItem('ruta7-vista') || (navigator.connection && navigator.connection.saveData ? 'medio' : 'cerca'); } catch {}
if (!VISTAS[vista]) vista = 'cerca';
const ZOOM = () => VISTAS[vista][ES_PC() ? 0 : 1];
const km2 = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return 6371 * Math.hypot(x, y); };
const largo = l => { let s = 0; for (let i = 1; i < l.length; i++) s += km2(l[i-1], l[i]); return s; };
// Con solo la diferencia de latitud ya se descarta casi todo el camino: mismo resultado, muchas menos cuentas
const cercano = (l, p) => { let m = 1e9, k = 0; const G = 6371 * Math.PI / 180; for (let i = 0; i < l.length; i++) { if (Math.abs(l[i][0] - p[0]) * G > m + 1e-6) continue; const d = km2(l[i], p); if (d < m) { m = d; k = i; } } return [k, m]; };
// Km acumulados de cada línea, calculados una sola vez
const acum = new WeakMap(), sumas = l => { let a = acum.get(l); if (!a) { a = [0]; for (let i = 1; i < l.length; i++) a.push(a[i-1] + km2(l[i-1], l[i])); acum.set(l, a); } return a; };
const pedazo = (l, a, b) => a <= b ? l.slice(a, b + 1) : l.slice(b, a + 1).reverse();
// Cruces en barcaza de la Ruta 7: desde y hasta, por coordenada
const CRUCES = [[[-41.6954,-72.6507],[-41.7185,-72.6537]], [[-41.9891,-72.4531],[-42.4685,-72.4313]], [[-42.5497,-72.5405],[-42.5491,-72.5923]], [[-47.9375,-73.3091],[-47.9573,-73.2448]]];
let empalmes = null, lineas = {}, uniones = [], anclas = [], tramos = [], mar = [], listo = false;

function prepararLineas(){
  lineas = {main:RUTA_LINEA}; RAMALES.forEach(r => { lineas[r.id] = r.linea; });
  uniones = [];
  const ids = Object.keys(lineas);
  ids.forEach(x => { if (x === 'main') return; [0, lineas[x].length - 1].forEach(ix => ids.forEach(y => {
    if (x === y) return; const [iy, d] = cercano(lineas[y], lineas[x][ix]);
    if (d >= 3) return;
    // Con el camino real del cruce (data/empalmes.json) se entra por el punto anterior o por el siguiente, el que quede de pasada
    const e = y === 'main' && !ix && empalmes && empalmes[x];
    (e ? [[e.i, e.a], [e.i + 1, e.b]] : [[iy, []]]).forEach(([ib, por]) => uniones.push({a:x, ia:ix, b:y, ib, por:[...por].reverse()}, {a:y, ia:ib, b:x, ib:ix, por})); })); });
  mar = CRUCES.map(c => c.map(p => cercano(RUTA_LINEA, p)[0]));
}
// Camino más corto entre dos puntos de la red (Austral + rutas laterales)
function camino(A, B){
  let mejor = null;
  // Primero se comparan los km; los puntos se juntan al final, solo los del camino ganador
  const ve = (l, i, usadas, pasos, d) => {
    if (mejor && d >= mejor.d) return;
    const S = sumas(lineas[l]);
    if (l === B.l) { const t = d + Math.abs(S[B.i] - S[i]); if (!mejor || t < mejor.d) mejor = {d:t, pasos:pasos.concat([[l, i, B.i, []]])}; }
    if (usadas.length > 3) return;
    uniones.forEach(u => { if (u.a !== l || usadas.includes(u.b)) return;
      ve(u.b, u.ib, usadas.concat(u.b), pasos.concat([[l, i, u.ia, u.por]]), d + Math.abs(S[u.ia] - S[i]) + (u.por.length ? largo([lineas[l][u.ia], ...u.por]) : 0)); });
  };
  ve(A.l, A.i, [A.l], [], 0);
  if (mejor) return {d:mejor.d, pts:mejor.pasos.flatMap(([l, i, k, por]) => pedazo(lineas[l], i, k).concat(por))};
  return {d:km2(A.p, B.p), pts:[A.p, B.p], salto:true};
}
let lugarEn = null;
const esMar = (a, b) => { if (!lugarEn || lugarEn.de !== RUTA_LINEA) { lugarEn = new Map(); RUTA_LINEA.forEach((p, k) => { if (!lugarEn.has(p)) lugarEn.set(p, k); }); lugarEn.de = RUTA_LINEA; } const i = lugarEn.has(a) ? lugarEn.get(a) : -1, j = lugarEn.has(b) ? lugarEn.get(b) : -1; return i >= 0 && j >= 0 && mar.some(([x, y]) => Math.min(i, j) >= x && Math.max(i, j) <= y); };
const memo = new Map();
function hacerTramo(A, B){
  const k = A.n + '|' + A.l + '>' + B.n + '|' + B.l; if (memo.has(k)) return memo.get(k);
  const c = camino(A, B), pts = c.pts.length > 1 ? c.pts : [A.p, B.p], ac = [0], agua = [false];
  for (let i = 1; i < pts.length; i++) { ac.push(ac[i-1] + km2(pts[i-1], pts[i])); agua.push(esMar(pts[i-1], pts[i])); }
  // Km de la tabla cuando los hay: el trazado incluye el mar de las barcazas y ellos no
  const D = A.l === 'main' && B.l === 'main' ? Math.abs(A.km - B.km) : A.l === B.l ? Math.abs(A.km - B.km) : A.l === 'main' && A.n === B.base ? B.km : ac[ac.length-1] * 1.08;
  const t = {pts, ac, agua, L:ac[ac.length-1] || 1e-6, D}; memo.set(k, t); return t;
}
// Curvas finas (data/ruta-fina.json, scripts/ruta-fina.mjs): solo para dibujar y mover; las cuentas siguen con la línea simple.
// El km de cada punto nuevo se reparte dentro de su trozo, así el avance calza igual con la hoja.
let fina = null, pidio = false; const entre = new Map();
function traerFina(){
  if (pidio) return; pidio = true;
  fetch('data/ruta-fina.json').then(r => r.ok ? r.json() : Promise.reject()).then(F => {
    const poner = () => { if (!lineas.main) return setTimeout(poner, 300);
      Object.entries(lineas).forEach(([id, l]) => { const s = F[id]; if (!s || s.length !== l.length - 1) return; const toda = [l[0]];
        s.forEach((d, i) => { let y = Math.round(l[i][0] * 1e5), x = Math.round(l[i][1] * 1e5); const q = []; for (let k = 0; k < d.length; k += 2) q.push([(y += d[k]) / 1e5, (x += d[k + 1]) / 1e5]);
          if (q.length) { if (!entre.has(l[i])) entre.set(l[i], new Map()); entre.get(l[i]).set(l[i + 1], q); if (!entre.has(l[i + 1])) entre.set(l[i + 1], new Map()); entre.get(l[i + 1]).set(l[i], [...q].reverse()); }
          toda.push(...q, l[i + 1]); });
        (trazos[id] || []).forEach(x => x && x.setLatLngs(toda)); });
      fina = true; hecho = -1; pedir(); };
    poner(); }).catch(() => { pidio = false; });
}
fetch('data/empalmes.json').then(r => r.ok ? r.json() : Promise.reject()).then(E => { empalmes = E; if (lineas.main) { prepararLineas(); memo.clear(); rehacer(); pedir(); } }).catch(() => {});
function trazo(t){
  if (!fina) return t; if (t.fino) return t.fino;
  const pts = [t.pts[0]], ac = [0], agua = [false];
  for (let i = 1; i < t.pts.length; i++) { const a = t.pts[i-1], b = t.pts[i], q = [...((entre.get(a) && entre.get(a).get(b)) || []), b]; let s = 0, u = a; const w = q.map(p => { s += km2(u, p); u = p; return s; });
    q.forEach((p, k) => { pts.push(p); ac.push(t.ac[i-1] + (t.ac[i] - t.ac[i-1]) * (s ? w[k] / s : 1)); agua.push(t.agua[i]); }); }
  return t.fino = {pts, ac, agua, L:t.L, D:t.D};
}
function buscarAnclas(){
  const base = lista.getBoundingClientRect().top + scrollY, out = [];
  document.querySelectorAll('#listaHoja .casilla, #listaHoja .r-pueblo[data-pueblo], #listaHoja .d-para').forEach(el => {
    if (!el.offsetParent || !el.getClientRects().length || el.closest('.d-no') || el.classList.contains('d-mas-alla')) return;
    const d = el.closest('details:not([open])'); if (d && el.closest('details')) return;
    const caja = el.closest('[data-ramal]'), tope = el.classList.contains('d-para') && ![...el.parentElement.children].slice(0, [...el.parentElement.children].indexOf(el)).some(x => x.classList.contains('d-para')) ? el.closest('.casilla') : el, y = tope.getBoundingClientRect().top + scrollY;
    if (el.classList.contains('casilla') && !el.classList.contains('parada')) {
      const p = PUEBLOS.find(x => x.n === el.dataset.pueblo); if (!p) return;
      const i = cercano(RUTA_LINEA, [p.lat, p.lng])[0]; out.push({n:p.n, km:p.km, l:'main', i, p:RUTA_LINEA[i], y, carga:carga(p), el});
    } else if (!el.classList.contains('casilla') && caja) {
      const r = RAMALES.find(x => x.id === caja.dataset.ramal), p = r && r.pueblos.find(x => x.n === el.dataset.pueblo); if (!p || p.lat == null) return;
      // Con todo el detalle a la vista, no se vuelve a un pueblo que ya tiene su lugar en otra casilla (Puerto Aysén, en la de Los Torreones)
      if (el.classList.contains('r-pueblo') && caja.classList.contains('parada') && !/^Paso /.test(p.n) && !el.classList.contains('d-vuelta') && ![...caja.querySelectorAll('.d-para')].some(x => x.dataset.pueblo === p.n)) return;
      const [i, d] = cercano(r.linea, [p.lat, p.lng]); if (d > 8) return;
      out.push({n:p.n, km:p.km, l:r.id, base:r.desde, i, p:r.linea[i], y, carga:carga(p), el});
    }
  });
  // Donde el camino se divide el vehículo se detiene en el cruce real mientras se elige (y: llega, y2: parte)
  const cr = document.querySelector('#listaHoja .d-bifur'), ra = RAMALES.find(r => r.id === 'aysen'), rb = RAMALES.find(r => r.id === 'aysen240');
  if (cr && ra && rb && cr.getClientRects().length) {
    const P = n => PUEBLOS.find(p => p.n === n), M = P('Villa Mañihuales'), C = P('Coyhaique'), baja = planViaje().sentido === 1;
    const k = p => cercano(RUTA_LINEA, p)[0], im = k([M.lat, M.lng]), ic = k([C.lat, C.lng]), i = k((baja ? ra : rb).linea[0]), q = cr.getBoundingClientRect();
    const km = Math.round(M.km + (C.km - M.km) * largo(pedazo(RUTA_LINEA, im, i)) / largo(pedazo(RUTA_LINEA, im, ic)));
    const a = {n:t('Cruce a Puerto Aysén'), km, l:'main', i, p:RUTA_LINEA[i], y:q.top + scrollY + 30, y2:q.top + scrollY + 90, carga:false, el:cr, cruce:true}, j = out.findIndex(x => x.y > a.y);
    out.splice(j < 0 ? out.length : j, 0, a);
  }
  // Al título de un desvío se llega con el vehículo ya en el pueblo, también con todo el detalle abierto
  const casDe = a => a.el.closest('.casilla');
  out.forEach((a, i) => { const c = casDe(a); if (c && c.classList.contains('parada') && (!i || casDe(out[i-1]) !== c)) a.y = c.getBoundingClientRect().top + scrollY; });
  // fin: dónde termina lo que se lee de cada pueblo. El vehículo no parte antes (Fer, 1-1-2027: salía de Palena con sus restaurantes todavía en pantalla)
  const hay = new Map([...lista.querySelectorAll('.rv-camino')].map(x => [x.dataset.k, x]));
  out.forEach((a, i) => { const b = out[i+1]; if (!b) return; if (a.y2) { a.fin = a.y2; return; }
    const c = casDe(a), prev = c === casDe(b) ? (hay.get(a.n + '>' + b.n) || b.el).previousElementSibling : c;
    a.fin = Math.min(b.y, Math.max(a.y, (prev || a.el).getBoundingClientRect().bottom + scrollY)); });
  return out;
}
/* Camino entre dos pueblos: si en la página quedan muy juntos, el vehículo cruzaba 150 km de un salto.
   Se agrega un trecho de camino con los km que faltan y los pueblos por donde se pasa, para que avance parejo. */
// Altura de la pantalla donde va el vehículo en la hoja: la misma para la línea, los km y el mapa
window.lineaLectura = () => mapaAlLado() ? innerHeight * .5 : (cont.getBoundingClientRect().bottom + innerHeight) / 2;
const TRECHO = D => Math.max(200, Math.min(640, D * 6));
const LUGARES = () => [...PUEBLOS.map(p => ({n:p.n, p:[p.lat, p.lng], carga:carga(p)})), ...RAMALES.flatMap(r => r.pueblos.filter(p => p.lat != null && !/^Paso /.test(p.n)).map(p => ({n:p.n, p:[p.lat, p.lng], carga:carga(p)})))];
// Fotos de lo que se ve en ese camino, a la altura donde se pasa. Una foto no se repite en otro trecho
const enCamino = new Map();
function fotosCamino(k, tr, h, pos, fuera, fr){
  const otras = new Set([...enCamino].filter(([x]) => x !== k).flatMap(([, u]) => u)), c = [], ya = new Set(), alto = Math.min(176, h - 122), puestas = [];
  if (alto < 100) return puestas;
  TODOS.forEach(s => { if (!s.foto || !s.foto.url || s.prem || s.lat == null || otras.has(s.foto.url)) return;
    const [j, d] = cercano(tr.pts, [s.lat, s.lng]); if (d < 40) c.push({s, lejos:d, d:d + (fuera.has(s.n) ? 9 : 0), y:pos(tr.ac[j] / tr.L) - alto / 2}); });
  const libre = y => y >= 108 && y <= h - alto - 14 && !fr.some(z => z > y - (ES_PC() ? 24 : 50) && z < y + alto + 24) && !puestas.some(p => Math.abs(p.y - y) < alto + 34);
  c.sort((a, b) => a.d - b.d).forEach(x => { if (puestas.length > 3 || ya.has(x.s.foto.url) || (x.lejos > 14 && puestas.length)) return;   // lo lejano, solo si no hay nada en el camino mismo
    // El hueco libre más cercano a donde se pasa por ahí
    for (let o = 0; o < h; o += 8) for (const y of [x.y - o, x.y + o]) if (libre(y)) { ya.add(x.s.foto.url); puestas.push({y, alto, s:x.s, lejos:x.lejos}); return; } });
  enCamino.set(k, puestas.map(p => p.s.foto.url));
  return puestas;
}
function caminos(n){
  const hay = new Map([...lista.querySelectorAll('.rv-camino')].map(x => [x.dataset.k, x])); let cambio = false;
  const faltan = n.slice(1).map((B, i) => {
    const A = n[i], tr = hacerTramo(A, B), k = A.n + '>' + B.n, ya = hay.get(k), T = TRECHO(tr.D), libre = Math.max(0, B.y - A.fin - (ya ? ya.offsetHeight : 0));
    return {A, B, tr, k, ya, h:libre >= T * .8 ? 0 : Math.max(60, Math.round((T - libre) / 10) * 10)};
  });
  const quedan = new Set();
  // La próxima carga desde cada trecho, para que un camino sin fotos ni pueblos igual diga algo útil
  // Cuenta también los pueblos con bencina por donde se pasa de vuelta (Guadal, volviendo de Chile Chico)
  const conCarga = LUGARES().filter(l => l.carga);
  const bencina = i => { let d = 0; const di = (l, km) => tv('Siguiente bencina en la ruta: {0}, a {1} km.', esc(l), Math.round(km));
    for (let j = i; j < faltan.length; j++) { const {A, B, tr} = faltan[j];
      const paso = conCarga.filter(l => l.n !== A.n && l.n !== B.n).map(l => { const [q, lejos] = cercano(tr.pts, l.p); return {n:l.n, f:tr.ac[q] / tr.L, lejos}; }).filter(x => x.lejos <= 2.5 && x.f > .04 && x.f < .95).sort((x, y) => x.f - y.f)[0];
      if (paso) return di(paso.n, d + tr.D * paso.f);
      d += tr.D; if (B.carga) return di(B.n, d); }
    return ''; };
  faltan.forEach(({A, B, tr, k, ya, h}, i) => {
    if (h < 60) return; quedan.add(k);
    const carga = bencina(i), sello = TODOS.length + '|' + carga, igual = ya && Math.abs(ya.dataset.h - h) < 30; if (igual && ya.dataset.f === sello) return;
    if (igual) h = +ya.dataset.h; else cambio = true; const li = ya || document.createElement('li'), D = Math.round(tr.D), marcas = [], fr = [];
    li.className = 'rv-camino'; li.dataset.k = k; li.dataset.f = sello; li.dataset.h = h;
    const cas = B.el.closest('.casilla'), c = cas && cas.style.getPropertyValue('--c'); if (c) li.style.setProperty('--c', c);
    // Dónde va cada marca: la misma cuenta que usa el avance, para que el vehículo pase por el nombre cuando pasa por el pueblo
    const T = TRECHO(tr.D), pos = f => h - T * (1 - f), vistos = new Set([A.n, B.n]);
    LUGARES().forEach(l => { if (vistos.has(l.n)) return; const [j, d] = cercano(tr.pts, l.p); if (d > 2.5) return; const f = tr.ac[j] / tr.L, y = pos(f); if (f < .04 || f > .95 || y < 118 || y > h - 24) return; vistos.add(l.n);
      fr.push(y); marcas.push('<p style="top:' + y.toFixed(0) + 'px"><b>' + t(n.slice(0, i).some(a => a.n === l.n) ? 'Vuelves por {0}' : 'Pasas por {0}', esc(l.n)) + '</b> ' + t('quedan {0} km', Math.round(D * (1 - f))) + '</p>'); });
    const fotos = fotosCamino(k, tr, h, pos, new Set([A.n, B.n]), fr), tapa = y => fotos.some(p => y > p.y - 16 && y < p.y + p.alto + 12);
    // Sin nada que mostrar, el camino se acorta en vez de dejar la pantalla vacía
    const vacio = !fotos.length && !marcas.length, alto = vacio ? Math.min(h, Math.round(110 + D * .4)) : h;
    if (!vacio) for (let q = 20; q < D; q += 20) { const y = pos(1 - q / D); if (y < 118 || y > h - 24 || fr.some(z => Math.abs(z - y) < 34) || tapa(y)) continue; marcas.push('<p class="q" style="top:' + y.toFixed(0) + 'px">' + q + ' km</p>'); }
    li.innerHTML = '<i></i><h4>' + t('Camino a {0}', esc(B.n)) + ' <span>' + D + ' km</span>' + (carga ? '<small class="rv-carga">' + carga + '</small>' : '') + '</h4>' + marcas.join('') + fotos.map(p => '<button type="button" data-visor="' + p.s.id + '" style="top:' + p.y.toFixed(0) + 'px;height:' + p.alto + 'px" aria-label="' + esc(t('Ver foto de {0}', p.s.n)) + '"><img src="' + esc(chica(p.s.foto.url)) + '" alt="" loading="lazy"><span>' + esc(p.s.n) + (p.lejos > 6 ? '<small>' + t('a {0} km del camino', Math.round(p.lejos)) + '</small>' : '') + '</span></button>').join('');
    const antesH = ya ? ya.offsetHeight : 0;
    if (!ya) { const antes = B.el !== cas && A.el.closest('.casilla') === cas ? B.el : cas || B.el; antes.before(li); }
    const tit = li.querySelector('h4'); li.style.height = (vacio ? Math.max(alto, tit.offsetTop + tit.offsetHeight + 26) : alto) + 'px'; if (li.offsetHeight !== antesH) cambio = true;
  });
  hay.forEach((x, k) => { if (!quedan.has(k)) { x.remove(); cambio = true; } });
  return cambio;
}
function rehacer(){
  if (!RUTA_LINEA || !RAMALES.length) return;
  if (!lineas.main) prepararLineas();
  // El nombre primero y la foto debajo: se llega leyendo el letrero del pueblo
  lista.querySelectorAll('.casilla > .foto-p').forEach(f => { const e = f.parentElement.querySelector('.cuerpo > .enc'); if (e) e.after(f); });
  let n = buscarAnclas(); if (n.length < 2) return;
  const eje = [...lista.querySelectorAll('.casilla .eje')].find(x => x.offsetWidth), ex = eje && eje.offsetLeft + eje.offsetWidth / 2; if (eje) lista.style.setProperty('--ex', ex + 'px');
  if (caminos(n)) n = buscarAnclas();
  // El camino que va dentro de una parada (a Chile Chico) parte más a la derecha: se le descuenta para que siga la misma línea
  if (eje) lista.querySelectorAll('.d-paradas .rv-camino').forEach(x => x.style.setProperty('--ex', Math.round(ex - (x.getBoundingClientRect().left - lista.getBoundingClientRect().left)) + 'px'));
  lista.querySelectorAll('.rv-camino').forEach(x => { const b = n.find((a, i) => i && n[i-1].n + '>' + a.n === x.dataset.k); if (b) x.style.setProperty('--o', Math.round(b.y - x.getBoundingClientRect().bottom - scrollY) + 'px'); });
  const actual = listo && anclas[Math.floor(u)], frac = u % 1;
  anclas = n; tramos = n.slice(1).map((B, i) => hacerTramo(n[i], B));
  // Estanque: sale lleno y se vuelve a llenar en cada pueblo con carga; los desvíos también gastan
  let gasto = 0; n.forEach((a, i) => { if (i) gasto += tramos[i-1].D; if (a.carga || !i) gasto = 0; a.gasto = gasto; });
  if (actual) { const i = n.findIndex(a => a.n === actual.n && a.l === actual.l); if (i >= 0) u = i + frac; }
  [borde, bordeT, andado, andadoT].forEach(l => l.bringToFront());   // las rutas laterales se dibujan después y los tapaban
  hecho = -1; listo = true; if (rutaViva.alRehacer) rutaViva.alRehacer(anclas, tramos);
}
// Dónde va la lectura: el vehículo se queda en el pueblo mientras se lee y maneja en el último trecho antes del siguiente
function meta(){
  const mitad = lineaLectura();
  const y = scrollY + mitad;
  if (y < anclas[0].y - 40) return -1;
  for (let i = 0; i < anclas.length - 1; i++) {
    const a = anclas[i], b = anclas[i+1]; if (y >= b.y) continue;
    const T = Math.max(1, a.cruce ? (b.y - a.y2) * .97 : Math.min(b.y - a.fin, TRECHO(tramos[i].D)));   // saliendo del cruce parte al tiro: esperar ahí se sentía pegado
    return i + Math.max(0, (y - (b.y - T)) / T);
  }
  return lista.getBoundingClientRect().bottom < innerHeight * .25 ? anclas.length : anclas.length - 1;
}
/* ---------- dibujo ---------- */
const BARCAZA = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h26l-4 7H8z"/><path d="M8 18v-6h9v6M12 12V7"/><path d="M3 29c2 0 2-1.500 4.500-1.500S10 29 12.500 29s2-1.500 4.500-1.500S19.500 29 22 29s2-1.500 4.500-1.500S28 29 29 29"/></svg>';
// Capa propia: sobre los pines y nombres de los Destacados, bajo las fichas
mapa.createPane('rv').style.zIndex = 680; mapa.getPane('rv').style.pointerEvents = 'none';
const vivo = L.marker([PUEBLOS[0].lat, PUEBLOS[0].lng], {icon:L.divIcon({className:'rv-icono', iconSize:[46,46], html:'<div class="rv-sombra"></div><div class="rv-auto"></div>'}), pane:'rv', interactive:false, keyboard:false}).addTo(mapa);
// Luz del foco: va bajo los pines y apunta hacia donde sigue el camino. La prende ruta-d.js con rutaViva.noche(0 a 1)
mapa.createPane('haz').style.zIndex = 450; mapa.getPane('haz').style.pointerEvents = 'none';
const foco = L.marker([PUEBLOS[0].lat, PUEBLOS[0].lng], {icon:L.divIcon({className:'rv-foco', iconSize:[0,0], html:'<div class="rv-haz"></div>'}), pane:'haz', interactive:false, keyboard:false}).addTo(mapa);
let rumbo = 90;
function apuntar(p, q, min = .003){
  const x = (q[1] - p[1]) * Math.cos(p[0] * Math.PI / 180), y = q[0] - p[0]; if (Math.hypot(x, y) < min) return;
  const g = Math.atan2(x, y) * 180 / Math.PI; rumbo += ((g - rumbo) % 360 + 540) % 360 - 180;   // siempre por el giro más corto
  foco.getElement().firstChild.style.setProperty('--g', rumbo.toFixed(1) + 'deg');
}
const noche = n => { cont.style.setProperty('--noche', n.toFixed(2)); mapa.getPane('haz').style.display = n ? '' : 'none'; };
noche(0);
// Sombra del vehículo: su misma silueta, con las ruedas quietas y el alto tendido hacia el lado contrario del sol.
// az: dónde está el sol, en grados desde el norte; s: de 0 a 1, mientras más bajo el sol más larga
let solAz = 0, solS = 0, sombraFue = '';
function tender(b){
  const so = b.previousElementSibling, inc = parseFloat(b.style.getPropertyValue('--inc')) || 0, a = (solAz - inc) * Math.PI / 180, k = .9 + solS * 1;
  // Con el sol justo de costado la silueta quedaría hecha una raya: se acuesta menos de lo real para que se reconozca
  const c = Math.cos(a), y = (c < 0 ? -1 : 1) * Math.max(.62, Math.abs(c)), m = 'matrix(1,0,' + (k * .6 * Math.sin(a)).toFixed(2) + ',' + (-k * y).toFixed(2) + ',0,0)' + (b.classList.contains('izq') ? ' scaleX(-1)' : '');
  if (m + inc !== sombraFue) { sombraFue = m + inc; so.style.setProperty('--tiende', m); so.style.setProperty('--inc', inc + 'deg'); }
}
const sombra = (s, az) => { solS = s; solAz = az; cont.style.setProperty('--sombra', s.toFixed(2)); const b = bola(); if (b) tender(b); };
const bola = () => vivo.getElement() && vivo.getElement().lastChild;
const est = {weight:7, smoothFactor:.5, lineCap:'round', lineJoin:'round', interactive:false};
const [borde, bordeT, andado, andadoT] = [['#141D18', 11], ['#141D18', 11], ['#2FD3C3', 7], ['#2FD3C3', 7]].map(([color, weight]) => L.polyline([], {...est, color, weight}).addTo(mapa));
const letrero = document.createElement('div'); letrero.className = 'rv-letrero'; letrero.setAttribute('aria-hidden', 'true');
letrero.innerHTML = '<div class="rv-cara"><b></b><span></span><small></small></div><div class="rv-estanque"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"><path d="M4 21V4h9v17M3 21h11M4 11h9M13 8h3l3 3v7a1.500 1.500 0 0 1-3 0v-4h-3"/></svg><div class="rv-barra"><i></i></div><small></small></div>';
cont.appendChild(letrero);
// Con una ficha abierta, el letrero y los botones se quitan: tapaban los números de emergencia
mapa.on('popupopen', () => cont.classList.add('con-ficha')).on('popupclose', () => cont.classList.remove('con-ficha'));
const cara = letrero.querySelector('.rv-cara'), [cN, cK, cD] = cara.children, tq = letrero.querySelector('.rv-estanque'), tqI = tq.querySelector('i'), tqT = tq.querySelector('small');
let u = 0, hecho = -1, clave = '', icono = '', lejos = null, vuelo = 0, pausa = null, ultFin = 0, anim = 0;
function letra(n, k, d){
  const c = n + '|' + (k.startsWith('km ') ? 1 : 0);
  if (c !== clave) { clave = c; cara.classList.remove('rv-gira'); void cara.offsetWidth; cara.classList.add('rv-gira'); }
  cN.textContent = n; cK.textContent = k; cD.textContent = d;
}
function ver(modo){ if (lejos === modo) return; lejos = modo; cont.classList.toggle('rv-lejos', modo); }
// Hacia qué lado mira el vehículo: uno solo por tramo, según dónde termina, para que no se voltee en cada curva.
// Si el tramo va casi derecho al norte o al sur, conserva el lado del anterior.
function miraIzq(i){
  for (; i >= 0; i--) { const l = tramos[i] && tramos[i].pts; if (!l || l.length < 2) continue; const d = l[l.length - 1][1] - l[0][1]; if (Math.abs(d) > .06) return d < 0; }
  return false;
}
function pintar(v){
  const i = Math.min(Math.floor(v), anclas.length - 1), f = v - i, a = anclas[i], tr = tramos[i] && trazo(tramos[i]), pegada = vista === 'cerca';
  if (hecho !== i && !enZoom) { const l = []; for (let k = 0; k < i; k++) l.push(...trazo(tramos[k]).pts); borde.setLatLngs(l); andado.setLatLngs(l); hecho = i; }
  let p = a.p, agua = false, parte = [];
  if (tr && f > 0) {
    const s = f * tr.L; let k = 1; while (k < tr.ac.length - 1 && tr.ac[k] < s) k++;
    const q0 = tr.pts[k-1], q1 = tr.pts[k], g = (s - tr.ac[k-1]) / ((tr.ac[k] - tr.ac[k-1]) || 1);
    p = [q0[0] + (q1[0] - q0[0]) * g, q0[1] + (q1[1] - q0[1]) * g]; parte = tr.pts.slice(0, k).concat([p]);
    agua = tr.agua[k];
    let j = k; while (j < tr.pts.length - 1 && tr.ac[j] - s < (pegada ? .35 : 8)) j++; if (tr.ac[j] - s > (pegada ? .12 : 1.5)) apuntar(p, tr.pts[j], pegada ? .0006 : .003);   // al llegar, la luz no baila con los últimos metros
  }
  // Mientras el mapa hace zoom, Leaflet estira el dibujo completo: lo que se cambia en ese momento queda con otra escala, lejos del camino.
  // Se guarda y se dibuja apenas termina (al terminar se vuelve a pintar)
  if (enZoom) hecho = -1; else { bordeT.setLatLngs(parte); andadoT.setLatLngs(parte); }
  vivo.setLatLng(p); foco.setLatLng(p);
  const b = bola();
  if (b) { const ic = agua ? 'mar' : VIAJE; if (ic !== icono) { icono = ic; b.innerHTML = agua ? BARCAZA : VIAJE === 'moto' ? MOTO_SVG : AUTO_SVG; b.classList.toggle('mar', agua); const so = b.previousElementSibling; so.innerHTML = b.innerHTML; so.className = 'rv-sombra de-' + ic; foco.getElement().classList.toggle('mar', agua); }
    // De cerca la moto sigue la curva: mira hacia donde va el camino y se inclina con él; de lejos conserva un solo lado por tramo
    if (pegada && !agua) { const g = (rumbo % 360 + 360) % 360, sx = Math.sin(g * Math.PI / 180); if (Math.abs(sx) > .3) ladoIzq = sx < 0; b.classList.toggle('izq', ladoIzq); b.style.setProperty('--inc', Math.max(-32, Math.min(32, g - (ladoIzq ? 270 : g > 270 ? 450 : 90))).toFixed(0) + 'deg'); }
    else { b.style.setProperty('--inc', '0deg'); b.classList.toggle('izq', miraIzq(f > 0 ? i : i - 1)); }
    tender(b); }
  // Letrero
  const sg = anclas[i+1], gasto = f > 0 ? a.gasto + tr.D * f : a.gasto, R = +vAut.value, q = Math.max(0, R - gasto);
  if (f > .02 && f < .985) letra(sg.n, Math.max(1, Math.round(tr.D * (1 - f))) + ' km', agua ? t('Toca la barcaza: ver empresas') : tv(sg.carga ? 'Hay bencina' : 'Sin bencina'));
  else if ((f >= .985 ? sg : a).cruce) letra(t('Elige tu camino'), 'km ' + (f >= .985 ? sg : a).km, t('Pavimento o ripio'));
  else { const w = f >= .985 ? sg : a; letra(w.n, w.l === 'main' ? 'km ' + w.km : w.km + ' km', (w.l === 'main' ? '' : t('Desde {0}', w.base) + '. ') + (w.carga ? t('Aquí llenas el estanque') : tv('Aquí no hay bencina'))); }
  const llega = f >= .985 && sg.carga, r = llega ? 1 : q / R;
  tqI.style.transform = 'scaleX(' + r.toFixed(3) + ')'; tq.classList.toggle('poco', r < .4 && r >= .15); tq.classList.toggle('nada', r < .15);
  tqT.textContent = q <= 0 && !llega ? t('No te alcanza') : t('Te queda para {0} km', Math.round((llega ? R : q) / 10) * 10);
  if (rutaViva.clima) rutaViva.clima(p);
  if (rutaViva.alPintar) rutaViva.alPintar({v, i, f, p, tr, anclas, tramos});
  return p;
}
// El vuelo puede durar más que lo pedido si el equipo va lento: vale hasta que el mapa avisa que terminó (con tope, por si no avisa)
const volando = h => { const t = performance.now(); return t < h || enZoom && t < Math.max(h, zoomDesde) + 1500; };
function camara(p){
  if (volando(vuelo) || pausa != null) return;
  // En el cruce el mapa se abre para mostrar los dos caminos completos; al partir vuelve al vehículo
  const e = rutaViva.encuadre;
  if (e) { if (encuadrado !== e) { encuadrado = e; const o = {paddingTopLeft:[24, ES_PC() ? 30 : 16], paddingBottomRight:[ES_PC() ? 110 : 24, ES_PC() ? 170 : 92]}; vuelo = performance.now() + (quieto ? 60 : 900); quieto ? mapa.fitBounds(e, {...o, animate:false}) : mapa.fitBounds(e, {...o, duration:.8}); } return; }
  if (encuadrado) { encuadrado = null; suZoom = false; vuelo = performance.now() + 120; mapa.setView(p, ZOOM(), {animate:false}); setTimeout(pedir, 160); return; }
  if (mapa.getZoom() < 7 && !suZoom) { volar(p); return; }
  // En celular y en el mapa alto el letrero tapa abajo: el vehículo va un poco sobre el centro
  const o = mapa.latLngToContainerPoint(p).subtract(mapa.getSize().divideBy(2)).add([0, ES_PC() ? 40 : 30]).round();
  if (!o.x && !o.y) return;
  if (Math.abs(o.x) + Math.abs(o.y) > 2500) { mapa.setView(mapa.containerPointToLatLng(mapa.getSize().divideBy(2).add(o)), mapa.getZoom(), {animate:false}); return; }
  mapa._rawPanBy(o); mapa.fire('move'); const t = performance.now(); corrido += Math.hypot(o.x, o.y);
  if (t - ultFin > 450 || (corrido > cont.clientHeight * .6 && t - ultFin > 90)) { ultFin = t; corrido = 0; mapa.fire('moveend'); } else { clearTimeout(camara.t); camara.t = setTimeout(() => mapa.fire('moveend'), 200); }
}
// Si la persona aleja con el botón −, se respeta hasta que elija otra vista
let suZoom = false; cont.addEventListener('click', e => { if (e.target.closest('.leaflet-control-zoom a')) suZoom = true; }, true);
// Al cambiar el tamaño del mapa (pantalla completa, girar el teléfono) en el cruce se vuelven a encuadrar los dos caminos
mapa.on('resize', () => { if (!rutaViva.encuadre) return; encuadrado = null; pedir(); setTimeout(pedir, 1000); });
function volar(p){ suZoom = false; const s = quieto ? 0 : 1.3; vuelo = espere = performance.now() + s * 1000 + 80; quieto ? mapa.setView(p, ZOOM(), {animate:false}) : mapa.flyTo(p, ZOOM(), {duration:s}); setTimeout(pedir, s * 1000 + 120); }
function todo(){ const s = quieto ? 0 : 1.3, b = L.latLngBounds(PUEBLOS.map(p => [p.lat, p.lng])); vuelo = performance.now() + s * 1000 + 80; mapa.flyToBounds(b, {padding:[24, 24], duration:s, animate:!quieto}); }
let enZoom = false, zoomDesde = 0; mapa.on('zoomstart', () => { enZoom = true; zoomDesde = performance.now(); }).on('zoomend', () => { enZoom = false; hecho = -1; if (listo && lejos === false) pintar(u); });
// En un acercamiento largo ese estirón también agranda el grosor: de lejos a Cerca, 64 veces, y la línea tapaba el mapa entero.
// Cada cuarto de nivel se vuelve a dibujar todo a la escala del momento, con el recorrido al día
mapa.on('zoom', () => { const r = andado._renderer; if (!enZoom || !r || Math.abs(mapa.getZoom() - r._zoom) < .25) return;
  r._reset(); if (listo && lejos === false) { enZoom = false; hecho = -1; pintar(u); enZoom = true; } });
// Si alguien arrastra el mapa en pleno acercamiento, Leaflet lo corta sin avisar y todas las líneas quedan corridas: se cierra el zoom a mano
mapa.on('dragend', () => { if (!enZoom) return; const z = Math.round(mapa.getZoom()); mapa.setView(mapa.getCenter(), z, {animate:false}); if (enZoom) mapa.fire('zoomend'); });
let espere = 0;   // hasta cuándo la moto espera a que el mapa llegue a ella: al salir del cruce a Puerto Aysén partía sola y quedaba fuera de la pantalla
let ultMeta = null, ant = 0, encuadrado = null, ladoIzq = false, corrido = 0;
// Lo que falta por andar, en píxeles del mapa: de cerca 60 km son miles, y sin tope la moto pasaría como un borrón
function falta(u, m){
  const a = Math.min(u, m), b = Math.min(Math.max(u, m), tramos.length); let k = 0;
  for (let i = Math.floor(a); i < b; i++) k += tramos[i].L * (Math.min(b, i + 1) - Math.max(a, i));
  return k * 256 * 2 ** mapa.getZoom() / (40075 * Math.cos(vivo.getLatLng().lat * Math.PI / 180));
}
function cuadro(t){
  anim = 0; if (!listo) return;
  // Con el mapa en pantalla completa la hoja se corre por detrás y la moto partía sola: espera donde estaba
  const m = ultMeta != null && document.body.classList.contains('mapa-grande') ? ultMeta : (ultMeta = meta());
  if (m < 0 || m >= anclas.length) { if (lejos !== true) { ver(true); u = m < 0 ? 0 : anclas.length - 1; pintar(u); if (pausa == null) todo(); } ant = 0; return; }
  const entra = lejos !== false; ver(false);
  const dt = Math.min(60, ant ? t - ant : 16); ant = t;
  const d = m - u;
  if (!entra && volando(espere)) { /* quieta */ }
   else if (entra || Math.abs(d) > 3) u = m;   // suave siempre: sin animaciones en el sistema, el mapa saltaba 150 px por giro de rueda
   else if (Math.abs(d) < .0004) u = m; else u += d * (1 - Math.exp(-dt / (quieto || vista !== 'cerca' ? 210 : Math.max(210, Math.min(1300, falta(u, m) / 1.1)))));
  const p = pintar(u); if (entra && pausa == null) volar(p); else camara(p);
  if (u !== m) pedir(); else ant = 0;
}
/* ---------- botones Cerca, Medio, Lejos ---------- */
const vistas = document.createElement('div'); vistas.className = 'rv-vistas'; vistas.setAttribute('role', 'group'); vistas.setAttribute('aria-label', t('Distancia del mapa'));
vistas.innerHTML = [['cerca', 'Cerca'], ['medio', 'Medio'], ['lejos', 'Lejos']].map(([k, n]) => '<button type="button" data-vista="' + k + '">' + t(n) + '</button>').join('');
const marcaVista = () => { cont.classList.toggle('rv-pegada', vista === 'cerca'); vistas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === vista)); if (vista === 'cerca') traerFina(); };
vistas.addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; try { localStorage.setItem('ruta7-vista', vista); } catch {} marcaVista();
  if (typeof contarVisita === 'function') contarVisita('mapa/' + vista, 'Mapa: vista ' + vista);
  mapa.closePopup(); pausa = null; volver = false; if (listo && lejos === false) { encuadrado = null; pintar(u); volar(vivo.getLatLng()); } });
L.DomEvent.disableClickPropagation(vistas); const ponVistas = () => { const pie = document.querySelector('.mapa-col .credito'), en = ES_PC() || document.body.classList.contains('mapa-grande') || !pie ? cont : pie; if (vistas.parentElement !== en) en === cont ? cont.appendChild(vistas) : pie.prepend(vistas); };
ponVistas(); addEventListener('resize', ponVistas); new MutationObserver(ponVistas).observe(document.body, {attributes:true, attributeFilter:['class']});
function pedir(){ if (!anim) anim = requestAnimationFrame(cuadro); }
// Si la persona mueve el mapa o pide ver un lugar, el mapa la espera; vuelve a seguir cuando sigue bajando
const parar = () => { pausa = scrollY; };
mapa.on('dragstart', parar); cont.addEventListener('dblclick', parar);
let volver = false; const verAntes = verEnMapa; verEnMapa = id => { verAntes(id); volver = true; setTimeout(parar, 60); };
mapa.on('popupopen', parar);
// Al retomar, si el vehículo quedó fuera de la vista el mapa va hacia él en vez de aparecer de golpe
const retomar = () => { pausa = null; if (!listo || lejos !== false) return; const q = mapa.latLngToContainerPoint(vivo.getLatLng()), s = mapa.getSize(); if (volver || q.x < 0 || q.y < 0 || q.x > s.x || q.y > s.y) { volver = false; volar(vivo.getLatLng()); } };
mapa.on('popupclose', e => { if ((e.popup._source === vivo || /pop-barcaza/.test(e.popup.options.className)) && pausa != null) setTimeout(() => { if (pausa != null) { retomar(); pedir(); } }, 0); });
addEventListener('scroll', () => { if (pausa != null && Math.abs(scrollY - pausa) > 140 && !document.body.classList.contains('mapa-grande')) { pausa = null; mapa.closePopup(); retomar(); } pedir(); }, {passive:true});
addEventListener('resize', () => { rehacer(); pedir(); });
vAut.addEventListener('input', pedir);
seguirLectura = () => {};          // el salto de pueblo en pueblo lo reemplaza el avance continuo
let pend = 0; const pronto = () => { clearTimeout(pend); pend = setTimeout(() => { rehacer(); pedir(); }, 60); };
new ResizeObserver(pronto).observe(document.body);
new MutationObserver(() => { icono = ''; memo.clear(); pronto(); }).observe(lista, {childList:true});
const espera = setInterval(() => { rehacer(); if (listo) { clearInterval(espera); mapa.invalidateSize(); pedir(); } }, 200);
marcaVista();
window.rutaViva = {pedir, pronto, sigue:() => listo && lejos === false && pausa == null && !rutaViva.encuadre, noche, sombra, parar, estado:() => ({u, meta:listo && meta(), n:anclas.length, anclas:anclas.map(a => [a.n, a.l, a.km, Math.round(a.gasto)]), saltos:tramos.map((t, i) => [anclas[i].n, anclas[i+1].n, Math.round(t.L), Math.round(t.D)])})};

/* ---------- ventanas: la foto tocada crece hasta ser la ventana ---------- */
if (document.startViewTransition) {
  let origen = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-visor],[data-ficha],[data-ficha-fila]'); if (!b) return;
    origen = b.querySelector('img') || (b.closest('article,li,figure') || b).querySelector('img');
  }, true);
  const NOMBRE_VT = 'rv-foto', raiz = document.documentElement; raiz.classList.add('con-vt');
  const enVentana = d => d.id === 'visor' ? document.getElementById('vFoto') : d.querySelector('.g1 img') || d;
  const visible = im => { if (!im || !im.isConnected) return false; const r = im.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
  const cargada = im => !im || im.tagName !== 'IMG' || im.complete ? null : Promise.race([new Promise(r => im.addEventListener('load', r, {once:true})), new Promise(r => setTimeout(r, 260))]);
  const pasar = (de, a, cambio) => {
    raiz.classList.add('rv-vt'); if (de) de.style.viewTransitionName = NOMBRE_VT;
    const vt = document.startViewTransition(async () => { if (de) de.style.viewTransitionName = ''; cambio(); const x = a(); await cargada(x); if (x) x.style.viewTransitionName = NOMBRE_VT; });
    vt.ready.catch(() => {}); vt.updateCallbackDone.catch(() => {});
    vt.finished.catch(() => {}).then(() => { raiz.classList.remove('rv-vt'); [de, a()].forEach(x => { if (x) x.style.viewTransitionName = ''; }); });
  };
  [visor, ficha].forEach(d => {
    const abre = d.showModal.bind(d), cierra = d.close.bind(d); let de = null, yendo = false;
    d.showModal = () => { if (d.open || yendo) return; de = origen; origen = null; yendo = true; pasar(!quieto && visible(de) ? de : null, () => quieto ? null : enVentana(d), () => { yendo = false; if (!d.open) abre(); d.tabIndex = -1; d.focus({preventScroll:true}); }); };
    d.close = () => { if (!d.open || yendo) return; yendo = true; pasar(quieto ? null : enVentana(d), () => !quieto && visible(de) ? de : null, () => { yendo = false; if (d.open) cierra(); }); };
  });
}
})();
/* ---------- Fotos: aparecen suaves y se cambian por la versión nítida si la pantalla la aprovecha ---------- */
(() => {
  document.documentElement.classList.add('fx');
  const ok = e => { if (e.target.tagName === 'IMG') e.target.classList.add('ok'); };
  document.addEventListener('load', ok, true); document.addEventListener('error', ok, true);
  const red = navigator.connection || {}, visto = new WeakSet();
  const nitida = im => {
    const u = im.dataset.alt || '';
    if (visto.has(im) || !im.naturalWidth || !/\/500px-/.test(u) || im.clientWidth * (devicePixelRatio || 1) < im.naturalWidth * 1.2) return;
    if (red.saveData || (red.effectiveType && red.effectiveType !== '4g') || !navigator.onLine) return;
    visto.add(im);
    const g = new Image(); g.onload = () => { if (im.isConnected) im.src = g.src; }; g.src = u.replace('/500px-', '/960px-');
  };
  const ojo = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const im = e.target; if (im.complete) nitida(im); else im.addEventListener('load', () => nitida(im), {once:true}); }), {rootMargin:'200px'});
  const mirar = n => { if (n.nodeType !== 1) return; (n.tagName === 'IMG' ? [n] : n.querySelectorAll('img')).forEach(im => { if (im.complete) im.classList.add('ok'); if (im.dataset.alt) ojo.observe(im); }); };
  mirar(document.body);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(mirar))).observe(document.body, {childList:true, subtree:true});
})();
