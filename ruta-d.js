/* Propuesta D: la página es el viaje. Suma decisiones, días y llegada sobre ruta-viva.js */
(() => {
if (!window.rutaViva || !mapa) return;
const $ = s => document.querySelector(s), lista = $('#listaHoja'), cont = $('#mapa'), letrero = $('.rv-letrero');
// El orden (portada, aliados, viaje y después lo demás) ya viene en index.html: moverlo desde aquí hacía saltar la página al cargar (Fer, 24-12-2026)
const partir = document.createElement('button'); partir.type = 'button'; partir.className = 'd-partir';
$('#vehiculo').after(partir);
const rotular = () => { partir.innerHTML = t('Partir') + (VIAJE === 'moto' ? MOTO_SVG : AUTO_SVG); };
rotular(); $('#vehiculo').addEventListener('click', () => setTimeout(rotular)); vViaje.addEventListener('change', () => setTimeout(rotular));
partir.addEventListener('click', () => $('#viaje').scrollIntoView({behavior:quieto ? 'auto' : 'smooth'}));
/* ---------- caminos laterales: se recorren todos, salvo los que la persona quite ----------
   Cada desvío tiene tres estados: corto (por defecto: el vehículo entra y se ven sus pueblos y Destacados), abierto (todo el detalle) y quitado. */
const quitados = new Set(), abiertos = new Set();
let via = 'aysen', gusto = 'aysen', elegido = false;                    // Mañihuales a Coyhaique: 'aysen' (pavimento, Los Torreones) u 'ortega' (Ruta 7 original)
const VIA = {aysen:['Puerto Aysén', 'Los Torreones'], ortega:['Villa Ortega']};
const cas = n => lista.querySelector('.casilla[data-pueblo="' + CSS.escape(n) + '"]');
// Puerto Guadal y Puerto Ramírez no tienen casilla propia: van dentro de la de Chile Chico y la de Futaleufú. Aquí, cuál de ellos es la salida o la llegada
const soloDe = li => { const x = EXTRA.find(x => x.soloViaje && x.r.id === li.dataset.ramal && [vDesde.value, vHasta.value].includes(x.n)); return x && x.n; };
const premDe = n => TODOS.filter(s => s.prem && s.loc === n);
const fotoPrem = s => '<button type="button" class="d-prem' + (s.prem.foto ? '' : ' sin-foto') + '" data-ficha="' + esc(s.id) + '">' + (s.prem.foto ? '<img src="' + esc(s.prem.foto) + '" alt="" loading="lazy"' + focoPrem(s) + '>' : '') + (s.prem.oferta ? '<b class="tag-oferta">' + t('Oferta') + '</b>' : '') + '<span>' + esc(s.n) + '</span></button>';
// Un camino secundario para elegir
function caminoHtml({r, km}){
  const P = r.pueblos.map(p => POR_PUEBLO[p.n]).map(P => P && (P.foto || P.cerca[0])).find(Boolean), mini = r.fotos ? r.fotos[0].url : P && P.foto.url, va = TOMADOS.has(r.id);
  return '<button type="button" class="d-camino" data-camino="' + r.id + '" aria-pressed="' + va + '">' + (mini ? '<img src="' + esc(chica(mini)) + '" alt="" loading="lazy">' : '') + '<span><b>' + nombreCamino(r) + '</b>' + ramalPartes(r).datos.replace(/^.*?<\/b>[^·]*· /, '<b>' + km + ' km</b> · ') + '<em>' + (va ? t('Vas por aquí') : t('Ir por aquí')) + '</em></span></button>';
}
// Tomar un camino: pasa a ser lo que sigue en la hoja, con todo su detalle, y al bajar el vehículo se va por ahí
window.tomarCamino = id => {
  const r = RAMALES.find(x => x.id === id); if (!r) return;
  const e = EXTRA.find(x => x.r === r && !x.soloViaje), n = e ? e.n : r.pueblos[r.pueblos.length-1].n;
  const k = id === 'nirehuao' ? 'ortega' : /^aysen/.test(id) ? 'aysen' : ''; if (k) { elegido = true; gusto = k; }
  TOMADOS.add(id); quitados.delete(n); abiertos.add(n); mapa.closePopup(); repintar();
  // La hoja se vuelve a armar y ruta-viva.js le pone el trecho de camino: se parte desde ahí
  const inicio = () => { const li = cas(n), a = li && li.previousElementSibling; return a && a.classList.contains('rv-camino') ? a : li; };
  setTimeout(() => { const li = cas(n); if (!li || !li.offsetParent) return verEnMapa('r-' + id); li.classList.remove('oculta'); llevarA(inicio); }, 250);
};
document.addEventListener('click', e => { const b = e.target.closest('[data-camino]'); if (b) tomarCamino(b.dataset.camino); });
function desvios(){
  const ya = new Set();
  lista.querySelectorAll('.casilla.parada').forEach(li => {
    const n = li.dataset.pueblo, r = RAMALES.find(x => x.id === li.dataset.ramal), cuerpo = li.querySelector('.r-cuerpo'); if (!r || !cuerpo) return;
    const solo = soloDe(li);
    // Un pueblo con casilla propia no se repite en la de otro (Puerto Aysén, en la de Los Torreones)
    const propio = p => p.n !== n && p.n !== solo && EXTRA.some(x => !x.soloViaje && x.n === p.n) && cas(p.n);
    const rp = [...li.querySelectorAll('.r-pueblo[data-pueblo]')]; rp.forEach(x => { if (propio({n:x.dataset.pueblo})) x.remove(); });
    // Puerto Ramírez queda en el camino: se muestra de vuelta, cuando se pasa por ahí, y el título de la casilla es el pueblo donde está el vehículo
    const pr = rp.find(x => x.dataset.pueblo === 'Puerto Ramírez'); if (pr && !solo && vHasta.value !== n) { pr.classList.add('d-vuelta'); pr.parentElement.append(pr); } else if (pr && !solo && [...lista.querySelectorAll('.parada:not(.fuera) .r-pueblo.d-vuelta')].some(x => x !== pr && x.dataset.pueblo === 'Puerto Ramírez')) pr.remove(); else if (pr && !solo) pr.classList.add('d-vuelta');   // si el viaje termina aquí: ya se vio en la casilla anterior, o se pasa de ida
    const ps = r.pueblos.filter(p => p.n === n || p.n === solo || (!propio(p) && !/^Paso |^Puerto Ramírez$/.test(p.n) && !ya.has(p.n))); ps.forEach(p => ya.add(p.n));
    // Si el viaje parte al fondo del desvío (Chile Chico), sus pueblos se recorren de vuelta
    if (vDesde.value === n && ps[0].n !== n) { ps.reverse(); const ol = li.querySelector('.r-pueblo') && li.querySelector('.r-pueblo').parentElement; if (ol) ol.append(...[...ol.querySelectorAll(':scope > .r-pueblo')].reverse()); }
    if (li.querySelector('.d-desvio')) return;
    // Si el viaje parte aquí, lo que queda más adentro del ramal se muestra pero no se recorre (desde Guadal no se va a Chile Chico y se vuelve)
    const sale = ps.find(p => p.n === vDesde.value), llega = ps.find(p => p.n === vHasta.value), masAlla = p => sale && p.km > Math.max(sale.km, llega ? llega.km : 0);
    const d = document.createElement('div'); d.className = 'd-desvio';
    d.innerHTML = '<ol class="d-paradas">' + ps.map(p => { const P = POR_PUEBLO[p.n], f = P && P.foto, pr = premDe(p.n);
      return '<li class="d-para' + (pr.length ? ' con-prem' : '') + (masAlla(p) ? ' d-mas-alla' : '') + '" data-pueblo="' + esc(p.n) + '"><div class="d-cab">' + (f ? '<button type="button" class="d-foto" data-visor="' + f.id + '" data-grupo="' + esc(p.n) + '" aria-label="' + esc(t('Ver foto de {0}', p.n)) + '"><img src="' + esc(chica(f.foto.url)) + '" alt="" loading="lazy"></button>' : '')
        + '<p>' + (ps.length === 1 ? '' : '<b>' + esc(p.n) + '</b>') + t('A {0} km de {1}', p.km, esc(r.desde)) + '. ' + tv(carga(p) ? 'Hay bencina' : 'Sin bencina') + '</p></div>' + preciosHtml(p) + barcazaHtml(p.n) + vaciadoHtml(p.n) + (pr.length ? '<h4 class="lp-t lp-oro">' + t('Destacados en {0}', esc(t(p.n))) + '</h4><div class="d-fotos">' + pr.map(fotoPrem).join('') + '</div>' : '') + '</li>'; }).join('') + '</ol>'
      + '<div class="d-acc"><button type="button" class="d-ver"></button><button type="button" class="d-quitar"></button></div>';
    cuerpo.before(d); marcar(li);
    d.querySelector('.d-ver').addEventListener('click', () => { abiertos.has(n) ? abiertos.delete(n) : abiertos.add(n); marcar(li); if (!abiertos.has(n)) li.scrollIntoView({block:'center', behavior:'instant'}); });
    d.querySelector('.d-quitar').addEventListener('click', () => { if (quitados.has(n)) quitados.delete(n); else { quitados.add(n); abiertos.delete(n); } TOMADOS.delete(r.id);
      if (esPrincipal(r)) return marcar(li);
      quitados.delete(n); repintar(); setTimeout(() => { const o = cas(r.desde); if (o) llevarA(o); }, 250); });
  });
  // Los caminos que salen de cada pueblo: un botón arriba y, al tocarlo, qué hay en cada uno
  PUEBLOS.forEach(({n}) => {
    const li = cas(n), rs = caminosDe(n); if (!li || !rs.length || li.querySelector('.d-caminos')) return;
    const d = document.createElement('details'); d.className = 'd-caminos';
    d.innerHTML = '<summary>' + t('Tomar un camino secundario') + ' <b>' + rs.length + '</b></summary><div>' + rs.map(caminoHtml).join('') + '</div>';
    d.open = rs.some(x => TOMADOS.has(x.r.id));
    const tx = li.querySelectorAll('.cuerpo > .texto'), antes = tx[tx.length-1] || li.querySelector('.cuerpo > .enc'); antes.after(d);
  });
  if (typeof window.verCalles === 'function') botonesCalles();
  VIA.aysen.forEach(n => { const s = cas(n) && cas(n).querySelector('.km span'); if (s) s.textContent = t('pavimento'); });
  bifurcar();
}
function marcar(li){
  const n = li.dataset.pueblo, si = abiertos.has(n), no = quitados.has(n); li.classList.toggle('d-si', si); 
  // Sin el desvío, la salida o la llegada que va en esta casilla se queda
  const solo = soloDe(li); li.classList.toggle('d-no', no && !solo); li.querySelectorAll('.d-para').forEach(x => { x.style.display = no && solo && x.dataset.pueblo !== solo ? 'none' : ''; });
  const v = li.querySelector('.d-ver'), q = li.querySelector('.d-quitar'); if (!v) return;
  v.textContent = si ? t('Ver menos') : t('Ver todo en {0}', n); v.setAttribute('aria-expanded', si); v.hidden = no; q.textContent = no ? t('Sumar {0} a mi viaje', n) : t('No voy a {0}', n);
  q.hidden = n === 'Los Torreones' || [vDesde.value, vHasta.value].includes(n);   // el camino pasa por ahí igual
}
// Donde el camino se divide, se elige: los Destacados de los dos lados se ven igual
function bifurcar(){
  const todas = [...VIA.aysen, ...VIA.ortega].map(cas); let c = lista.querySelector('.d-bifur');
  if (todas.some(x => !x)) return;
  if (!c) {
    c = document.createElement('li'); c.className = 'd-bifur'; c.style.cssText = '--c:' + todas[0].style.getPropertyValue('--c');
    const prem = VIA.aysen.flatMap(premDe).map(p => '<button type="button" data-ficha="' + esc(p.id) + '">★ ' + esc(p.n) + '</button>').join('');
    const op = (k, tit, por, datos, km) => '<div data-via="' + k + '"><button type="button"><i class="d-pista" aria-hidden="true"></i><b>' + tit + ' <small>' + km + '</small></b><strong>' + por + '</strong><span>' + datos + '</span><em></em></button></div>';
    c.innerHTML = '<div class="km"></div><div class="eje"></div><div class="cuerpo"><h3>' + t('Aquí el camino se divide') + '</h3><p>' + t('Los dos llegan a Coyhaique. ¿Por dónde te vas?') + '</p><div class="d-vias">'
      + op('aysen', t('Pavimentado'), t('Por Puerto Aysén y Los Torreones'), t('88 km directo, o unos 130 si entras a Puerto Aysén. Sin las obras de la Ruta 7.'), '88 km')
      + op('ortega', t('Ripio y obras'), t('Por Villa Ortega, la Ruta 7 original'), t('74 km, unos 40 de ripio. Hay obras con detenciones.'), '74 km')
      + '</div>' + (prem ? '<div class="d-chips"><span>' + t('Para dormir en el pavimentado:') + '</span>' + prem + '</div>' : '') + '<p class="d-sigue">' + t('Si sigues bajando sin elegir, vas por el pavimentado.') + '</p></div>';
    todas.reduce((a, b) => a.compareDocumentPosition(b) & 4 ? a : b).before(c);
    c.addEventListener('click', e => { const b = e.target.closest('[data-via] > button'); if (b) { elegido = true; elegirVia(gusto = b.parentElement.dataset.via); } });
  }
  elegirVia(via);
}
function elegirVia(x){
  via = x;
  // El "+33 km" junto a Coyhaique (o Mañihuales, de vuelta) se cuenta desde Villa Ortega: solo vale por ese camino
  ['Coyhaique', 'Villa Mañihuales'].forEach(n => { const li = cas(n), s = li && li.querySelector('.km span'), o = cas('Villa Ortega'); if (s && o && (o.compareDocumentPosition(li) & 4)) s.style.visibility = x === 'ortega' ? '' : 'hidden'; });
  Object.entries(VIA).forEach(([k, ns]) => ns.forEach(n => { const li = cas(n); if (li) li.classList.toggle('d-otra', k !== x); }));
  const nh = lista.querySelector('.parada[data-ramal="nirehuao"]'); if (nh) nh.classList.toggle('d-otra', x !== 'ortega');   // sale de Villa Ortega
  lista.querySelectorAll('[data-via]').forEach(d => { const si = elegido && d.dataset.via === x; d.classList.toggle('d-elegida', si); d.firstChild.setAttribute('aria-pressed', si); d.querySelector('em').textContent = si ? t('Vas por aquí') : t('Ir por aquí'); });
  const vs = lista.querySelector('.d-vias'); if (vs) vs.classList.toggle('elegida', elegido);
  const sg = lista.querySelector('.d-sigue'); if (sg) sg.hidden = elegido;
  pintarVias();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ir-pueblo]'), k = b && Object.keys(VIA).find(k => VIA[k].includes(b.dataset.irPueblo)); if (k) { elegido = true; elegirVia(gusto = k); } }, true);
// En el mapa, mientras se elige: los dos caminos completos, con su nombre y para tocar
let vias = null;
function pintarVias(){
  if (vias) vias.forEach(v => { const si = !elegido || v.k === via; v.l.setStyle({opacity:si ? 1 : .35}); const e = v.r.getElement(); if (e) e.classList.toggle('no', !si); });
}
function verVias(si){
  if (!si) { if (rutaViva.encuadre) { vias.forEach(v => { v.b.remove(); v.l.remove(); v.r.remove(); }); rutaViva.encuadre = null; cont.classList.remove('rv-cruce'); } return; }
  if (rutaViva.encuadre || !RUTA_LINEA) return;
  if (!vias) {
    const R = id => RAMALES.find(r => r.id === id).linea, cerca = (l, p) => l.reduce((m, q, i) => { const d = Math.hypot(q[0] - p[0], (q[1] - p[1]) * .7); return d < m[1] ? [i, d] : m; }, [0, 9])[0];
    const A = R('aysen'), B = R('aysen240'), a0 = cerca(RUTA_LINEA, A[0]), b0 = cerca(RUTA_LINEA, B[0]), oeste = A.slice(0, cerca(A, B.reduce((m, q) => { const d = Math.min(...A.map(z => Math.hypot(z[0] - q[0], (z[1] - q[1]) * .7))); return d < .012 && q[1] > m[1] ? q : m; }, [0, -99])) + 1), fin = oeste[oeste.length-1];
    const pav = oeste.concat(B.slice(0, cerca(B, fin) + 1).reverse()), rip = RUTA_LINEA.slice(Math.min(a0, b0), Math.max(a0, b0) + 1);
    vias = [['aysen', pav, '#FFFFFF', null, t('Pavimentado'), '88 km', 'der bl'], ['ortega', rip, '#F2C230', '3 11', t('Ripio y obras'), '74 km', 'der']].map(([k, l, color, dashArray, n, km, lado]) => {
      const o = {interactive:false, lineCap:'round', lineJoin:'round'}, m = l[Math.floor(l.length * (k === 'aysen' ? .24 : .5))];
      const v = {k, b:L.polyline(l, {...o, color:'#141D18', weight:13}), l:L.polyline(l, {...o, color, weight:7, dashArray}), r:L.marker(m, {pane:'rv', keyboard:false, icon:L.divIcon({className:'d-via-r ' + lado, iconSize:[0, 0], html:'<button type="button">' + n + '<small>' + km + '</small></button>'})})};
      v.r.on('click', () => { elegido = true; elegirVia(gusto = k); }); return v;
    });
    vias.caja = L.latLngBounds([...pav, ...rip]);
  }
  vias.forEach(v => { v.b.addTo(mapa); v.l.addTo(mapa); v.r.addTo(mapa); }); rutaViva.encuadre = vias.caja; cont.classList.add('rv-cruce'); pintarVias();
}
// La hoja muestra solo el viaje elegido: lo que queda antes de la salida o después de la llegada se esconde
let recortado = false;
function recortar(){
  const v = planViaje(), lis = [...lista.children].filter(x => x.id !== 'moto' && !x.classList.contains('rv-camino')), dentro = lis.map((x, i) => x.classList.contains('casilla') && !x.classList.contains('fuera') ? i : -1).filter(i => i >= 0);
  if (!dentro.length) return;
  const a = dentro[0], b = dentro[dentro.length-1]; recortado = false;
  lis.forEach((x, i) => { const no = i < a || i > b; x.hidden = no; x.style.display = no ? 'none' : ''; if (no && x.classList.contains('casilla')) recortado = true; });
  elegirVia(gusto);
  [v.a.n, v.b.n].forEach(n => { quitados.delete(n); const li = lista.querySelector('.parada[data-pueblo="' + CSS.escape(n) + '"]'); if (li) marcar(li); const k = Object.keys(VIA).find(k => VIA[k].includes(n)); if (k) elegirVia(k); });
  const bif = lista.querySelector('.d-bifur'); // Si el viaje parte o termina en uno de esos pueblos, no hay camino que elegir
  if (bif) bif.hidden = [...VIA.aysen, ...VIA.ortega].some(n => { if (n === v.a.n || n === v.b.n) return true; const li = cas(n); return !li || li.hidden; });
}
/* ---------- la luz del mapa es la de este momento ---------- */
const pl = mapa.createPane('luz'); pl.style.zIndex = 250;
const luz = document.createElement('div'), brillo = document.createElement('div'), ps = mapa.createPane('sol'); luz.className = brillo.className = 'd-luz'; ps.style.zIndex = 251; pl.append(luz); ps.append(brillo);
// La luz no se mueve con el mapa: queda pegada a la ventana, y el lado del sol siempre es el mismo
const fijarLuz = () => { const o = mapa.containerPointToLayerPoint([0, 0]), z = mapa.getSize(); [luz, brillo].forEach(x => { L.DomUtil.setPosition(x, o); x.style.width = z.x + 'px'; x.style.height = z.y + 'px'; }); };
mapa.on('move zoomend viewreset resize', fijarLuz); fijarLuz();
// Luz real: dónde está el sol ahora mismo en el lugar de la moto. De su altura (en grados) salen tres colores:
// el lado del sol, el centro y el lado contrario, donde primero llega la sombra. De noche los tres son iguales
const TONOS = [[-12,[70,82,142],[70,82,142],[70,82,142]], [-8,[118,110,158],[90,98,158],[76,88,150]], [-4,[232,150,126],[160,132,166],[86,94,150]], [0,[255,176,104],[240,172,146],[82,78,134]], [6,[255,206,136],[255,222,180],[108,100,150]], [14,[255,230,180],[255,244,222],[164,158,196]], [22,[255,255,255],[255,255,255],[255,255,255]]];
const tonos = x => { let k = 1; while (k < TONOS.length - 1 && TONOS[k][0] < x) k++; const a = TONOS[k-1], b = TONOS[k], g = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(n => 'rgb(' + a[n].map((c, i) => Math.round(c + (b[n][i] - c) * g)).join(',') + ')'); };
// La sombra empieza en la orilla y avanza hacia el sol a medida que baja (h: de 22 a -4 grados)
const degradado = (g, c, h) => { const s = Math.max(62, Math.min(112, 72 + h * 2.4)); return 'linear-gradient(' + Math.round(g % 360) + 'deg,' + c[0] + ' ' + (s * .08).toFixed(0) + '%,' + c[1] + ' ' + (s * .52).toFixed(0) + '%,' + c[2] + ' ' + s.toFixed(0) + '%)'; };
// En el computador de pruebas se puede forzar la hora: ?hora=2026-12-24T22:30 (hora de Chile en verano)
const pedida = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('hora'), forzada = pedida && Date.parse(pedida + ':00-03:00'), ahora = () => forzada || Date.now();
function cielo([lat, lng], ms){
  const r = Math.PI / 180, d = ms / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * r, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ar = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = (280.46062 + 360.98564737 * d + lng) * r - ar;
  // h: altura; az: hacia dónde está, en grados desde el norte
  return {h:Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(h)) / r, az:Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat * r) - Math.tan(dec) * Math.cos(lat * r)) / r + 180};
}
const altura = (p, ms) => cielo(p, ms).h;
// En invierno el sol anda bajo todo el día: la luz de lado solo cuenta cerca de la salida o la puesta (unas 2 horas y media)
function alturaLuz(p, ms){
  const h = altura(p, ms); if (h < 0) return h;
  let m = 0; while (m < 160 && altura(p, ms + m * 6e4) > -.833 && altura(p, ms - m * 6e4) > -.833) m += 4;
  return Math.max(h, m * .145);
}
// Próxima salida o puesta: se busca de a 10 minutos y se afina a la mitad (-0,833° es el borde del sol en el horizonte)
function cambioDeSol(p, ms){
  const arriba = altura(p, ms) > -.833; let a = ms, b = ms; do { a = b; b += 6e5; } while ((altura(p, b) > -.833) === arriba && b - ms < 864e5);
  while (b - a > 2e4) { const m = (a + b) / 2; if ((altura(p, m) > -.833) === arriba) a = m; else b = m; }
  return {arriba, ms:b};
}
// Aysén no cambia la hora (siempre UTC-3); Palena, Chaitén y al norte siguen la hora del resto de Chile
const horaDe = (lat, ms) => new Date(ms).toLocaleTimeString('es-CL', {hour:'2-digit', minute:'2-digit', hour12:false, timeZone:lat < -43.75 ? 'Etc/GMT+3' : 'America/Santiago'});
const SOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></svg>', LUNA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>';
const sol = document.createElement('div'); sol.className = 'd-sol'; cont.appendChild(sol);
let aqui = null, claveSol = '', textoSol = '';
function luzReal(p){
  aqui = p; const ms = ahora(), cl = p[0].toFixed(1) + p[1].toFixed(1) + Math.floor(ms / 6e4); if (cl === claveSol) return; claveSol = cl;
  const {h, az} = cielo(p, ms), hl = alturaLuz(p, ms), c = tonos(hl), s = cambioDeSol(p, ms), dia = hl >= 22;
  luz.style.background = degradado(az + 180, c, hl); pl.style.display = ps.style.display = dia ? 'none' : '';
  // El resplandor entra por el borde donde está el sol, y la moto tira la sombra hacia el otro lado
  const a = az * Math.PI / 180, bri = dia ? 0 : Math.max(0, Math.min(1, (22 - hl) / 16, (hl + 7) / 6)), som = dia ? 0 : Math.max(0, Math.min(1, (22 - hl) / 16, (hl + 1.5) / 2));
  brillo.style.background = 'radial-gradient(circle at ' + (50 + 62 * Math.sin(a)).toFixed(0) + '% ' + (50 - 62 * Math.cos(a)).toFixed(0) + '%,rgb(255 150 40 / ' + (bri * .62).toFixed(2) + '),rgb(255 120 50 / ' + (bri * .26).toFixed(2) + ') 38%,transparent 72%)';
  rutaViva.sombra(som, Math.round(az));
  // El foco se prende al ponerse el sol y queda entero al terminar el crepúsculo
  const nn = Math.round(Math.max(0, Math.min(1, (1 - h) / 7)) * 20) / 20; if (nn !== nocheReal) { nocheReal = nn; adornos(); }
  const tx = (s.arriba ? SOL : LUNA) + '<span>' + t(s.arriba ? 'Anochece a las {0}' : 'Amanece a las {0}', horaDe(p[0], s.ms)) + '</span>'; if (tx !== textoSol) { textoSol = tx; sol.innerHTML = tx; sol.classList.toggle('de-noche', !s.arriba); }
}
// De noche cada casa prende su luz. data/casas.json trae la ubicación real de las casas de cada pueblo (OpenStreetMap, scripts/casas.py).
// Cada una prende a su hora mientras oscurece: su número es entre 0 y 1, igual que noche
const lu = document.createElement('canvas'), LG = 160; lu.className = 'd-luces'; mapa.getPane('haz').prepend(lu);
let CASAS = null, nocheReal = 0, nocheHoy = 0, cuadroLuz = 0;
function pintarLuces(){
  cuadroLuz = 0; if (!CASAS || !nocheHoy || cont.classList.contains('rv-lejos') && mapa.getZoom() < 6) { lu.hidden = true; return; }
  const z = mapa.getZoom(), m = mapa.getSize(), W = m.x + LG * 2, H = m.y + LG * 2, e = Math.min(2, devicePixelRatio || 1), x = lu.getContext('2d');
  lu.hidden = false; if (lu.width !== Math.round(W * e) || lu.height !== Math.round(H * e)) { lu.width = Math.round(W * e); lu.height = Math.round(H * e); lu.style.width = W + 'px'; lu.style.height = H + 'px'; }
  L.DomUtil.setPosition(lu, mapa.containerPointToLayerPoint([-LG, -LG])); x.setTransform(e, 0, 0, e, 0, 0); x.clearRect(0, 0, W, H);
  const en = (a, b) => { const q = mapa.latLngToContainerPoint([a, b]); return [q.x + LG, q.y + LG]; }, lado = z < 11 ? 1.5 : z < 13 ? 2 : z < 15 ? 3 : z < 17 ? 5 : 8;
  CASAS.forEach(p => {
    const [cx, cy] = en(p.lat, p.lng), [bx] = en(p.lat, p.lng + p.r), radio = Math.max(16 + Math.sqrt(p.total) * 1.1, Math.abs(bx - cx) * 1.5);
    if (cx + radio < 0 || cy + radio < 0 || cx - radio > W || cy - radio > H) return;
    // Resplandor del pueblo: de lejos es lo que más se ve; de cerca se apaga y quedan las casas
    const f = Math.min(1, nocheHoy * 1.3) * Math.max(0, Math.min(1, (15 - z) / 3)) * Math.min(1, .55 + p.total / 900);
    if (f) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, radio); g.addColorStop(0, 'rgb(255 190 90 / ' + .8 * f + ')'); g.addColorStop(.35, 'rgb(255 170 60 / ' + .4 * f + ')'); g.addColorStop(1, 'rgb(255 150 40 / 0)'); x.fillStyle = g; x.fillRect(cx - radio, cy - radio, radio * 2, radio * 2); }
    p.casas.forEach(([a, b, t]) => {
      if (t > nocheHoy) return; const [u, v] = en(a, b); if (u < 0 || v < 0 || u > W || v > H) return;
      if (z >= 14) { x.fillStyle = 'rgb(255 190 90 / .28)'; x.beginPath(); x.arc(u, v, lado * 2.2, 0, 6.3); x.fill(); }
      x.fillStyle = t * 97 % 1 < .8 ? '#FFE09A' : '#FFF8E6'; x.fillRect(u - lado / 2, v - lado / 2, lado, lado);
    });
  });
}
const pedirLuces = () => { if (!cuadroLuz) cuadroLuz = requestAnimationFrame(pintarLuces); };
mapa.on('zoom zoomend moveend resize', pedirLuces);
// Las luces son adorno y el mapa es información: de lejos (hasta zoom 10) se ven completas y desde el 11, donde ya se leen
// calles, bencineras y nombres, no queda ninguna: ni casas, ni foco, ni sol. La noche deja apenas un tono (pedido de Fer, 26-12-2026)
function adornos(){
  const k = Math.max(0, Math.min(1, 11 - mapa.getZoom())), n = Math.round(nocheReal * k * 20) / 20;
  pl.style.opacity = .15 + .85 * k; ps.style.opacity = k;
  if (n !== nocheHoy) { nocheHoy = n; rutaViva.noche(n); pedirLuces(); }
}
mapa.on('zoom zoomend', adornos); adornos();
fetch('data/casas.json').then(r => r.json()).then(d => {
  let s = 7; const azar = () => (s = s * 16807 % 2147483647) / 2147483647;
  CASAS = Object.entries(d.pueblos).map(([n, p]) => { const casas = []; for (let i = 0; i < p.c.length; i += 2) casas.push([p.lat + p.c[i] / 1e4, p.lng + p.c[i + 1] / 1e4, .08 + azar() * .62]); return {n, ...p, casas}; });
  pedirLuces(); botonesCalles();
}).catch(() => {});
// "Ver las calles": el mapa baja hasta el pueblo y se queda ahí hasta que la persona siga bajando
const casasDe = n => CASAS && CASAS.find(p => p.n === n);
function botonesCalles(){
  if (!CASAS) return;
  const pon = (el, n) => { if (!el || !casasDe(n) || el.querySelector(':scope > .d-calles')) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'd-calles'; b.dataset.calles = n; b.textContent = t('Ver las calles en el mapa'); return b; };
  lista.querySelectorAll('.casilla[data-pueblo]:not(.parada) > .cuerpo').forEach(c => { const b = pon(c, c.parentElement.dataset.pueblo); if (b) { const e = c.querySelector(':scope > .enc'); e ? e.after(b) : c.prepend(b); } });
  lista.querySelectorAll('.d-para').forEach(c => { const b = pon(c, c.dataset.pueblo); if (b) c.append(b); });
}
window.verCalles = n => {
  const p = casasDe(n); if (!p) return; mapa.closePopup(); if (typeof contarVisita === 'function') contarVisita('calles/' + n, 'Ver las calles: ' + n); rutaViva.parar();
  // Al menos zoom 14, donde ya se leen las calles; el centro sube lo que tapa el letrero
  const k = Math.cos(p.lat * Math.PI / 180) * p.r, abajo = innerWidth > 1000 ? 80 : 45, z = Math.max(14, Math.min(16, mapa.getBoundsZoom([[p.lat - k, p.lng - p.r], [p.lat + k, p.lng + p.r]])));
  const c0 = mapa.unproject(mapa.project([p.lat, p.lng], z).add([0, abajo]), z); quieto ? mapa.setView(c0, z, {animate:false}) : mapa.flyTo(c0, z, {duration:1.2});
  const c = document.getElementById('mapa').getBoundingClientRect(); if (c.bottom < 80 || c.top > innerHeight - 80) document.getElementById('mapa').scrollIntoView({block:'center'});
};
document.addEventListener('click', e => { const b = e.target.closest('[data-calles]'); if (b) verCalles(b.dataset.calles); });
// La foto de la portada lleva la luz de Coyhaique, la mitad de la ruta
const luzTapa = () => { const p = [-45.57, -72.07], {h, az} = cielo(p, ahora()), hl = alturaLuz(p, ahora()); $('#tiraFotos').style.setProperty('--luz', degradado(az > 180 ? 78 : 282, tonos(hl), hl)); $('#tiraFotos').classList.toggle('noche', h < 4); };
luzTapa(); setInterval(() => { if (document.hidden) return; luzTapa(); if (aqui) luzReal(aqui); }, 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden) { luzTapa(); if (aqui) luzReal(aqui); } });
const dia = document.createElement('div'); dia.className = 'd-dia'; letrero.appendChild(dia);
/* ---------- ruta completa en chico ---------- */
const mini = document.createElement('button'); mini.type = 'button'; mini.className = 'd-mini'; mini.title = t('Saltar a otra parte de la ruta'); mini.setAttribute('aria-label', mini.title);
cont.appendChild(mini); L.DomEvent.disableClickPropagation(mini);
let M = null;
function armarMini(){
  if (M || !RUTA_LINEA) return;
  const la = RUTA_LINEA.map(p => p[0]), lo = RUTA_LINEA.map(p => p[1]), n = Math.max(...la), s = Math.min(...la), o = Math.min(...lo), e = Math.max(...lo);
  const k = 214 / (n - s), cx = Math.cos(45 * Math.PI / 180), X = x => 46 + (x - (o + e) / 2) * k * cx, Y = y => 12 + (n - y) * k;
  const d = l => l.map((p, i) => (i ? 'L' : 'M') + X(p[1]).toFixed(1) + ' ' + Y(p[0]).toFixed(1)).join('');
  mini.innerHTML = '<svg viewBox="0 0 92 238">' + RAMALES.map(r => '<path class="l" d="' + d(r.linea) + '"/>').join('') + '<path d="' + d(RUTA_LINEA) + '"/><path class="h"/><circle r="6"/></svg>';
  M = {X, Y, d, n, k, h:mini.querySelector('.h'), c:mini.querySelector('circle'), hasta:-1};
}
mini.addEventListener('click', e => {
  if (!M || !e.clientY || !ANC.length) return; const r = mini.querySelector('svg').getScreenCTM(), x = (e.clientX - r.e) / r.a, y = (e.clientY - r.f) / r.d;
  const lejosDe = a => Math.hypot(M.X(a.p[1]) - x, M.Y(a.p[0]) - y), a = ANC.reduce((m, b) => lejosDe(b) < lejosDe(m) ? b : m);
  scrollTo({top:a.el.getBoundingClientRect().top + scrollY - innerHeight * (mapaAlLado() ? .3 : .62), behavior:'instant'});
});
/* Los pasos en barcaza también abren sus empresas */
[['Caleta La Arena', 0], ['Hornopirén', 1]].forEach(([n, i]) => { const li = document.querySelectorAll('#llegar .pasos .barco')[i], c = Object.values(BARCAZAS).find(x => x.a === n);
  if (li) li.insertAdjacentHTML('beforeend', '<details class="barcaza"><summary>' + BARCO_SVG + '<span><b>' + (c.ops.length > 1 ? t('Ver las {0} empresas', c.ops.length) : t('Ver la empresa y los horarios')) + '</b></span></summary>' + opsBarcaza(c) + '</details>'); });
