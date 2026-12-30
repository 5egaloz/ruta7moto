/* Mi Ruta 7: la persona arma su viaje, ve cómo queda y lo comparte con sus amigos (no le llega a nadie más).
   Usa el plan que calcula ruta-d.js (rutaViva.plan). El link lleva la ruta: ?desde=&hasta=&ritmo=&rinde=&viaje=&sin=&via= */
(() => {
if (!window.rutaViva || !window.HTMLDialogElement) { document.getElementById('waPlan').style.display = 'none'; return; }   // sin mapa no hay ruta que mostrar
const $ = s => document.querySelector(s), slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-');
const BOTONES = '<div class="mr-acc"><button type="button" class="mr-si" data-a="compartir">' + t('Compartir con mis amigos') + '</button><a data-a="wa" target="_blank" rel="noopener">WhatsApp</a><button type="button" data-a="copiar">' + t('Copiar el link') + '</button><button type="button" data-a="bajar" style="grid-column:1/-1">' + t('Guardar la imagen') + '</button></div><p class="mr-ok" aria-live="polite"></p>';
// Los mismos botones para las dos imágenes: compartir (con la imagen, si el teléfono deja), WhatsApp, copiar el link y guardar
function acciones(dl, o){
  const ok = dl.querySelector('.mr-ok');
  const bajar = () => { const f = o.foto(); if (!f) return false; const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; };
  const copiar = async () => { try { await navigator.clipboard.writeText(o.link()); ok.textContent = t('Link copiado. Pégalo en tu grupo.'); } catch { ok.textContent = o.link(); } };
  dl.querySelector('.mr-acc').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; contarVisita(o.evento + '/' + a, o.titulo + ': ' + a);
    if (a === 'copiar') copiar();
    if (a === 'bajar') ok.textContent = bajar() ? t('Imagen guardada.') : t('La imagen todavía se está armando. Prueba de nuevo.');
    if (a === 'compartir') {
      const f = o.foto(), con = f && navigator.canShare && navigator.canShare({files:[f]}) ? {files:[f], text:o.texto()} : {text:o.texto()};
      if (navigator.share) { try { await navigator.share(con); } catch (x) { if (x.name !== 'AbortError') copiar(); } }
      else copiar();
    }
  });
}
const d = document.createElement('dialog'); d.className = 'mr'; d.id = 'miRuta'; d.setAttribute('aria-labelledby', 'mrT');
d.innerHTML = '<button type="button" class="mr-x" aria-label="' + t('Cerrar') + '">×</button><div class="mr-in"><div class="mr-izq"><h2 id="mrT" tabindex="-1" autofocus></h2><p id="mrSub"></p>'
  + '<div class="mr-campos"><label>' + t('Desde') + '<select data-de="vDesde"></select></label><label>' + t('Hasta') + '<select data-de="vHasta"></select></label>'
  + '<label>' + t('Viajas en') + '<select data-de="vViaje"></select></label><label>' + t('Ritmo') + '<select data-de="vRitmo"></select></label>'
  + '<label style="grid-column:1/-1">' + t('Nombre para la imagen (opcional)') + '<input id="mrNombre" maxlength="28" autocomplete="off" placeholder="' + t('El tuyo o el de tu grupo') + '"></label></div>'
  + '<ol class="mr-dias"></ol><p class="mr-benc"></p></div>'
  + '<div class="mr-der"><canvas width="1080" height="1350" role="img"></canvas>' + BOTONES + '</div></div>';
document.body.append(d);
const cv = d.querySelector('canvas'), c = cv.getContext('2d'), nombre = $('#mrNombre'), ok = d.querySelector('.mr-ok'), sels = [...d.querySelectorAll('[data-de]')];
let recibida = false, foto = null, vez = 0;
const enDias = P => P.dias === 1 ? t('{0} km en 1 día', P.km) : t('{0} km en {1} días', P.km, P.dias);

