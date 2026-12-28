/* Clima sobre el vehículo: lo que mide una estación o un aeródromo a menos de 20 km y, donde no hay, el pronóstico de esta hora,
   dicho como "Pronóstico" (Fer, 26-12-2026; antes solo lo medido). Lo medido siempre manda.
   Datos: servidor/clima_vivo.py, cada 10 minutos en el servidor de Oracle. */
{
const NOMBRES = {T:'Tormenta', N:'Nieve', A:'Aguanieve', LF:'Lluvia fuerte', L:'Lluvia', LL:'Llovizna', B:'Niebla', C:'Nublado', P:'Algo nublado', D:'Despejado', S:'Sin lluvia'};
const CERCA = 20, VIGENTE = 100 * 6e4, FUENTE = 'https://ruta7.146-181-35-77.sslip.io/clima.json';   // km y ms que vale una medición
const VIENTO = 35;   // km/h desde los que se dibuja y se avisa
const NUBE = '<path d="M7 17h10a4 4 0 0 0 .6-7.950A6 6 0 0 0 6.200 10.100 3.500 3.500 0 0 0 7 17z"/>';
const DIB = {T:NUBE + '<path d="M12.500 13l-2.500 4h3.500l-2 4.500"/>', N:NUBE + '<path d="M8 20.500h.01M12 22h.01M16 20.500h.01" stroke-width="3"/>', LF:NUBE + '<path d="M8 19.500l-1 3M12 19.500l-1 3M16 19.500l-1 3"/>', B:'<path d="M4 9h16M6 13h12M4 17h16"/>', C:NUBE, P:'<circle cx="8" cy="8" r="3.500"/>' + NUBE, D:'<circle cx="12" cy="12" r="4.500"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>', V:'<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>'};
DIB.S = DIB.P; DIB.L = DIB.LL = DIB.A = DIB.LF;
let datos = null, ahora = null, clave = '', anim = 0, visto = true;

const lienzo = L.marker([PUEBLOS[0].lat, PUEBLOS[0].lng], {icon:L.divIcon({className:'cl-capa', iconSize:[0, 0], html:'<canvas aria-hidden="true"></canvas>'}), pane:(mapa.createPane('clima').style.zIndex = 690, mapa.getPane('clima').style.pointerEvents = 'none', 'clima'), interactive:false, keyboard:false}).addTo(mapa);
const cv = lienzo.getElement().firstChild, g = cv.getContext('2d'), rotulo = document.createElement('button');
rotulo.type = 'button'; rotulo.className = 'cl-rotulo'; document.querySelector('.rv-letrero').appendChild(rotulo);
const W = 92, dpr = Math.max(2, Math.min(3, devicePixelRatio || 1)); cv.width = cv.height = W * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);

// En el computador de pruebas se puede forzar: ?clima=T,8,20 (tipo, grados, viento, mm)
const forzado = location.hostname === 'localhost' && new URLSearchParams(location.search).get('clima');
function buscar(p){
  if (forzado) { const [c, gr = 8, v = 10, mm = 0, pr] = forzado.split(','); return {c, t:+gr, v:+v, dir:290, mm:+mm, k:c, pron:!!pr, hora:Date.now() / 1000}; }
  if (!datos) return null;
  const co = Math.cos(p[0] * Math.PI / 180);
  const cerca = (datos.medido || []).filter(q => Date.now() - q[6] * 1000 < VIGENTE).map(q => [Math.hypot((q[0] - p[0]) * 111.2, (q[1] - p[1]) * 111.2 * co), q]).filter(q => q[0] < CERCA).sort((a, b) => (b[1][8] != null) - (a[1][8] != null) || a[0] - b[0]).map(q => q[1]);
  // Un pueblo con dos estaciones: si una mide lluvia, llueve, aunque la más cercana marque seco. No vale si es más de 30 min anterior
  const a = cerca[0], r = a && !MOJA.includes(a[2]) && cerca.find(q => q[7] === a[7] && MOJA.includes(q[2]) && a[6] - q[6] <= 1800) || a;
  if (r) return {c:r[2], k:r[2], t:r[3], v:r[4], dir:r[5], mm:r[8] != null ? r[8] : MOJA.includes(r[2]) ? null : 0, hora:r[6], en:r[7]};
  // Sin medición: el punto de pronóstico más cercano, en la hora en curso
  let m = 25, q = null; ((datos.pron || {}).puntos || []).forEach(x => { const d = Math.hypot((x[0] - p[0]) * 111.2, (x[1] - p[1]) * 111.2 * co); if (d < m) { m = d; q = x; } });
  const h = q && q[2].find(x => x[0] * 1000 <= Date.now() && Date.now() < x[0] * 1000 + 36e5);
  return h ? {c:h[1], k:h[1], t:h[2], v:h[3], dir:h[4], mm:h[5], hora:h[0], pron:true} : null;
}
/* ---------- dibujo ----------
   Todo cabe dentro del disco del vehículo (centro 46,46): una nube chica con volumen apoyada en el borde
   y lo que cae, en dos planos de profundidad. El mapa queda limpio. */