/* ---------- por dónde entrar: cinco botones y una sola explicación ---------- */
{
  const g = $('#llegar .llegar-grid');
  if (g) {
    const chico = matchMedia('(max-width:860px)'), nota = g.querySelector('.nota-llegar'), lista = document.createElement('div'), panel = document.createElement('div'); lista.className = 'd-entradas'; panel.className = 'd-entrada';
    [...g.querySelectorAll('h3')].forEach(h => {
      const b = document.createElement('button'), c = document.createElement('div'); b.type = 'button'; b.textContent = h.textContent;
      let x = h.nextElementSibling; while (x && x.tagName !== 'H3') { const s = x.nextElementSibling; if (x !== nota) c.append(x); x = s; }
      c.prepend(h); panel.append(c); lista.append(b);
      b.addEventListener('click', () => elegir(chico.matches && b.getAttribute('aria-pressed') === 'true' ? null : b));
    });
    const elegir = b => { panel.hidden = !b; [...lista.children].forEach((x, i) => { x.setAttribute('aria-pressed', x === b); panel.children[i].hidden = x !== b; }); };
    g.replaceChildren(lista, panel); if (nota) g.after(nota); g.classList.add('d-llegar'); elegir(chico.matches ? null : lista.firstChild);
  }
}
/* ---------- fotos: un mosaico corto y el resto a pedido ---------- */
{
  const g = $('#galeriaFotos');
  if (g) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'd-masfotos'; g.after(b);
    const cuenta = () => { b.hidden = g.children.length <= 10; b.textContent = t('Ver las {0} fotos', g.children.length); };
    b.addEventListener('click', () => { g.classList.add('todas'); b.remove(); }); new MutationObserver(cuenta).observe(g, {childList:true}); cuenta();
  }
}
/* ---------- oficinas de turismo: 16 botones y una ficha, en vez de 16 fichas ---------- */
{
  const ul = $('#pasaporte .ofis');
  if (ul) {
    const caja = document.createElement('div'), panel = document.createElement('div'), lis = [...ul.children]; caja.className = 'd-ofis'; panel.className = 'd-ofi'; panel.setAttribute('aria-live', 'polite');
    const elegir = b => { [...caja.children].forEach(x => x.setAttribute('aria-pressed', x === b)); panel.replaceChildren(...lis[[...caja.children].indexOf(b)].cloneNode(true).childNodes); };
    lis.forEach(li => { const b = document.createElement('button'); b.type = 'button'; b.textContent = li.querySelector('b').textContent; b.addEventListener('click', () => elegir(b)); caja.append(b); });
    ul.replaceWith(caja, panel); elegir(caja.firstChild);
  }
}
/* ---------- llegada ---------- */
const fin = document.createElement('div'); fin.className = 'd-llegada'; lista.after(fin);
fin.addEventListener('click', e => { if (!e.target.closest('.d-todo:not(.yo-abrir)')) return; vDesde.value = PUEBLOS[0].n; vHasta.value = PUEBLOS[PUEBLOS.length-1].n; repintar(); $('#viaje').scrollIntoView({behavior:'instant'}); });
let acum = [0], noches = [], ANC = [], TR = [], firma = '';
const y_ = l => l.join(', ').replace(/, ([^,]*)$/, ' ' + ({en:'and', pt:'e'}[LANG] || 'y') + ' $1'), enDias = (km, d) => d === 1 ? t('{0} km en 1 día', km) : t('{0} km en {1} días', km, d);
rutaViva.alRehacer = (anclas, tramos) => {
  armarMini(); ANC = anclas; TR = tramos; acum = [0]; tramos.forEach((x, i) => acum.push(acum[i] + x.D)); if (M) M.hasta = -1;
  const v = planViaje(), iu = Math.max(anclas.map(a => a.n).lastIndexOf(v.b.n), 0) || anclas.length - 1, u = anclas[iu], total = acum[iu], ritmo = +vRitmo.value;
  // Días con el camino real, desvíos incluidos: cada noche en el último pueblo con alojamiento que quepa en el ritmo
  const duerme = a => ((POR_PUEBLO[a.n] || {serv:{}}).serv.alojamiento || []).length > 0; noches = [0]; const camas = [];
  for (let i = 0; i < iu && total - acum[i] > ritmo; ) {
    let k = -1; for (let j = i + 1; j < iu; j++) { if (!duerme(anclas[j])) continue; if (acum[j] - acum[i] <= ritmo || k < 0) k = j; if (acum[j] - acum[i] > ritmo) break; }
    if (k < 0) break; camas.push(anclas[k]); noches.push(acum[k]); i = k;
  }
  noches.push(Math.max(total, noches[noches.length-1] + .1));
  const dias = noches.length - 1, km = fmt(Math.round(total / 10) * 10), des = [...new Set(anclas.slice(0, iu + 1).filter(a => a.l !== 'main' && !/^Paso |^Puerto Ramírez$/.test(a.n)).map(a => a.n))];
  // Para mi-ruta.js: el viaje tal como quedó, con el camino real y sus noches
  rutaViva.plan = {a:anclas[0].n, b:u.n, km, dias, des, via, sin:[...quitados], camas:camas.map(x => ({n:x.n, p:x.p})), tramos:noches.slice(1).map((x, i) => Math.round(x - noches[i])), pts:tramos.slice(0, iu).flatMap(x => x.pts), pA:anclas[0].p, pB:u.p};
  if (rutaViva.alPlan) rutaViva.alPlan();
  const f = [km, dias, u.n, des.join(), camas.map(a => a.n).join(), VIAJE, recortado].join('|'), b = $('#resumen b');
  if (b && !b.dataset.d) { b.dataset.d = 1; firma = ''; }
  if (f === firma && fin.innerHTML && (!camas.length || lista.querySelector('.d-noche'))) return; firma = f;
  if (b) b.textContent = enDias(km, dias) + (des.length === 1 ? t(', con 1 pueblo fuera de la Ruta 7.') : des.length ? t(', con {0} pueblos fuera de la Ruta 7.', des.length) : '.');
  lista.querySelectorAll('.d-noche').forEach(x => x.remove());
  camas.forEach((a, i) => { const p = document.createElement('p'); p.className = 'd-noche'; p.innerHTML = '<b>' + t('Noche {0}', i + 1) + '</b> ' + t('Duermes en {0}', esc(a.n)); (a.el.classList.contains('casilla') ? a.el.querySelector('.cuerpo') : a.el.querySelector('.r-p') || a.el).append(p); });
  fin.innerHTML = '<h2>' + t('Llegaste a {0}', esc(u.n)) + '</h2><p>' + t('Hiciste {0}.', enDias(km, dias)) + '</p>'
    + (des.length ? '<p>' + t('Saliste de la Ruta 7 para conocer {0}.', esc(y_(des))) + '</p>' : '<p>' + t('Te fuiste solo por la Ruta 7. Arriba puedes sumar los pueblos de los lados.') + '</p>')
    + '<button type="button" class="mr-abrir">' + t('Ver y compartir mi ruta') + '</button><button type="button" class="d-todo yo-abrir">' + t('¿Cuánto conoces de la Ruta 7?') + '</button>' + (recortado ? '<button type="button" class="d-todo">' + t('Ver la ruta completa') + '</button>' : '');
};
// Una ruta compartida trae los desvíos que la persona sacó y por dónde se fue a Coyhaique
rutaViva.ajustar = (sin, porVia, slug) => {
  lista.querySelectorAll('.casilla.parada').forEach(li => { if (sin.includes(slug(li.dataset.pueblo)) && li.querySelector('.d-quitar')) { quitados.add(li.dataset.pueblo); marcar(li); } });
  if (VIA[porVia]) { elegido = true; elegirVia(gusto = porVia); }
  rutaViva.pronto();
};
let dAnt = '';
rutaViva.alPintar = ({i, f, p, tr, anclas}) => {
  verVias(!!((anclas[i].cruce && f < .35) || (anclas[i+1] && anclas[i+1].cruce && f > .9)));
  const s = acum[i] + (tr && f > 0 ? tr.D * f : 0); let k = 1; while (k < noches.length - 1 && noches[k] < s - .01) k++;
  luzReal(p);
  const td = t('Día {0} de {1}', k, noches.length - 1); if (td !== dAnt) { dAnt = td; dia.textContent = td; }
  if (M) { M.c.setAttribute('cx', M.X(p[1])); M.c.setAttribute('cy', M.Y(p[0])); if (M.hasta !== i) { M.hasta = i; const l = TR.slice(0, i).flatMap(x => x.pts); M.h.setAttribute('d', l.length ? M.d(l) : ''); } }
};
new MutationObserver(() => { desvios(); recortar(); rotular(); }).observe(lista, {childList:true});
// El resumen también se reescribe solo, sin tocar la lista (datos que llegan tarde): se vuelve a contar con los desvíos
new MutationObserver(() => { const b = $('#resumen b'); if (b && !b.dataset.d) rutaViva.pronto(); }).observe($('#resumen'), {childList:true});
desvios(); recortar(); dispatchEvent(new Event('resize'));
})();
