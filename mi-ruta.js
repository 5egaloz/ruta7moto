/* Mi Ruta 7: la persona arma su viaje, ve cómo queda y lo comparte con sus amigos (no le llega a nadie más).
   Usa el plan que calcula ruta-d.js (rutaViva.plan). El link lleva la ruta: ?desde=&hasta=&ritmo=&rinde=&viaje=&sin=&via= */
(() => {
if (!window.rutaViva || !window.HTMLDialogElement) { document.getElementById('waPlan').style.display = 'none'; return; }   // sin mapa no hay ruta que mostrar
const $ = s => document.querySelector(s), slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-');
const d = document.createElement('dialog'); d.className = 'mr'; d.id = 'miRuta'; d.setAttribute('aria-labelledby', 'mrT');
d.innerHTML = '<button type="button" class="mr-x" aria-label="' + t('Cerrar') + '">×</button><div class="mr-in"><div class="mr-izq"><h2 id="mrT" tabindex="-1" autofocus></h2><p id="mrSub"></p>'
  + '<div class="mr-campos"><label>' + t('Desde') + '<select data-de="vDesde"></select></label><label>' + t('Hasta') + '<select data-de="vHasta"></select></label>'
  + '<label>' + t('Viajas en') + '<select data-de="vViaje"></select></label><label>' + t('Ritmo') + '<select data-de="vRitmo"></select></label>'
  + '<label style="grid-column:1/-1">' + t('Nombre para la imagen (opcional)') + '<input id="mrNombre" maxlength="28" autocomplete="off" placeholder="' + t('El tuyo o el de tu grupo') + '"></label></div>'
  + '<ol class="mr-dias"></ol><p class="mr-benc"></p></div>'
  + '<div class="mr-der"><canvas width="1080" height="1350" role="img"></canvas><div class="mr-acc"><button type="button" class="mr-si" data-a="compartir">' + t('Compartir con mis amigos') + '</button><a data-a="wa" target="_blank" rel="noopener">WhatsApp</a><button type="button" data-a="copiar">' + t('Copiar el link') + '</button><button type="button" data-a="bajar" style="grid-column:1/-1">' + t('Guardar la imagen') + '</button></div><p class="mr-ok" aria-live="polite"></p></div></div>';
document.body.append(d);
const cv = d.querySelector('canvas'), c = cv.getContext('2d'), nombre = $('#mrNombre'), ok = d.querySelector('.mr-ok'), sels = [...d.querySelectorAll('[data-de]')];
let recibida = false, foto = null, vez = 0;
const enDias = P => P.dias === 1 ? t('{0} km en 1 día', P.km) : t('{0} km en {1} días', P.km, P.dias);

/* ---------- el link con la ruta ---------- */
function link(){
  const P = rutaViva.plan, q = new URLSearchParams({desde:slug(vDesde.value), hasta:slug(vHasta.value), ritmo:vRitmo.value, rinde:vAut.value, viaje:VIAJE});
  if (P.sin.length) q.set('sin', P.sin.map(slug).join('.'));
  if (P.via !== 'aysen') q.set('via', P.via);
  if (LANG !== 'es') q.set('lang', LANG);
  return 'https://ruta7moto.cl/?' + q;
}
const texto = () => tv('Mi ruta por la Carretera Austral en moto: de {0} a {1}, {2}. Mírala, cámbiala o arma la tuya:', rutaViva.plan.a, rutaViva.plan.b, enDias(rutaViva.plan)) + ' ' + link();

/* ---------- la imagen ---------- */
const F = (peso, px, ancho) => { c.font = peso + ' ' + px + 'px "Bricolage Grotesque", system-ui, sans-serif'; try { c.fontStretch = ancho || 'condensed'; } catch {} };
const partirLineas = (s, w) => { const l = []; let a = ''; s.split(' ').forEach(p => { const x = a ? a + ' ' + p : p; if (a && c.measureText(x).width > w) { l.push(a); a = p; } else a = x; }); return l.concat(a); };
const cabe = (s, peso, px, w) => { F(peso, px); while (px > 20 && c.measureText(s).width > w) F(peso, --px); return px; };
const logo = new Image(); logo.src = 'compartir/icono-192.png';
const moto = new Image(); moto.src = 'compartir/moto.svg';
async function dibujar(){
  const P = rutaViva.plan, yo = ++vez; if (!P) return;
  foto = null;
  await Promise.all([document.fonts.load('800 60px "Bricolage Grotesque"'), document.fonts.load('60px "Gochi Hand"'), logo.decode(), moto.decode()].map(p => p.catch(() => {})));
  if (yo !== vez) return;
  const X = 70, AN = 500, linea = (pts, col, w) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
  c.fillStyle = '#141D18'; c.fillRect(0, 0, 1080, 1350); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  // Mapa: el camino elegido, con el resto de la Ruta 7 más apagado
  const caja = {x:640, y:80, w:360, h:1050}, todo = P.pts, la = todo.map(p => p[0]), lo = todo.map(p => p[1]), kx = Math.cos(45 * Math.PI / 180);
  const n = Math.max(...la), s = Math.min(...la), o = Math.min(...lo), e = Math.max(...lo), k = Math.min(caja.h / Math.max(n - s, .3), caja.w / Math.max((e - o) * kx, .2));
  const xy = p => [caja.x + caja.w / 2 + (p[1] - (o + e) / 2) * kx * k, caja.y + caja.h / 2 - (p[0] - (n + s) / 2) * k];
  c.save(); c.beginPath(); c.rect(590, 0, 490, 1190); c.clip();
  if (typeof RUTA_LINEA !== 'undefined' && RUTA_LINEA) linea(RUTA_LINEA.map(xy), '#34433A', 9);
  linea(todo.map(xy), '#F2C230', 11); c.restore();
  const punto = (p, r, f, txt) => { const [x, y] = xy(p); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = 5; c.strokeStyle = '#141D18'; c.stroke(); if (txt) { F(800, 26); c.fillStyle = '#141D18'; c.textAlign = 'center'; c.fillText(txt, x, y + 9); c.textAlign = 'left'; } };
  P.camas.forEach((x, i) => punto(x.p, 21, '#fff', String(i + 1)));
  punto(P.pA, 17, '#7FD08F'); punto(P.pB, 17, '#FF8A80');
  // Marca
  c.fillStyle = '#0B6B3A'; c.beginPath(); c.roundRect(X, 70, 372, 92, 12); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.roundRect(X + 7, 77, 358, 78, 8); c.stroke();
  if (logo.naturalWidth) c.drawImage(logo, X + 16, 84, 64, 64);
  F(800, 44, 'normal'); c.fillStyle = '#fff'; c.fillText('RUTA 7 MOTO', X + 92, 131, 262);
  // Quién y qué ruta
  let y = 250; const quien = nombre.value.trim();
  c.fillStyle = '#F2C230'; let pm = 60; do { c.font = pm + 'px "Gochi Hand", cursive'; } while (c.measureText(quien ? t('La ruta de {0}', quien) : t('Mi Ruta 7')).width > AN && --pm > 30);
  c.fillText(quien ? t('La ruta de {0}', quien) : t('Mi Ruta 7'), X, y); y += 84;
  c.fillStyle = '#fff'; F(800, 78);
  [P.a, (LANG === 'en' ? 'to ' : 'a ') + P.b].forEach(s => { F(800, 78); partirLineas(s, AN).forEach(l => { cabe(l, 800, 78, AN); c.fillText(l, X, y); y += 78; }); });
  y += 22; F(800, 62); c.fillStyle = '#F2C230'; c.fillText(P.km + ' km', X, y); const w = c.measureText(P.km + ' km').width;
  F(700, 42); c.fillStyle = '#fff'; c.fillText((P.dias === 1 ? t('1 día') : t('{0} días', P.dias)) + ' ' + tv('en moto'), X + w + 24, y, AN - w - 24); y += 62;
  // Noches: el número es el mismo del mapa
  if (P.camas.length) {
    const libre = 1130 - y - 40, dos = P.camas.length > 9, filas = dos ? Math.ceil(P.camas.length / 2) : P.camas.length, alto = Math.min(48, libre / filas), px = Math.min(34, alto * .74), col = dos ? AN / 2 : AN;
    F(600, 30); c.fillStyle = '#AEBBB2'; c.fillText(t('Noches en'), X, y); y += alto + 2;
    P.camas.forEach((x, i) => { const cx = X + Math.floor(i / filas) * col, cy = y + (i % filas) * alto; F(800, px); c.fillStyle = '#F2C230'; c.fillText(String(i + 1), cx, cy); F(600, px); c.fillStyle = '#fff'; c.fillText(x.n, cx + px * 1.5, cy, col - px * 1.5 - (dos ? 22 : 10)); }); y += filas * alto;
  }
  // Si queda espacio, la moto cargada parte sobre el pie
  const alto = Math.min(430, 1190 - y); if (VIAJE === 'moto' && moto.naturalWidth && alto > 190) c.drawImage(moto, X, 1194 - alto, alto * moto.naturalWidth / moto.naturalHeight, alto);
  // Pie
  c.fillStyle = '#0B6B3A'; c.fillRect(0, 1190, 1080, 160); c.fillStyle = '#fff';
  const pie = t('Arma la tuya en ruta7moto.cl'); cabe(pie, 800, 64, 940); c.fillText(pie, X, 1277);
  F(500, 22); c.fillStyle = '#CFE6D8'; c.fillText(t('Km aproximados. Camino: © OpenStreetMap'), X, 1322);
  cv.setAttribute('aria-label', t('Imagen de tu ruta: {0} a {1}, {2}', P.a, P.b, enDias(P)));
  cv.toBlob(b => { if (yo === vez && b) foto = new File([b], 'mi-ruta-7.png', {type:'image/png'}); }, 'image/png');
}

/* ---------- la ventana ---------- */
function pintar(){
  const P = rutaViva.plan; if (!P) return;
  sels.forEach(s => { const o = $('#' + s.dataset.de); if (s.options.length !== o.options.length) s.replaceChildren(...[...o.options].map(x => new Option(x.text, x.value))); s.value = o.value; });
  $('#mrT').textContent = recibida ? t('Te compartieron esta ruta') : t('Mi Ruta 7'); $('#mrSub').textContent = recibida ? t('Mírala, cámbiala a tu gusto y mándala de vuelta.') : t('Arma tu viaje, mira cómo queda y compártelo.');
  // Si la hoja no pudo armar justo lo que se eligió (Villa Ortega a Puerto Aysén), mejor no compartir nada
  const igual = vDesde.value === vHasta.value, mala = !igual && (P.a !== vDesde.value || P.b !== vHasta.value); d.querySelector('.mr-der').hidden = igual || mala;
  if (igual || mala) { d.querySelector('.mr-dias').innerHTML = ''; d.querySelector('.mr-benc').textContent = igual ? t('Elige un destino distinto del punto de partida.') : t('Esa combinación todavía no la podemos armar bien. Prueba saliendo o llegando a Coyhaique o Villa Mañihuales.'); return; }
  const puntos = [P.a, ...P.camas.map(x => x.n), P.b];
  d.querySelector('.mr-dias').innerHTML = P.tramos.map((km, i) => '<li><b>' + t('Día {0}', i + 1) + '</b><div>' + t('{0} a {1}', esc(puntos[i]), esc(puntos[i + 1])) + '</div><span>' + fmt(km) + ' km</span></li>').join('');
  // El mismo aviso de bencina de la barra, sin repetir los km y días
  const av = $('#resumen').cloneNode(true); if (av.querySelector('b')) av.querySelector('b').remove(); // El día más largo se avisa con los km de este plan, no con los de la barra
  const v = planViaje(), i = P.tramos.indexOf(Math.max(...P.tramos)); let txt = av.innerHTML;
  if (v.largo) { const x = document.createElement('i'); x.innerHTML = t('<span class="mal">Un día sale de {0} km</span> ({1} a {2}): no hay alojamiento en el camino.', v.largo.km, esc(v.largo.a.n), esc(v.largo.b.n)); txt = txt.replace(x.innerHTML, ''); }
  if (P.tramos[i] > v.ritmo + 5) txt += ' ' + t('<span class="mal">Ojo con el día {0}</span>: son {1} km, más que el ritmo que elegiste.', i + 1, fmt(P.tramos[i]));
  d.querySelector('.mr-benc').innerHTML = txt;
  d.querySelector('[data-a=wa]').href = 'https://wa.me/?text=' + encodeURIComponent(texto()); ok.textContent = '';
  dibujar();
}
function abrir(){ if (d.open || !rutaViva.plan) return; d.showModal(); pintar(); $('#mrT').focus({preventScroll:true}); contarVisita('mi-ruta/abrir', 'Mi Ruta 7: abrir'); }
rutaViva.alPlan = () => { if (d.open) pintar(); };
sels.forEach(s => s.addEventListener('change', () => { const o = $('#' + s.dataset.de); o.value = s.value; o.dispatchEvent(new Event('change', {bubbles:true})); setTimeout(() => { if (d.open) pintar(); }, 400); }));   // también cuando la hoja no alcanza a recalcular
let pausa = 0; nombre.addEventListener('input', () => { clearTimeout(pausa); pausa = setTimeout(dibujar, 250); });
d.querySelector('.mr-x').addEventListener('click', () => d.close()); d.addEventListener('click', e => { if (e.target === d) d.close(); });
// Al cerrar una ruta recibida queda anotado en el historial: recargar conserva la ruta, sin abrir la ventana otra vez
d.addEventListener('close', () => { if (recibida) history.replaceState({...history.state, mrVista:1}, ''); recibida = false; });
document.addEventListener('click', e => { if (e.target.closest('#waPlan,.mr-abrir')) { e.preventDefault(); abrir(); } });
const bajar = () => { if (!foto) return false; const a = document.createElement('a'); a.href = URL.createObjectURL(foto); a.download = foto.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; };
const copiar = async () => { try { await navigator.clipboard.writeText(link()); ok.textContent = t('Link copiado. Pégalo en tu grupo.'); } catch { ok.textContent = link(); } };
d.querySelector('.mr-acc').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; contarVisita('mi-ruta/' + a, 'Mi Ruta 7: ' + a);
  if (a === 'copiar') copiar();
  if (a === 'bajar') ok.textContent = bajar() ? t('Imagen guardada.') : t('La imagen todavía se está armando. Prueba de nuevo.');
  if (a === 'compartir') {
    const con = foto && navigator.canShare && navigator.canShare({files:[foto]}) ? {files:[foto], text:texto()} : {text:texto()};
    if (navigator.share) { try { await navigator.share(con); } catch (x) { if (x.name !== 'AbortError') copiar(); } }
    else copiar();
  }
});

/* ---------- abrir una ruta compartida ---------- */
const q = new URLSearchParams(location.search);
if (q.get('desde') && q.get('hasta')) (function aplicar(n){
  if (!CARGADO) { if (n < 100) setTimeout(aplicar, 150, n + 1); return; }
  const busca = (sel, s) => [...sel.options].find(o => slug(o.value) === s), a = busca(vDesde, q.get('desde')), b = busca(vHasta, q.get('hasta'));
  if (!a || !b || a.value === b.value) return;
  vDesde.value = a.value; vHasta.value = b.value;
  if ([...vRitmo.options].some(o => o.value === q.get('ritmo'))) vRitmo.value = q.get('ritmo');
  if (+q.get('rinde') > 0) vAut.value = q.get('rinde');
  repintar();
  // Se espera a que la hoja quede armada con la ruta nueva antes de sacar los desvíos y mostrarla
  setTimeout(() => { rutaViva.ajustar((q.get('sin') || '').split('.').filter(Boolean), q.get('via'), slug);
    if (history.state && history.state.mrVista) return;
    setTimeout(() => { recibida = true; abrir(); contarVisita('mi-ruta/recibida', 'Mi Ruta 7: abrió una compartida'); }, 350); }, 250);
})(0);
})();