let gotas = [], golpes = [], rayo = -1e4, prox = 0, ult = 0;
const azar = (a, b) => a + Math.random() * (b - a), MOJA = 'T LF L LL A N'.split(' '), TECHO = 26, PISO = 62, TAU = Math.PI * 2;
// Nubes pintadas una sola vez: cada bola lleva su luz arriba a la izquierda y su sombra abajo
const BOLAS = [[9, 14, 5], [15, 9.500, 6.500], [22.500, 8.500, 5.600], [28, 13.500, 5], [18.500, 14, 5.500], [13, 15, 4], [24, 15, 4]], TONOS = {
  T:['#B4C0CE', '#6E7E92', '#364355'], LF:['#E3EAF1', '#A3B2C2', '#64778D'], L:['#F6F9FC', '#C6D2DE', '#8497AB'],
  A:['#F6F9FC', '#C6D2DE', '#8497AB'], LL:['#FFFFFF', '#DEE7EF', '#A3B5C7'], N:['#FFFFFF', '#E3EBF3', '#A9BBCE'], luz:['#FFFFFF', '#FFF3C4', '#C9B98C']}, hechas = {};
function nube(k, noche){
  const id = k + noche; if (hechas[id]) return hechas[id];
  const E = 4, [luz, medio, sombra] = TONOS[k], c = document.createElement('canvas'), q = c.getContext('2d'); c.width = 38 * E; c.height = 26 * E; q.scale(E, E); q.translate(0, 1);
  BOLAS.forEach(([x, y, r]) => { q.fillStyle = medio; q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill(); });
  q.globalCompositeOperation = 'source-atop';
  BOLAS.forEach(([x, y, r]) => { const d = q.createRadialGradient(x - r * .35, y - r * .5, 0, x, y, r * 1.150); d.addColorStop(0, luz); d.addColorStop(.55, medio + 'CC'); d.addColorStop(1, medio + '00'); q.fillStyle = d; q.fillRect(x - r * 1.200, y - r * 1.200, r * 2.400, r * 2.400); });
  const p = q.createLinearGradient(0, 8, 0, 19.500); p.addColorStop(0, sombra + '00'); p.addColorStop(1, sombra); q.fillStyle = p; q.fillRect(0, 0, 38, 26);
  if (noche && k !== 'luz') { q.fillStyle = 'rgba(16,28,62,.3)'; q.fillRect(0, 0, 38, 26); }
  // Copia final con una sombra suave que la despega del mapa
  const f = document.createElement('canvas'), h = f.getContext('2d'); f.width = c.width; f.height = c.height; h.shadowColor = 'rgba(12,22,38,.5)'; h.shadowBlur = 2.500 * E; h.shadowOffsetY = 1 * E; h.drawImage(c, 0, 0);
  return hechas[id] = f;
}
function preparar(){
  const n = {T:12, LF:15, L:10, LL:7, A:11, N:10}[ahora.c] || 0; golpes = [];
  gotas = Array.from({length:n}, (_, i) => ({x:34 + 24 * ((i * .618) % 1), y:azar(TECHO, PISO), z:i % 3 ? 1 : .55, s:azar(0, TAU)}));
  if (ahora.v >= VIENTO) gotas.push(...[36, 46, 57].map((y, i) => ({v:1, x:azar(10, 80), y, z:1 - i * .15, l:26 - i * 4})));
  if (ahora.c === 'B') gotas.push(...[42, 50, 58, 64].map((y, i) => ({b:1, y, s:i * 1.700, l:24 - i * 2})));
}
function cuadro(t){
  anim = 0; if (!ahora || !gotas.length || !visto || document.hidden) return;
  anim = requestAnimationFrame(cuadro); if (t - ult < 30) return; const dt = Math.min(.06, (t - ult) / 1000) * (quieto ? .6 : 1); ult = t;
  g.clearRect(0, 0, W, W); g.lineCap = g.lineJoin = 'round';
  const c = ahora.c, deNoche = parseFloat(mapa.getContainer().style.getPropertyValue('--noche') || 0) > .45, agua = deNoche ? '196,226,255' : '14,72,146';
  // Hacia dónde empuja el viento en la pantalla: el este queda a la derecha
  const lado = Math.sin((ahora.dir + 180) * Math.PI / 180) >= 0 ? 1 : -1, inc = lado * Math.min(.45, ahora.v / 100);
  g.save(); g.beginPath(); g.arc(46, 46, 22.500, 0, TAU); g.clip();   // lo que cae no se sale del disco
  gotas.forEach(o => {
    if (o.v) return;
    if (o.b) { const x = 46 + Math.sin(t / 1900 + o.s) * 7, a = .6 + .2 * Math.sin(t / 1300 + o.s * 2); g.save(); g.translate(x, o.y); g.scale(1, .2); const d = g.createRadialGradient(0, 0, 0, 0, 0, o.l); d.addColorStop(0, 'rgba(244,248,250,' + a + ')'); d.addColorStop(.6, 'rgba(236,242,246,' + a * .6 + ')'); d.addColorStop(1, 'rgba(236,242,246,0)'); g.fillStyle = d; g.fillRect(-o.l, -o.l, o.l * 2, o.l * 2); g.restore(); return; }
    const copo = c === 'N' || c === 'A' && o.s > 4, piso = PISO - (1 - o.z) * 7;
    o.y += (copo ? 12 : c === 'LL' ? 42 : 78) * (.5 + o.z * .5) * dt;
    if (o.y > piso) { if (!copo && c !== 'LL') golpes.push({x:o.x + (piso - TECHO) * inc * .6, y:piso, t, z:o.z}); o.y = TECHO - azar(0, 5); o.x = azar(33, 59); }
    const x = o.x + (o.y - TECHO) * inc * .6 + (copo ? Math.sin(t / 700 + o.s) * 2.200 : 0), ve = Math.max(0, Math.min(1, (o.y - TECHO) / 5, copo ? (piso - o.y) / 7 : 1)) * (.4 + o.z * .6);
    if (copo) { const r = 1.700 * o.z; g.fillStyle = deNoche ? 'rgba(255,255,255,' + ve * .3 + ')' : 'rgba(24,60,110,' + ve * .4 + ')'; g.beginPath(); g.arc(x, o.y, r + .8, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,' + ve + ')'; g.beginPath(); g.arc(x, o.y, r, 0, TAU); g.fill(); return; }
    const l = (c === 'LL' ? 4 : 8) * o.z, x0 = x - inc * l * .6, d = g.createLinearGradient(x0, o.y - l, x, o.y); d.addColorStop(0, 'rgba(' + agua + ',0)'); d.addColorStop(1, 'rgba(' + agua + ',' + ve + ')');
    g.strokeStyle = d; g.lineWidth = .7 + o.z * .6; g.beginPath(); g.moveTo(x0, o.y - l); g.lineTo(x, o.y); g.stroke();
  });
  // Salpicadura: un anillo que se abre donde cae la gota
  golpes = golpes.filter(o => t - o.t < 300);
  golpes.forEach(o => { const k = (t - o.t) / 300; g.strokeStyle = 'rgba(' + agua + ',' + .7 * (1 - k) * o.z + ')'; g.lineWidth = .8; g.beginPath(); g.ellipse(o.x, o.y, .6 + 3 * k * o.z, .3 + 1.100 * k * o.z, 0, 0, TAU); g.stroke(); });
  g.restore();
  // Viento: hebras que ondulan y se desvanecen por la cola
  gotas.forEach(o => { if (!o.v) return;
    o.x += lado * dt * (26 + ahora.v * .7) * o.z; if (lado > 0 ? o.x > W + o.l : o.x < -o.l) { o.x = lado > 0 ? 0 : W; o.y += azar(-2, 2); o.y = Math.max(33, Math.min(60, o.y)); }
    for (let i = 0; i < 12; i++) { const x1 = o.x - lado * o.l * i / 12, x2 = o.x - lado * o.l * (i + 1) / 12, y = x => o.y + Math.sin(x / 9 + o.l) * 1.800, borde = Math.max(0, Math.min(1, Math.min(x1, W - x1) / 20)); g.strokeStyle = 'rgba(' + (deNoche ? '255,255,255' : '30,48,74') + ',' + .8 * (1 - i / 12) * borde * o.z + ')'; g.lineWidth = 1.500 * (1 - i / 16); g.beginPath(); g.moveTo(x1, y(x1)); g.lineTo(x2, y(x2)); g.stroke(); } });
  if (!MOJA.includes(c)) return;
  // Rayo: doble destello que enciende la nube por dentro; con las animaciones apagadas en el sistema queda fijo y tenue
  let f = 0; if (c === 'T') { if (t > prox) { rayo = t; prox = t + azar(2800, 5600); } const k = t - rayo; f = quieto ? .45 : k < 90 ? 1 : k < 150 ? .25 : k < 420 ? 1 - (k - 150) / 270 : 0;
    if (f > .05) { g.save(); g.globalAlpha = quieto ? .95 : Math.min(1, f * 1.300); g.shadowColor = '#FFC93A'; g.shadowBlur = 5 * dpr; g.fillStyle = deNoche ? '#FFF3B8' : '#FFFDF0'; g.beginPath(); [[49.500, 25], [43.500, 35], [47, 34.500], [43, 45], [51.500, 32.500], [48, 33], [52, 25]].forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill(); if (!deNoche) { g.shadowBlur = 0; g.strokeStyle = '#8A5A00'; g.lineWidth = .6; g.stroke(); } g.restore(); } }
  const nx = 27.500 + Math.sin(t / 1700) * .9, ny = 8 + Math.sin(t / 1150) * .5;
  g.drawImage(nube(c, deNoche), nx, ny, 38, 26);
  if (f) { g.globalAlpha = f * .8; g.drawImage(nube('luz', deNoche), nx, ny, 38, 26); g.globalAlpha = 1; }
}
const mover = () => { if (!anim && ahora && gotas.length) anim = requestAnimationFrame(cuadro); };
const dato = document.createElement('div'); dato.className = 'cl-dato'; dato.setAttribute('role', 'status'); lienzo.getElement().append(dato);
let reloj = 0; const ver = (si, ms) => { clearTimeout(reloj); dato.classList.toggle('ve', si && !!ahora); if (si && ms) reloj = setTimeout(ver, ms, false); };
// Se mide la distancia en vez de tapar el mapa: los pines que quedan debajo de la moto siguen respondiendo al clic
const encima = e => { if (e.target.closest('.cl-rotulo')) return true; const r = cv.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - W / 2, e.clientY - r.top - 38) < 35; };
const caja = mapa.getContainer().parentElement;
caja.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const si = encima(e); if (si !== dato.classList.contains('ve')) ver(si); } });
caja.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ver(false); });
document.addEventListener('click', e => { if (e.pointerType === 'mouse' || !e.target.closest) return; const si = caja.contains(e.target) && encima(e) && !e.target.closest('.rv-auto.mar'); ver(si && !dato.classList.contains('ve'), 5000); }, true);
rotulo.addEventListener('focus', () => { if (rotulo.matches(':focus-visible')) ver(true); }); rotulo.addEventListener('blur', () => ver(false));
// Hora de la ruta, no la del que mira desde otro país
const hora = s => new Date(s * 1000).toLocaleTimeString('es-CL', {hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'America/Punta_Arenas'});
rutaViva.clima = p => {
  lienzo.setLatLng(p); const n = buscar(p), k = n ? [n.c, n.k, n.t, n.v, n.mm, n.hora, n.pron].join() : 'nada' + !!datos;
  if (k === clave) return; clave = k; const antes = ahora; ahora = n;
  rotulo.hidden = !n && !datos; rotulo.classList.toggle('sin', !n); rotulo.classList.toggle('largo', !!n && (n.k === 'S' || !!n.pron)); if (!n) { rotulo.textContent = t('Sin estación cerca'); gotas = []; g.clearRect(0, 0, W, W); ver(false); return; }
  const vto = n.v >= VIENTO, tex = vto && 'DPCS'.includes(n.k) ? t('Viento {0} km/h', n.v) : n.k === 'S' && n.hora ? t('Sin lluvia a las {0}', hora(n.hora)) : t(NOMBRES[n.k]);
  const cual = n.pron ? t('Pronóstico: {0}', tex.charAt(0).toLowerCase() + tex.slice(1)) : tex;
  rotulo.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (vto && 'DPCS'.includes(n.k) ? DIB.V : DIB[n.k]) + '</svg>' + cual + ', ' + n.t + '°';
  // Detalle corto: aparece al pasar el cursor por la moto o por el letrero del clima (o al tocarlos)
  const cae = n.k === 'N' ? 'Nieve' : n.k === 'A' ? 'Aguanieve' : 'Lluvia', mm = n.mm ? n.mm.toLocaleString(document.documentElement.lang || 'es', {maximumFractionDigits:1}) : MOJA.includes(n.k) ? '<' + (.1).toLocaleString(document.documentElement.lang || 'es') : '';
  dato.innerHTML = '<span>' + t('Viento') + ' <b>' + n.v + ' km/h</b></span>' + (n.mm == null ? '' : '<span>' + (mm ? t(cae) + ' <b>' + mm.replace('<', '&lt;') + ' mm/h</b>' : t('Sin lluvia')) + '</span>') + '<small>' + (n.pron ? t('Pronóstico para las {0}. No hay estación cerca', hora(n.hora)) : t('Medido {0} en {1}', hora(n.hora), n.en)) + '</small>';
  if (!antes || antes.c !== n.c || (antes.v >= VIENTO) !== vto) { preparar(); if (!gotas.length) g.clearRect(0, 0, W, W); }
  mover();
};
new IntersectionObserver(e => { visto = e[0].isIntersecting; mover(); }).observe(mapa.getContainer());
document.addEventListener('visibilitychange', mover);
rotulo.hidden = true;
// Se vuelve a pedir cada 10 minutos mientras la página está a la vista; si falla, queda lo que había
const traerClima = () => fetch(FUENTE, {cache:'no-cache'}).then(r => r.ok ? r.json() : null).then(d => { if (!d) return; datos = d; clave = ''; rutaViva.pedir(); }).catch(() => {});
traerClima(); setInterval(() => { if (!document.hidden) traerClima(); }, 6e5);
}
