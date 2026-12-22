/* Cortes imprevistos aprobados a mano: data/cortes.json (scripts/cortes.mjs). Pasado su plazo quedan
   "sin confirmar" un día más y después desaparecen: nunca se afirma que el camino está abierto. */
{
const DUDA = 24 * 36e5, CAUSA = {derrumbe:'Derrumbe', nieve:'Nieve o hielo', agua:'Agua en la calzada', accidente:'Accidente', otra:''};
const local = location.hostname === 'localhost' && new URLSearchParams(location.search).has('cortes');
let lista = [], capa = null;
const nivel = c => Date.parse(c.hasta) > Date.now() ? c.estado : 'duda';
const titulo = c => ({corte:t('Camino cortado'), precaucion:t('Abierto con precaución'), duda:t('Corte sin confirmar')})[nivel(c)];
const donde = c => esc(c.lugar) + (c.km != null ? ', km ' + c.km : '');
const cuando = f => new Date(f).toLocaleString(LOCALE[LANG] || 'es-CL', {timeZone:'America/Santiago', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hour12:false});
const detalle = c => (CAUSA[c.causa] ? t(CAUSA[c.causa]) + '. ' : '') + t('Confirmado: {0}', cuando(c.visto)) + (c.url ? '. ' + t('Fuente') + ': <a href="' + escUrl(c.url) + '" target="_blank" rel="noopener">' + esc(c.fuente) + '</a>' : '')
  + '<br>' + (nivel(c) === 'duda' ? t('No sabemos si ya abrió. Pregunta antes de partir.') : t('Puede cambiar en cualquier momento. Pregunta antes de partir.'));
const avisar = c => '<a class="co-wa" href="' + wa(t('Hola, vengo de Ruta 7 Moto. Sobre el corte en {0}: ', c.lugar)) + '" target="_blank" rel="noopener">' + t('¿Pasaste? Cuéntanos cómo está') + '</a>';
const SENAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500" fill="#fff"/><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M6.500 12h11" stroke="#fff" stroke-width="3.600"/></svg>';
const vivos = () => lista.filter(c => Date.parse(c.hasta) + DUDA > Date.now());
// Aviso dentro del tramo de la hoja
window.cortesTramo = (a, b) => vivos().filter(c => c.km != null && c.km >= Math.min(a, b) && c.km < Math.max(a, b))
  .map(c => '<div class="co-caja ' + nivel(c) + '" data-corte="' + +c.id + '">' + SENAL + '<div><b>' + titulo(c) + ': ' + donde(c) + '</b><span>' + detalle(c) + '</span>' + avisar(c) + '</div></div>').join('');
const caja = document.createElement('div'); caja.className = 'co-tiras'; caja.setAttribute('role', 'status'); document.getElementById('viaje').prepend(caja);
function pintar(){
  const v = vivos();
  caja.innerHTML = v.map(c => '<button type="button" class="' + nivel(c) + '" data-ir-corte="' + +c.id + '">' + SENAL + '<span><b>' + titulo(c) + '</b> ' + donde(c) + '</span></button>').join('');
  if (!mapa) return; if (capa) capa.clearLayers(); else capa = L.layerGroup().addTo(mapa);
  v.forEach(c => { c.pin = L.marker([c.lat, c.lng], {title:titulo(c) + ': ' + c.lugar, keyboard:true, zIndexOffset:1500, icon:L.divIcon({className:'', iconSize:[30, 30], iconAnchor:[15, 15], html:'<span class="co-pin ' + nivel(c) + '">' + SENAL + '</span>'})})
    .bindPopup(() => '<b>' + titulo(c) + '</b><span class="t">' + donde(c) + '</span><p class="co-det">' + detalle(c) + '</p>' + avisar(c), {className:'pop-bencina', maxWidth:260, maxHeight:Math.max(150, mapa.getSize().y - 60)}).addTo(capa); });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ir-corte]'); if (!b) return; const c = lista.find(x => x.id === +b.dataset.irCorte), en = document.querySelector('[data-corte="' + b.dataset.irCorte + '"]');
  if (!c || !c.pin) return;
  // La hoja queda en el tramo y el mapa va al corte; en el celular la ficha taparía el mapa y repetiría la caja. El 'dragstart' avisa que el mapa deje de seguir a la moto
  if (en && en.offsetParent) en.scrollIntoView({block:'start', behavior:'instant'}); else mapa.getContainer().scrollIntoView({block:'center', behavior:'instant'});
  setTimeout(() => { mapa.stop(); mapa.fire('dragstart'); mapa.setView(c.pin.getLatLng(), 11, {animate:false}); if (!en || innerWidth > 1000) c.pin.openPopup(); }, 700);
});
const nota = document.querySelector('.hoja-nota'); if (nota) nota.insertAdjacentHTML('afterend', '<p class="co-avisa"><a class="co-wa" href="' + wa(t('Hola, aviso un corte en la ruta. Lugar (o mi ubicación): ')) + '" target="_blank" rel="noopener">' + t('¿Viste un corte en el camino? Avísanos por WhatsApp') + '</a></p>');
let firma = '';
const traer = () => fetch(local ? 'revisiones/cortes-demo.json' : 'data/cortes.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null).then(d => {
  if (!d) return; lista = d.cortes || []; const f = vivos().map(c => c.id + nivel(c) + c.visto).join(); if (f === firma) return; firma = f; pintar(); if (typeof repintar === 'function') repintar();
}).catch(() => {});
traer(); setInterval(() => { if (!document.hidden) traer(); }, 6e5);
}
