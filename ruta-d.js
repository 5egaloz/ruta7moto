/* Propuesta D: la página es el viaje. Reordena index.html y suma decisiones, días y llegada sobre ruta-viva.js */
(() => {
if (!window.rutaViva || !mapa) return;
const $ = s => document.querySelector(s), lista = $('#listaHoja'), cont = $('#mapa'), letrero = $('.rv-letrero');
/* ---------- orden: portada, aliados, viaje y después lo demás ---------- */
const viaje = $('.con-viaje'), aliados = document.createElement('div'); aliados.className = 'd-aliados'; aliados.innerHTML = '<div class="wrap"></div>';
const propios = [...document.querySelectorAll('main > .aliado')]; $('#inicio').after(aliados); aliados.firstChild.append(...propios);
aliados.after(viaje); viaje.after($('#llegar'), $('#pasaporte'));
const partir = document.createElement('button'); partir.type = 'button'; partir.className = 'd-partir';
$('#vehiculo').after(partir);
const rotular = () => { partir.innerHTML = t('Partir') + (VIAJE === 'moto' ? MOTO_SVG : AUTO_SVG); };
rotular(); $('#vehiculo').addEventListener('click', () => setTimeout(rotular)); vViaje.addEventListener('change', () => setTimeout(rotular));
partir.addEventListener('click', () => $('#viaje').scrollIntoView({behavior:quieto ? 'auto' : 'smooth'}));
/* ---------- caminos laterales: se recorren todos, salvo los que la persona quite ----------
   Cada desvío tiene tres estados: corto (por defecto: el vehículo entra y se ven sus pueblos y Destacados), abierto (todo el detalle) y quitado. */
const quitados = new Set(), abiertos = new Set();
let via = 'aysen', gusto = 'aysen';                    // Mañihuales a Coyhaique: 'aysen' (pavimento, Los Torreones) u 'ortega' (Ruta 7 original)
const VIA = {aysen:['Puerto Aysén', 'Los Torreones'], ortega:['Villa Ortega']};
const cas = n => lista.querySelector('.casilla[data-pueblo="' + CSS.escape(n) + '"]');
const premDe = n => TODOS.filter(s => s.prem && s.loc === n);
const fotoPrem = s => '<button type="button" class="d-prem" data-ficha="' + esc(s.id) + '">' + (s.prem.foto ? '<img src="' + esc(s.prem.foto) + '" alt="" loading="lazy">' : '') + '<span>' + esc(s.n) + '</span></button>';
function desvios(){
  const ya = new Set();
  lista.querySelectorAll('.casilla.parada').forEach(li => {
    const n = li.dataset.pueblo, r = RAMALES.find(x => x.id === li.dataset.ramal), cuerpo = li.querySelector('.r-cuerpo'); if (!r || !cuerpo) return;
    const ps = r.pueblos.filter(p => p.n === n || (!/^Paso |^Puerto Ramírez$/.test(p.n) && !ya.has(p.n))); ps.forEach(p => ya.add(p.n));
    if (li.querySelector('.d-desvio')) return;
    const d = document.createElement('div'); d.className = 'd-desvio';
    d.innerHTML = '<ol class="d-paradas">' + ps.map(p => { const P = POR_PUEBLO[p.n], f = P && P.foto, pr = premDe(p.n);
      return '<li class="d-para" data-pueblo="' + esc(p.n) + '"><div class="d-cab">' + (f ? '<button type="button" class="d-foto" data-visor="' + f.id + '" data-grupo="' + esc(p.n) + '" aria-label="' + esc(t('Ver foto de {0}', p.n)) + '"><img src="' + esc(chica(f.foto.url)) + '" alt="" loading="lazy"></button>' : '')
        + '<p>' + (ps.length === 1 ? '' : '<b>' + esc(p.n) + '</b>') + t('A {0} km de {1}', p.km, esc(r.desde)) + '. ' + tv(carga(p) ? 'Hay bencina' : 'Sin bencina') + '</p></div>' + (pr.length ? '<div class="d-fotos">' + pr.map(fotoPrem).join('') + '</div>' : '') + '</li>'; }).join('') + '</ol>'
      + '<div class="d-acc"><button type="button" class="d-ver"></button><button type="button" class="d-quitar"></button></div>';
    cuerpo.before(d); marcar(li);
    d.querySelector('.d-ver').addEventListener('click', () => { abiertos.has(n) ? abiertos.delete(n) : abiertos.add(n); marcar(li); if (!abiertos.has(n)) li.scrollIntoView({block:'center', behavior:'instant'}); });
    d.querySelector('.d-quitar').addEventListener('click', () => { if (quitados.has(n)) quitados.delete(n); else { quitados.add(n); abiertos.delete(n); } marcar(li); });
  });
  // Los demás caminos que salen de un pueblo: a la vista y a un toque
  RAMALES.filter(r => !esPrincipal(r)).forEach(r => {
    const li = cas(r.desde), p = r.pueblos.filter(x => !/^Paso /.test(x.n)).pop(); if (!li || !p || li.querySelector('[data-abrir-ramal="' + r.id + '"].d-sale')) return;
    let c = li.querySelector('.d-salidas'); if (!c) { c = document.createElement('div'); c.className = 'd-salidas'; c.innerHTML = '<p>' + t('También puedes salir a') + '</p>'; const m = li.querySelector('.mas-p'); m ? m.before(c) : li.querySelector('.cuerpo').append(c); }
    c.insertAdjacentHTML('beforeend', '<button type="button" class="d-sale" data-abrir-ramal="' + r.id + '">' + esc(p.n) + ' <span>' + p.km + ' km</span></button>');
  });
  VIA.aysen.forEach(n => { const s = cas(n) && cas(n).querySelector('.km span'); if (s) s.textContent = t('pavimento'); });
  bifurcar();
}
function marcar(li){
  const n = li.dataset.pueblo, si = abiertos.has(n), no = quitados.has(n); li.classList.toggle('d-si', si); li.classList.toggle('d-no', no);
  const v = li.querySelector('.d-ver'), q = li.querySelector('.d-quitar'); if (!v) return;
  v.textContent = si ? t('Ver menos') : t('Ver todo en {0}', n); v.setAttribute('aria-expanded', si); v.hidden = no; q.textContent = no ? t('Sumar {0} a mi viaje', n) : t('No voy a {0}', n);
  q.hidden = n === 'Los Torreones';   // el camino pasa por ahí igual
}
// Donde el camino se divide, se elige: los Destacados de los dos lados se ven igual
function bifurcar(){
  const todas = [...VIA.aysen, ...VIA.ortega].map(cas); let c = lista.querySelector('.d-bifur');
  if (todas.some(x => !x)) return;
  if (!c) {
    c = document.createElement('li'); c.className = 'd-bifur'; c.style.cssText = '--c:' + todas[0].style.getPropertyValue('--c');
    const prem = VIA.aysen.flatMap(premDe).map(fotoPrem).join('');
    c.innerHTML = '<div class="km"></div><div class="eje"></div><div class="cuerpo"><h3>' + t('Aquí el camino se divide') + '</h3><p>' + t('Entre Mañihuales y Coyhaique hay dos rutas. ¿Por dónde te vas?') + '</p><div class="d-vias">'
      + '<div data-via="aysen"><button type="button"><b>' + t('Por Puerto Aysén y Los Torreones') + '</b>' + t('Pavimentado y sin las obras de la Ruta 7. Unos 88 km directo, o 130 si entras a Puerto Aysén.') + '</button><div class="d-fotos">' + prem + '</div></div>'
      + '<div data-via="ortega"><button type="button"><b>' + t('Por Villa Ortega') + '</b>' + t('La Ruta 7 original: 74 km, con unos 40 de ripio y obras con detenciones.') + '</button></div></div></div>';
    todas.reduce((a, b) => a.compareDocumentPosition(b) & 4 ? a : b).before(c);
    c.addEventListener('click', e => { const b = e.target.closest('[data-via] > button'); if (b) elegirVia(gusto = b.parentElement.dataset.via); });
  }
  c.querySelectorAll('[data-via] > button b').forEach(b => { b.dataset.voy = t('vas por aquí'); });
  elegirVia(via);
}
function elegirVia(x){
  via = x;
  // El "+33 km" junto a Coyhaique (o Mañihuales, de vuelta) se cuenta desde Villa Ortega: solo vale por ese camino
  ['Coyhaique', 'Villa Mañihuales'].forEach(n => { const li = cas(n), s = li && li.querySelector('.km span'), o = cas('Villa Ortega'); if (s && o && (o.compareDocumentPosition(li) & 4)) s.style.visibility = x === 'ortega' ? '' : 'hidden'; });
  Object.entries(VIA).forEach(([k, ns]) => ns.forEach(n => { const li = cas(n); if (li) li.classList.toggle('d-otra', k !== x); }));
  lista.querySelectorAll('[data-via]').forEach(d => { d.classList.toggle('d-elegida', d.dataset.via === x); d.firstChild.setAttribute('aria-pressed', d.dataset.via === x); });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ir-pueblo]'), k = b && Object.keys(VIA).find(k => VIA[k].includes(b.dataset.irPueblo)); if (k) elegirVia(gusto = k); }, true);
// La hoja muestra solo el viaje elegido: lo que queda antes de la salida o después de la llegada se esconde
let recortado = false;
function recortar(){
  const v = planViaje(), lis = [...lista.children].filter(x => x.id !== 'moto' && !x.classList.contains('rv-camino')), dentro = lis.map((x, i) => x.classList.contains('casilla') && !x.classList.contains('fuera') ? i : -1).filter(i => i >= 0);
  if (!dentro.length) return;
  const a = dentro[0], b = dentro[dentro.length-1]; recortado = false;
  lis.forEach((x, i) => { const no = i < a || i > b; x.hidden = no; x.style.display = no ? 'none' : ''; if (no && x.classList.contains('casilla')) recortado = true; });
  elegirVia(gusto);
  [v.a.n, v.b.n].forEach(n => { quitados.delete(n); const li = lista.querySelector('.parada[data-pueblo="' + CSS.escape(n) + '"]'); if (li) marcar(li); const k = Object.keys(VIA).find(k => VIA[k].includes(n)); if (k) elegirVia(k); });
  const bif = lista.querySelector('.d-bifur'); if (bif) bif.hidden = [...VIA.aysen, ...VIA.ortega].some(n => { const li = cas(n); return !li || li.hidden; });
}
/* ---------- días: la luz del mapa cambia con el viaje ---------- */
const pl = mapa.createPane('luz'); pl.style.zIndex = 250;
const luz = L.rectangle([[-60, -95], [-30, -50]], {pane:'luz', renderer:L.svg({pane:'luz', padding:.6}), stroke:false, fillColor:'#ffffff', fillOpacity:1, interactive:false}).addTo(mapa);
const TONOS = [[0,[66,80,142]], [.1,[255,214,176]], [.22,[255,255,255]], [.6,[255,255,255]], [.73,[255,184,122]], [.85,[84,96,160]], [1,[66,80,142]]];
const tono = x => { let k = 1; while (k < TONOS.length - 1 && TONOS[k][0] < x) k++; const [a, A] = TONOS[k-1], [b, B] = TONOS[k], g = Math.max(0, Math.min(1, (x - a) / (b - a))); return 'rgb(' + A.map((c, i) => Math.round(c + (B[i] - c) * g)).join(',') + ')'; };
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
  scrollTo({top:a.el.getBoundingClientRect().top + scrollY - innerHeight * (innerWidth > 1000 ? .3 : .62), behavior:'instant'});
});
/* ---------- llegada ---------- */
const fin = document.createElement('div'); fin.className = 'd-llegada'; lista.after(fin);
fin.addEventListener('click', e => { if (!e.target.closest('.d-todo')) return; vDesde.value = PUEBLOS[0].n; vHasta.value = PUEBLOS[PUEBLOS.length-1].n; repintar(); $('#viaje').scrollIntoView({behavior:'instant'}); });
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
  const f = [km, dias, u.n, des.join(), camas.map(a => a.n).join(), VIAJE, recortado].join('|'), b = $('#resumen b');
  if (b && !b.dataset.d) { b.dataset.d = 1; firma = ''; }
  if (f === firma && fin.innerHTML && (!camas.length || lista.querySelector('.d-noche'))) return; firma = f;
  if (b) b.textContent = enDias(km, dias) + (des.length === 1 ? t(', con 1 pueblo fuera de la Ruta 7.') : des.length ? t(', con {0} pueblos fuera de la Ruta 7.', des.length) : '.');
  lista.querySelectorAll('.d-noche').forEach(x => x.remove());
  camas.forEach((a, i) => { const p = document.createElement('p'); p.className = 'd-noche'; p.innerHTML = '<b>' + t('Noche {0}', i + 1) + '</b> ' + t('Duermes en {0}', esc(a.n)); (a.el.classList.contains('casilla') ? a.el.querySelector('.cuerpo') : a.el.querySelector('.r-p') || a.el).append(p); });
  const w = $('#waPlan');
  const txt = t(VIAJE === 'moto' ? 'Hola, quiero hacer la Carretera Austral en moto: de {0} a {1} ({2}, a {3} km por día)' : 'Hola, quiero hacer la Carretera Austral en auto: de {0} a {1} ({2}, a {3} km por día)', v.a.n, v.b.n, enDias(km, dias), ritmo) + (des.length ? t(', pasando por {0}', y_(des)) : '') + '. ' + t('¿Me ayudan a armarlo?');
  if (w.href.startsWith('http')) w.href = w.href.split('?')[0] + '?text=' + encodeURIComponent(txt);
  fin.innerHTML = '<h2>' + t('Llegaste a {0}', esc(u.n)) + '</h2><p>' + t('Hiciste {0}.', enDias(km, dias)) + '</p>'
    + (des.length ? '<p>' + t('Saliste de la Ruta 7 para conocer {0}.', esc(y_(des))) + '</p>' : '<p>' + t('Te fuiste solo por la Ruta 7. Arriba puedes sumar los pueblos de los lados.') + '</p>')
    + '<a target="_blank" rel="noopener" href="' + esc(w.href) + '">' + t('Enviar este plan por WhatsApp') + '</a>' + (recortado ? '<button type="button" class="d-todo">' + t('Ver la ruta completa') + '</button>' : '');
};
let tAnt = '', dAnt = '', nAnt = -1;
rutaViva.alPintar = ({i, f, p, tr, anclas}) => {
  const s = acum[i] + (tr && f > 0 ? tr.D * f : 0); let k = 1; while (k < noches.length - 1 && noches[k] < s - .01) k++;
  const x = i === 0 && f <= 0 ? .24 : (s - noches[k-1]) / ((noches[k] - noches[k-1]) || 1), c = tono(x);
  if (c !== tAnt) { tAnt = c; luz.setStyle({fillColor:c}); pl.style.display = c === 'rgb(255,255,255)' ? 'none' : ''; }
  // Anochece desde el 74 % del día y aclara en el primer 10 % del siguiente
  const nn = Math.round(Math.max(0, Math.min(1, x > .5 ? (x - .74) / .08 : (.1 - x) / .08)) * 20) / 20; if (nn !== nAnt) { nAnt = nn; rutaViva.noche(nn); }
  const td = t('Día {0} de {1}', k, noches.length - 1); if (td !== dAnt) { dAnt = td; dia.textContent = td; }
  if (M) { M.c.setAttribute('cx', M.X(p[1])); M.c.setAttribute('cy', M.Y(p[0])); if (M.hasta !== i) { M.hasta = i; const l = TR.slice(0, i).flatMap(x => x.pts); M.h.setAttribute('d', l.length ? M.d(l) : ''); } }
};
new MutationObserver(() => { desvios(); recortar(); rotular(); }).observe(lista, {childList:true});
// El resumen también se reescribe solo, sin tocar la lista (datos que llegan tarde): se vuelve a contar con los desvíos
new MutationObserver(() => { const b = $('#resumen b'); if (b && !b.dataset.d) rutaViva.pronto(); }).observe($('#resumen'), {childList:true});
desvios(); recortar(); dispatchEvent(new Event('resize'));
})();