/* ---------- el link con la ruta ---------- */
function link(){
  // La dirección lleva la ruta en el camino (/r/a-a-b/250/) para que WhatsApp muestre su mapa. Con los km solo si el plan va sin cambios:
  // esas páginas las arma scripts/paginas-ruta.py
  const P = rutaViva.plan, q = new URLSearchParams({rinde:vAut.value, viaje:VIAJE}), propia = P.sin.length || P.via !== 'aysen';
  if (propia) q.set('ritmo', vRitmo.value);
  if (P.sin.length) q.set('sin', P.sin.map(slug).join('.'));
  if (P.via !== 'aysen') q.set('via', P.via);
  if (LANG !== 'es') q.set('lang', LANG);
  return 'https://ruta7moto.cl/r/' + slug(vDesde.value) + '-a-' + slug(vHasta.value) + '/' + (propia ? '' : vRitmo.value + '/') + '?' + q;
}
const texto = () => tv('Mi ruta por la Carretera Austral en moto: de {0} a {1}, {2}. Mírala, cámbiala o arma la tuya:', rutaViva.plan.a, rutaViva.plan.b, enDias(rutaViva.plan)) + ' ' + link();

/* ---------- la imagen ---------- */
const F = (peso, px, ancho) => { c.font = peso + ' ' + px + 'px "Bricolage Grotesque", system-ui, sans-serif'; try { c.fontStretch = ancho || 'condensed'; } catch {} };
const cabe = (s, peso, px, w) => { F(peso, px); while (px > 20 && c.measureText(s).width > w) F(peso, --px); return px; };
// La foto del afiche; se baja solo al abrir una de las dos ventanas
const motos = new Image(), verFoto = () => { if (!motos.src) motos.src = 'compartir/motos-castillo.jpg'; };
async function dibujar(){
  const P = rutaViva.plan, yo = ++vez; if (!P) return;
  foto = null;
  await Promise.all([document.fonts.load('800 60px "Bricolage Grotesque"'), motos.decode()].map(p => p.catch(() => {})));
  if (yo !== vez) return;
  const X = 70, AN = 650, negro = '#1B1D1F', verde = '#0B6B3A', linea = (pts, col, w) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
  // Igual que el afiche: arriba la foto de las motos en Cerro Castillo (ya trae el logo), abajo blanco con letras negras
  c.fillStyle = '#fff'; c.fillRect(0, 0, 1080, 1350); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  if (motos.naturalWidth) c.drawImage(motos, 0, 0, 1080, 1080 * motos.naturalHeight / motos.naturalWidth);
  // Mapa: el camino elegido, con el resto de la Ruta 7 más apagado
  const caja = {x:790, y:615, w:220, h:580}, todo = P.pts, la = todo.map(p => p[0]), lo = todo.map(p => p[1]), kx = Math.cos(45 * Math.PI / 180);
  const n = Math.max(...la), s = Math.min(...la), o = Math.min(...lo), e = Math.max(...lo), k = Math.min(caja.h / Math.max(n - s, .3), caja.w / Math.max((e - o) * kx, .2));
  const xy = p => [caja.x + caja.w / 2 + (p[1] - (o + e) / 2) * kx * k, caja.y + caja.h / 2 - (p[0] - (n + s) / 2) * k];
  c.save(); c.beginPath(); c.rect(745, 582, 335, 643); c.clip();
  if (typeof RUTA_LINEA !== 'undefined' && RUTA_LINEA) linea(RUTA_LINEA.map(xy), '#D3D7D9', 6);
  linea(todo.map(xy), verde, 9); c.restore();
  const punto = (p, r, f, borde, txt) => { const [x, y] = xy(p); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = 3; c.strokeStyle = borde; c.stroke(); if (txt) { F(800, 21); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(txt, x, y + 7); c.textAlign = 'left'; } };
  punto(P.pA, 11, '#fff', negro); punto(P.pB, 13, '#F2C230', negro);
  P.camas.forEach((x, i) => punto(x.p, 16, negro, '#fff', String(i + 1)));
  // Quién y qué ruta
  const quien = nombre.value.trim(), dice = quien ? t('La ruta de {0}', quien) : t('Mi Ruta 7'); let y = 642;
  c.fillStyle = '#5D6468'; cabe(dice, 700, 40, AN); c.fillText(dice, X, y); y += 68; c.fillStyle = negro;
  [P.a, (LANG === 'en' ? 'to ' : 'a ') + P.b].forEach(s => { cabe(s, 800, 68, AN); c.fillText(s, X, y); y += 68; });
  y += 10; F(800, 66); c.fillStyle = verde; c.fillText(P.km + ' km', X, y); const w = c.measureText(P.km + ' km').width;
  F(700, 42); c.fillStyle = negro; c.fillText((P.dias === 1 ? t('1 día') : t('{0} días', P.dias)) + ' ' + tv('en moto'), X + w + 24, y, AN - w - 24);
  // Noches: el número es el mismo del mapa
  if (P.camas.length) {
    y += 30; c.fillStyle = '#C9CDCF'; c.fillRect(X, y, 610, 2); y += 42; F(700, 30); c.fillStyle = '#5D6468'; c.fillText(t('Noches en'), X, y);
    const dos = P.camas.length > 5, filas = dos ? Math.ceil(P.camas.length / 2) : P.camas.length, alto = Math.min(44, (1200 - y) / filas), px = Math.min(33, alto * .76), col = dos ? 325 : AN; y += alto;
    P.camas.forEach((x, i) => { const cx = X + Math.floor(i / filas) * col, cy = y + (i % filas) * alto; F(800, px); c.fillStyle = verde; c.fillText(String(i + 1), cx, cy); F(700, px); c.fillStyle = negro; c.fillText(x.n, cx + px * 1.4, cy, col - px * 1.4 - 14); });
  }
  // Pie
  c.fillStyle = verde; c.fillRect(0, 1225, 1080, 125); c.fillStyle = '#fff';
  const pie = t('Arma la tuya en ruta7moto.cl'); cabe(pie, 800, 56, 940); c.fillText(pie, X, 1294);
  F(500, 20); c.fillStyle = '#CFE6D8'; c.fillText(t('Km aproximados. Camino: © OpenStreetMap'), X, 1330);
  cv.setAttribute('aria-label', t('Imagen de tu ruta: {0} a {1}, {2}', P.a, P.b, enDias(P)));
  cv.toBlob(b => { if (yo === vez && b) foto = new File([b], 'mi-ruta-7.jpg', {type:'image/jpeg'}); }, 'image/jpeg', .9);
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
function abrir(){ if (d.open || !rutaViva.plan) return; verFoto(); d.showModal(); pintar(); $('#mrT').focus({preventScroll:true}); contarVisita('mi-ruta/abrir', 'Mi Ruta 7: abrir'); }
rutaViva.alPlan = () => { if (d.open) pintar(); };
sels.forEach(s => s.addEventListener('change', () => { const o = $('#' + s.dataset.de); o.value = s.value; o.dispatchEvent(new Event('change', {bubbles:true})); setTimeout(() => { if (d.open) pintar(); }, 400); }));   // también cuando la hoja no alcanza a recalcular
let pausa = 0; nombre.addEventListener('input', () => { clearTimeout(pausa); pausa = setTimeout(dibujar, 250); });
d.querySelector('.mr-x').addEventListener('click', () => d.close()); d.addEventListener('click', e => { if (e.target === d) d.close(); });
// Al cerrar una ruta recibida queda anotado en el historial: recargar conserva la ruta, sin abrir la ventana otra vez
const anotar = (k, x) => { const ya = () => history.replaceState({...history.state, [x]:1}, ''); (history.state || {})[k] ? addEventListener('popstate', ya, {once:true}) : ya(); };
d.addEventListener('close', () => { if (recibida) anotar('mr', 'mrVista'); recibida = false; }); conAtras(d, 'mr');
document.addEventListener('click', e => { if (e.target.closest('#waPlan,.mr-abrir')) { e.preventDefault(); abrir(); } });
acciones(d, {evento:'mi-ruta', titulo:'Mi Ruta 7', foto:() => foto, texto, link});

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

/* ---------- Yo hice la Ruta 7: marcas los pueblos que conoces y sale tu porcentaje ---------- */
const y7 = document.createElement('dialog'); y7.className = 'mr mr-yo'; y7.id = 'yoRuta'; y7.setAttribute('aria-labelledby', 'yoT');
y7.innerHTML = '<button type="button" class="mr-x" aria-label="' + t('Cerrar') + '">×</button><div class="mr-in"><div class="mr-izq"><h2 id="yoT" tabindex="-1" autofocus></h2><p id="yoSub"></p><div class="yo-pueblos"></div>'
  + '<div class="mr-campos"><label style="grid-column:1/-1">' + t('Nombre para la imagen (opcional)') + '<input id="yoNombre" maxlength="28" autocomplete="off" placeholder="' + t('El tuyo o el de tu grupo') + '"></label></div></div>'
  + '<div class="mr-der"><canvas width="1080" height="1350" role="img"></canvas>' + BOTONES + '</div><p class="yo-nada">' + t('Marca tu primer pueblo y aquí aparece tu imagen.') + '</p></div><button type="button" class="yo-ver" hidden>' + t('Ver mi imagen y compartir') + '</button>';
y7.querySelector('.mr-acc').prepend(y7.querySelector('[data-a=wa]')); y7.querySelector('[data-a=wa]').className = 'mr-si yo-wa'; y7.querySelector('[data-a=wa]').textContent = t('Enviar por WhatsApp'); y7.querySelector('[data-a=compartir]').className = ''; y7.querySelector('[data-a=compartir]').textContent = t('Compartir la imagen');
document.body.append(y7);
const MAS_PUEBLOS = [
  ['Caleta La Arena', [['Caleta Puelche', -41.7422, -72.6499], ['Contao', -41.8025, -72.7187]]],
  ['Chaitén', [['El Amarillo', -43.0109, -72.488], ['Puerto Cárdenas', -43.1754, -72.4302]]],
  ['La Junta', [['Puerto Raúl Marín Balmaceda', -43.7771, -72.9521], ['Lago Verde', -44.2402, -71.8493]]],
  ['Villa Amengual', [['Villa La Tapera', -44.6478, -71.672]]],
  ['Villa Mañihuales', [['Villa Ñirehuao', -45.2689, -71.7181]]],
  ['Puerto Aysén', [['Puerto Chacabuco', -45.4628, -72.8182]]],
  ['Coyhaique', [['Valle Simpson', -45.7133, -72.0798], ['Villa El Blanco', -45.8106, -71.9203], ['Balmaceda', -45.9096, -71.6973]]],
  ['Bahía Murta', [['Puerto Sánchez', -46.5913, -72.5794]]],
  ['Puerto Guadal', [['Mallín Grande', -46.7273, -72.4648], ['Fachinal', -46.5473, -72.2245]]],
];
let pueblos = [], fotoYo = null, vezYo = 0, retado = 0;
const conozco = new Set((() => { try { return JSON.parse(localStorage.getItem('ruta7-conozco')) || []; } catch { return []; } })());
const cuantos = () => pueblos.filter(p => conozco.has(p.n)).length, pct = () => Math.round(cuantos() * 100 / pueblos.length);
const linkYo = () => 'https://ruta7moto.cl/yo/' + cuantos() + '/' + (LANG !== 'es' ? '?lang=' + LANG : '');
const textoYo = () => (cuantos() === pueblos.length ? t('Conozco todos los pueblos de la Ruta 7. ¿Y tú, cuántos?') : t('Conozco {0} de los {1} pueblos de la Ruta 7. ¿Y tú, cuántos?', cuantos(), pueblos.length)) + ' ' + linkYo();
async function dibujarYo(){
  const yo = ++vezYo, cv = y7.querySelector('canvas'), c = cv.getContext('2d'), N = cuantos(), T = pueblos.length; fotoYo = null;
  await Promise.all([document.fonts.load('800 60px "Bricolage Grotesque"'), motos.decode()].map(p => p.catch(() => {})));
  if (yo !== vezYo) return;
  const G = (peso, px, ancho) => { c.font = peso + ' ' + px + 'px "Bricolage Grotesque", system-ui, sans-serif'; try { c.fontStretch = ancho || 'condensed'; } catch {} };
  const X = 70, AN = 640, negro = '#1B1D1F', verde = '#0B6B3A'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillRect(0, 0, 1080, 1350);
  // Igual que el afiche: arriba la foto de las motos en Cerro Castillo (ya trae el logo), abajo blanco con letras negras
  if (motos.naturalWidth) c.drawImage(motos, 0, 0, 1080, 1080 * motos.naturalHeight / motos.naturalWidth);
  // Mapa: la Ruta 7 completa con sus desvíos; en verde, los pueblos que conoce
  const lineas = [RUTA_LINEA, ...RAMALES.filter(r => esPrincipal(r)).map(r => r.linea)], la = RUTA_LINEA.map(p => p[0]), lo = lineas.flat().map(p => p[1]), n = Math.max(...la), s = Math.min(...la), o = Math.min(...lo), e = Math.max(...lo), kx = Math.cos(45 * Math.PI / 180), k = 570 / (n - s);
  const xy = p => [890 + (p[1] - (o + e) / 2) * kx * k, 622 + (n - p[0]) * k];
  lineas.forEach(l => { c.beginPath(); l.forEach((p, i) => { const [x, y] = xy(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = '#A9AFB2'; c.lineWidth = 6; c.lineJoin = c.lineCap = 'round'; c.stroke(); });
  pueblos.slice().sort((a, b) => conozco.has(a.n) - conozco.has(b.n)).forEach(p => { const [x, y] = xy([p.lat, p.lng]), si = conozco.has(p.n); c.beginPath(); c.arc(x, y, si ? 11 : 7, 0, 7); c.fillStyle = si ? verde : '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = si ? '#fff' : '#7C8488'; c.stroke(); });
  const quien = $('#yoNombre').value.trim(), dice = quien ? quien + ' ' + (N === T ? t('hizo la Ruta 7') : t('conoce')) : N === T ? t('Yo hice la Ruta 7') : t('Yo conozco');
  let y = 668, px = 58; c.fillStyle = negro; do G(800, px); while (c.measureText(dice).width > AN && --px > 28); c.fillText(dice, X, y);
  y += 180; G(800, 215); c.fillStyle = verde; c.fillText(pct() + '%', X - 6, y, AN);
  y += 60; G(800, 46); c.fillStyle = negro; c.fillText(t('de los pueblos de la Ruta 7'), X, y, AN); y += 48; G(600, 36); c.fillStyle = '#5D6468'; c.fillText(t('{0} de {1}, desvíos incluidos', N, T), X, y, AN);
  const falta = pueblos.filter(p => !conozco.has(p.n)).map(p => p.n);
  if (falta.length) { y += 34; c.fillStyle = '#C9CDCF'; c.fillRect(X, y, 600, 2); y += 46; G(700, 32); c.fillStyle = '#5D6468'; c.fillText(falta.length > 5 ? t('Me faltan {0}, entre ellos', falta.length) : t('Me falta'), X, y); G(700, 34); c.fillStyle = negro;
    // Los que faltan, repartidos de norte a sur y no solo los primeros, en dos columnas
    (falta.length > 5 ? [0, 1, 2, 3].map(i => falta[Math.round(i * (falta.length - 1) / 3)]) : falta).forEach((f, i) => { if (i % 2 === 0) y += 44; c.fillText(f, X + (i % 2) * 325, y, 310); }); }
  c.fillStyle = verde; c.fillRect(0, 1225, 1080, 125); c.fillStyle = '#fff'; const pie = t('¿Y tú? Márcalos en ruta7moto.cl'); px = 56; do G(800, px); while (c.measureText(pie).width > 940 && --px > 30); c.fillText(pie, X, 1294);
  G(500, 20); c.fillStyle = '#CFE6D8'; c.fillText(t('Camino: © OpenStreetMap'), X, 1330);
  cv.setAttribute('aria-label', t('Conozco {0} de los {1} pueblos de la Ruta 7. ¿Y tú, cuántos?', N, T));
  cv.toBlob(b => { if (yo === vezYo && b) fotoYo = new File([b], 'yo-ruta-7.jpg', {type:'image/jpeg'}); }, 'image/jpeg', .9);
}
function pintarYo(){
  const N = cuantos(), T = pueblos.length;
  $('#yoT').textContent = retado ? t('Tu amigo conoce {0} de {1}. ¿Y tú?', retado, T) : t('¿Cuánto conoces de la Ruta 7?');
  $('#yoSub').textContent = N ? t('Llevas {0} de {1}: el {2}%.', N, T, pct()) : t('Marca los pueblos donde has estado, de norte a sur.');
  y7.querySelector('.mr-der').hidden = !N; y7.querySelector('.yo-nada').hidden = !!N; y7.querySelector('.yo-ver').hidden = !N; if (!N) return;
  y7.querySelector('[data-a=wa]').href = 'https://wa.me/?text=' + encodeURIComponent(textoYo()); y7.querySelector('.mr-ok').textContent = ''; dibujarYo();
}
function abrirYo(){
  if (y7.open || !CARGADO || !RUTA_LINEA) return;
  if (!pueblos.length) { pueblos = [...vDesde.options].map(o => lugarViaje(o.value)).filter(p => p && p.lat != null);
    // Fer, 29-12-2026: faltaban pueblos en la lista (Chacabuco, Puerto Sánchez y otros). Cada grupo va después del pueblo que se indica
    for (const [despues, lista] of MAS_PUEBLOS) { const i = pueblos.findIndex(p => p.n === despues); pueblos.splice(i < 0 ? pueblos.length : i + 1, 0, ...lista.map(([n, lat, lng]) => ({n, lat, lng}))); }
    y7.querySelector('.yo-pueblos').innerHTML = pueblos.map(p => '<label><input type="checkbox" value="' + esc(p.n) + '"' + (conozco.has(p.n) ? ' checked' : '') + '><span>' + esc(p.n) + '</span></label>').join('') + '<button type="button" class="yo-todos">' + t('Los conozco todos') + '</button>'; }
  verFoto(); y7.showModal(); pintarYo(); $('#yoT').focus({preventScroll:true}); contarVisita('yo-hice/abrir', 'Yo hice la Ruta 7: abrir');
}
// En la portada, quien ya marcó pueblos ve cuántos lleva
const reto = $('.yo-reto'), llevasYo = () => { if (!reto || !conozco.size) return; reto.querySelector('.yo-llevas').textContent = t('Llevas {0}. ¿Cuál te falta?', conozco.size); reto.querySelector('.yo-ir').textContent = t('Seguir'); };
llevasYo();
const guardarYo = () => { try { localStorage.setItem('ruta7-conozco', JSON.stringify([...conozco])); } catch {} pintarYo(); llevasYo(); };
y7.querySelector('.yo-pueblos').addEventListener('change', e => { e.target.checked ? conozco.add(e.target.value) : conozco.delete(e.target.value); guardarYo(); });
y7.addEventListener('click', e => { if (e.target === y7 || e.target.closest('.mr-x')) return y7.close(); if (e.target.closest('.yo-todos')) { pueblos.forEach(p => conozco.add(p.n)); y7.querySelectorAll('[type=checkbox]').forEach(x => { x.checked = true; }); guardarYo(); } });
let pausaYo = 0; $('#yoNombre').addEventListener('input', () => { clearTimeout(pausaYo); pausaYo = setTimeout(() => { if (cuantos()) dibujarYo(); }, 250); });
y7.addEventListener('close', () => { if (retado) anotar('yo', 'yoVista'); retado = 0; }); conAtras(y7, 'yo');
acciones(y7, {evento:'yo-hice', titulo:'Yo hice la Ruta 7', foto:() => fotoYo, texto:textoYo, link:linkYo});
// En el teléfono la imagen queda bajo la lista: este botón fijo lleva hasta ella y se va al llegar
y7.querySelector('.yo-ver').addEventListener('click', () => y7.querySelector('.mr-der').scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}));
new IntersectionObserver(l => y7.classList.toggle('yo-vista', l[l.length - 1].isIntersecting), {root:y7.querySelector('.mr-in'), rootMargin:'0px 0px -120px'}).observe(y7.querySelector('.mr-der'));
// En la portada se puede tocar antes de que lleguen los datos: espera y abre
document.addEventListener('click', e => { if (e.target.closest('.yo-abrir')) (function abre(n){ if (CARGADO && RUTA_LINEA) abrirYo(); else if (n < 100) setTimeout(abre, 150, n + 1); })(0); });
if (q.has('yo')) (function espera(n){
  if (!CARGADO || !RUTA_LINEA) { if (n < 100) setTimeout(espera, 150, n + 1); return; }
  if (history.state && history.state.yoVista) return;
  const x = +q.get('yo'); retado = Number.isInteger(x) && x > 0 && x <= vDesde.options.length + MAS_PUEBLOS.reduce((s, g) => s + g[1].length, 0) ? x : 0; abrirYo(); if (retado) contarVisita('yo-hice/recibida', 'Yo hice la Ruta 7: abrió uno compartido');
})(0);
})();
