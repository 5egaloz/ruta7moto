// Cortes imprevistos (derrumbes, nieve, accidentes) → data/cortes.json. Nada se publica sin el sí de Fer.
//   vigilar:   lee las noticias regionales y abre un aviso (issue con etiqueta "corte") por cada corte nuevo. GitHub se lo manda por correo.
//   responder: Fer contesta ese correo con una palabra y se publica, se cambia o se borra.
//     si · precaucion · sigue · abierto · no      y opcional el lugar: "si, Piedra el Gato"  o  "si, -44.648, -72.386"
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const f = n => new URL('../' + n, import.meta.url), lee = n => JSON.parse(readFileSync(f(n), 'utf8'));
const llano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9.,\- ]+/g, ' ').replace(/\s+/g, ' ').trim();
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * Math.PI / 180));
const H = 36e5, VALE = {corte:12, precaucion:24}, DUDA = 24;   // horas que rige cada estado, y cuánto más queda como "sin confirmar"

/* ---------- lugares que se pueden reconocer ---------- */
const html = readFileSync(f('index.html'), 'utf8'), ini = html.indexOf('const PUEBLOS = [') + 16;
const PUEBLOS = (0, eval)('(' + html.slice(ini, html.indexOf('\n];', ini) + 2) + ')');
const LUGARES = new Map(), sumar = (n, lat, lng, pueblo) => { const k = llano(n); if (k.length >= 6 && !LUGARES.has(k)) LUGARES.set(k, {n, lat, lng, pueblo}); };
[['Cuesta Queulat', -44.5846, -72.4119], ['Portezuelo Queulat', -44.6137, -72.4423], ['Cuesta Moraga', -43.3478, -72.4043]].forEach(c => sumar(...c));   // OpenStreetMap
sumar('Balmaceda', -45.9096, -71.6972, true);
PUEBLOS.forEach(p => sumar(p.n, p.lat, p.lng, true));
lee('data/ramales.json').ramales.forEach(r => r.pueblos.forEach(p => sumar(p.n, p.lat, p.lng, true)));
lee('data/lugares.json').lugares.filter(l => l.cat === 'atractivo').forEach(l => { const n = l.n.replace(/^(mirador|cascada|salto|sendero|laguna|playa|museo|plaza|camping|parque|monumento)( de(l| la)?)? /i, ''); if (n.split(' ').length > 1) sumar(n[0].toUpperCase() + n.slice(1), l.lat, l.lng); });
// Busca primero en el título; gana el sector con nombre propio antes que el pueblo, y el nombre más largo
export function ubicar(...textos){
  for (const x of textos) { const s = ' ' + llano(x).replace(/[.,]/g, ' ').replace(/\s+/g, ' ') + ' ', todos = [...LUGARES].filter(([k]) => s.includes(' ' + k + ' ')), hay = todos.filter(([k]) => !todos.some(([o]) => o !== k && o.includes(k)));
    if (hay.length) return hay.sort((a, b) => !!a[1].pueblo - !!b[1].pueblo || b[0].length - a[0].length)[0][1]; }
  return null;
}
const RUTA = lee('data/ruta.json').linea, tope = PUEBLOS[PUEBLOS.length - 1].km;
// Km de la Ruta 7: se interpola entre los dos pueblos que lo encierran sobre la línea
const cerca = p => RUTA.reduce((m, q, i) => { const d = dist(p, q); return d < m.d ? {d, i} : m; }, {d:1e9, i:0});
const largo = (a, b) => { let s = 0; for (let i = a; i < b; i++) { const d = dist(RUTA[i], RUTA[i + 1]); if (d < 15) s += d; } return s; };
const HITOS = PUEBLOS.map(p => ({km:p.km, ...cerca([p.lat, p.lng])})).filter(h => h.d < 4).sort((a, b) => a.i - b.i);
export function kmRuta(p){
  const c = cerca(p); if (c.d > 2.5) return null;
  const b = HITOS.findIndex(h => h.i >= c.i); if (b < 0) return tope; if (!b) return HITOS[0].km;
  const x = HITOS[b - 1], y = HITOS[b], t = largo(x.i, y.i); return Math.round(x.km + (t ? largo(x.i, c.i) / t : 0) * (y.km - x.km));
}

/* ---------- qué dice la noticia ---------- */
const CAMINO = /\b(ruta|camino|carretera|calzada|transito|cuesta|puente|vehicular|conectividad|barcaza)\b/;
const CIERRA = /\b(derrumbe|deslizamiento|desprendimiento|remocion en masa|aluvion|socavon|rodados|anegad\w*|desborde|interrumpid\w*|cortad[ao]s?|corte (total )?(de|del|en) (el |la )?(transito|ruta|camino|carretera)|corte total|bloquead\w*|(ruta|camino|carretera|paso|puente) (se encuentra |esta |permanece )?(cerrad[ao]|suspendid[ao])|(permanece|sigue|continua|se mantiene|se encuentra|esta) cerrad[ao]|cierre (total |preventivo |temporal )?(de|del|en) (la |el )?(ruta|camino|carretera|puente|transito))\b/;
const ABRE = /\b(habilitad\w*|habilitan|reabr\w*|reapertura|despejan|despejad\w*|restablec\w*|expedit\w*|abiert[ao] al transito)\b/;
const NO = /\b(simulacro|corte de (luz|agua|energia|suministro|electricidad)|licitacion|cinta|senda de penetracion|aniversario)\b/;
export function clasificar(titulo, resumen){
  const a = llano(titulo), b = a + ' ' + llano(resumen);
  if (NO.test(b) || !CAMINO.test(b)) return null;
  return ABRE.test(a) ? 'abre' : CIERRA.test(a) ? 'corte' : null;
}
export const causaDe = s => { const x = llano(s); return /derrumbe|deslizamiento|desprendimiento|remocion|rodados|aluvion|material/.test(x) ? 'derrumbe' : /nieve|nevazon|escarcha|hielo/.test(x) ? 'nieve' : /anegad|desborde|inundac|crecida|socavon/.test(x) ? 'agua' : /accidente|choque|volcamiento|colision/.test(x) ? 'accidente' : 'otra'; };

/* ---------- fuentes ---------- */
const UA = {headers:{'User-Agent':'guia-ruta/1.0'}}, trae = async u => { try { const r = await fetch(u, {...UA, signal:AbortSignal.timeout(20000)}); if (r.ok) return await r.text(); console.log('No respondió', u, r.status, r.headers.get('server') || ''); } catch (e) { console.log('No respondió', u, e.name, (e.cause && e.cause.code) || e.message); } return ''; };
const limpio = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
async function noticias(){
  const out = []; let vivas = 0;
  await Promise.all([['Radio Las Nieves', 'https://www.rln.cl/feed/'], ['Radio Santa María', 'https://www.radiosantamaria.cl/feed/']].map(async ([fuente, u]) => {
    const x = await trae(u); if (x.includes('<item>')) vivas++;
    x.split('<item>').slice(1).forEach(i => { const g = t => limpio((i.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')) || [])[1]); out.push({fuente, url:g('link'), titulo:g('title'), resumen:g('description').replace(/The post .*/, '').slice(0, 500), fecha:Date.parse(g('pubDate'))}); });
  }));
  const D = 'https://www.diarioregionalaysen.cl', port = await trae(D + '/'), links = [...new Set([...port.matchAll(/href="(\/noticia\/[\w-]+\/\d{4}\/\d\d\/[\w-]+)"/g)].map(m => m[1]))]; if (links.length) vivas++;
  // En el diario la portada solo trae el enlace: se abre la nota nada más si el enlace suena a corte
  await Promise.all(links.filter(l => { const s = l.split('/').pop().replace(/-/g, ' '); return CIERRA.test(s) || ABRE.test(s); }).slice(0, 8).map(async l => {
    const n = await trae(D + l), m = p => limpio((n.match(new RegExp('property="' + p + '" content="([^"]*)"')) || [])[1]);
    if (n) out.push({fuente:'Diario Regional Aysén', url:D + l, titulo:m('og:title').replace(/ - Diario Regional Ays.n$/, ''), resumen:m('og:description'), fecha:Date.parse(m('article:published_time'))});
  }));
  return {out, vivas};
}

/* ---------- GitHub ---------- */
const gh = (...a) => execFileSync('gh', a, {encoding:'utf8'});
const datosDe = cuerpo => { const m = String(cuerpo || '').match(/<!--corte (\{.*?\})-->/s); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };
const mapaDe = d => d.lat ? `https://www.google.com/maps?q=${d.lat},${d.lng}` : '';
const COMO = 'Responde este correo con **una palabra**:\n\n- `si` lo publica como cortado (rige 12 horas)\n- `precaucion` lo publica como abierto con precaución (24 horas)\n- `sigue` lo renueva\n- `abierto` lo saca del mapa\n- `no` lo descarta\n\nPara corregir el lugar: `si, Villa Amengual` o `si, -44.648, -72.386`';
const avisosAbiertos = () => JSON.parse(gh('issue', 'list', '--label', 'corte', '--state', 'all', '--limit', '80', '--json', 'number,body,state,author,comments'));

const etiqueta = () => gh('label', 'create', 'corte', '--color', 'D11A1A', '--description', 'Corte imprevisto en la ruta', '--force');
// Aviso de prueba: va sin lugar, así que un "si" por error no publica nada
function prueba(){
  etiqueta(); gh('issue', 'create', '--title', 'PRUEBA: ¿corte en la ruta? Responde no', '--body', `**Esto es una prueba, no hay ningún corte.** Responde \`no\` a este correo.\n\nLos avisos de verdad traen aquí la noticia, el lugar y un enlace al mapa.\n\n${COMO}\n\n<!--corte ${JSON.stringify({lugar:'', causa:'otra', fuente:'', url:''})}-->`, '--label', 'corte', '--assignee', process.env.DUENO);
}

async function vigilar(){
  const {out, vivas} = await noticias(); console.log('Fuentes que respondieron:', vivas, 'de 3 | notas:', out.length); if (!vivas) process.exit(1);
  const hits = out.filter(n => n.fecha > Date.now() - 36 * H).map(n => ({...n, tipo:clasificar(n.titulo, n.resumen), lugar:ubicar(n.titulo, n.resumen)})).filter(n => n.tipo).sort((a, b) => a.fecha - b.fecha);
  hits.forEach(h => console.log('-', h.tipo, '|', h.lugar ? h.lugar.n : 'sin lugar', '|', h.titulo));
  if (process.argv[3] === 'seco') return;
  etiqueta();
  const todos = avisosAbiertos(), visto = u => todos.some(i => (i.body + JSON.stringify(i.comments)).includes(u)), junto = (a, b) => a && b && a.lat && b.lat && dist([a.lat, a.lng], [b.lat, b.lng]) < 15;
  for (const h of hits) {
    if (!/^https:\/\//.test(h.url) || visto(h.url)) continue;
    const previo = todos.find(i => i.state === 'OPEN' && junto(datosDe(i.body), h.lugar));
    if (previo) { gh('issue', 'comment', String(previo.number), '--body', (h.tipo === 'abre' ? '**Parece que ya abrió.**' : 'Otra nota sobre el mismo corte.') + `\n\n${h.titulo}\n${h.url}\n\nResponde ` + (h.tipo === 'abre' ? '`abierto` para sacarlo del mapa, o `precaucion`.' : '`sigue` si continúa cortado.')); previo.comments.push({body:h.url}); continue; }
    if (h.tipo === 'abre') continue;   // abrió algo que nunca avisamos
    if (hits.some(o => o.tipo === 'abre' && o.fecha > h.fecha && junto(o.lugar, h.lugar))) continue;   // ya se despejó
    const d = {lugar:h.lugar ? h.lugar.n : '', lat:h.lugar && h.lugar.lat, lng:h.lugar && h.lugar.lng, causa:causaDe(h.titulo + ' ' + h.resumen), fuente:h.fuente, url:h.url, desde:new Date(h.fecha).toISOString()};
    const cuerpo = `**${h.titulo}**\n${h.fuente}: ${h.url}\n\nLugar: ` + (d.lugar ? `**${d.lugar}** ${mapaDe(d)}` : '**no lo reconocí**, dímelo tú en la respuesta') + `\n\n${COMO}\n\n<!--corte ${JSON.stringify(d).replace(/-->/g, '')}-->`;
    gh('issue', 'create', '--title', '¿Corte en ' + (d.lugar || 'la ruta') + '? Responde si o no', '--body', cuerpo, '--label', 'corte', '--assignee', process.env.DUENO); todos.push({number:0, body:cuerpo, state:'OPEN', comments:[]});
  }
}

/* ---------- respuesta de Fer ---------- */
export function entender(texto){
  const linea = String(texto || '').split('\n').map(s => s.trim()).find(Boolean) || '', m = llano(linea).match(/^(si|precaucion|sigue|abierto|abrio|no)\b[\s,.:-]*(.*)$/); if (!m) return null;
  const orden = m[1] === 'abrio' ? 'abierto' : m[1], c = linea.match(/(-4\d\.\d+)[,\s]+(-7\d\.\d+)/), resto = c ? '' : m[2].replace(/\b(muchas |mil )?gracias\b|\bpor favor\b|\bpublical[oa]\b|\besta (cortado|abierto)\b/g, '').trim().replace(/^en /, '').replace(/[.,]+$/, '');
  return {orden, resto, punto:c && [+c[1], +c[2]]};
}
export function aplicar(lista, n, d, r, ahora = Date.now()){
  const otros = lista.filter(c => c.id !== n), previo = lista.find(c => c.id === n);
  if (r.orden === 'no' || r.orden === 'abierto') return {lista:otros, cierra:true, msg:r.orden === 'no' ? 'Descartado.' : 'Listo, salió del mapa.'};
  const x = {...d}; if (r.punto) { [x.lat, x.lng] = r.punto; if (!x.lugar) x.lugar = 'Sector sin nombre'; }
  else if (r.resto) { const l = ubicar(r.resto); if (!l) return {lista, msg:`No conozco "${r.resto}". Responde con otro nombre o con la ubicación, por ejemplo: si, -44.648, -72.386`}; Object.assign(x, {lugar:l.n, lat:l.lat, lng:l.lng}); }
  else if (previo) Object.assign(x, {lugar:previo.lugar, lat:previo.lat, lng:previo.lng});
  if (!x.lat) return {lista, msg:'Me falta el lugar. Responde por ejemplo: si, Villa Amengual   o   si, -44.648, -72.386'};
  const estado = r.orden === 'precaucion' ? 'precaucion' : r.orden === 'sigue' && previo ? previo.estado : 'corte';
  const c = {id:n, estado, lugar:x.lugar, lat:+(+x.lat).toFixed(5), lng:+(+x.lng).toFixed(5), km:kmRuta([x.lat, x.lng]), causa:x.causa || 'otra', fuente:x.fuente || '', url:/^https:\/\//.test(x.url || '') ? x.url : '', desde:x.desde || new Date(ahora).toISOString(), visto:new Date(ahora).toISOString(), hasta:new Date(ahora + VALE[estado] * H).toISOString()};
  return {lista:[...otros, c], msg:`Publicado: ${estado === 'corte' ? 'CORTADO' : 'abierto con precaución'} en ${c.lugar}${c.km != null ? ', km ' + c.km : ''}. Rige ${VALE[estado]} horas; después queda como "sin confirmar" ${DUDA} horas más y se borra.\n${mapaDe(c)}\n\nResponde \`sigue\` para renovarlo o \`abierto\` para sacarlo.`};
}
const guardar = l => writeFileSync(f('data/cortes.json'), JSON.stringify({generado:new Date().toISOString(), cortes:l}, null, 1) + '\n');
const vigentes = l => l.filter(c => Date.parse(c.hasta) + DUDA * H > Date.now());

// Aviso escrito por Fer desde el formulario (Issues → Nuevo corte): vale como un sí
const delFormulario = c => { const g = t => ((String(c).match(new RegExp('### ' + t + '\\s+([^\\n]+)')) || [])[1] || '').trim(); return g('Lugar') && {orden:/precauci/i.test(g('Cómo está')) ? 'precaucion' : 'si', lugar:g('Lugar'), causa:causaDe(g('Qué pasó'))}; };
function responder(){
  const ev = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), n = ev.issue.number, dueno = process.env.DUENO, autor = ev.issue.user.login;
  // Solo manda el dueño, y solo sobre avisos creados por el robot o por él mismo
  if (ev.sender.login !== dueno || ![dueno, 'github-actions[bot]'].includes(autor) || !ev.issue.labels.some(l => l.name === 'corte')) return console.log('No corresponde.');
  const form = autor === dueno && delFormulario(ev.issue.body), base = datosDe(ev.issue.body) || {causa:form ? form.causa : 'otra', fuente:'', url:'', desde:ev.issue.created_at};
  const r = ev.comment ? entender(ev.comment.body) : form && entender(form.orden + ', ' + form.lugar); if (ev.comment && form && r && !r.resto && !r.punto) { const l = entender('si, ' + form.lugar); r.resto = l.resto; r.punto = l.punto; }
  const s = r ? aplicar(lee('data/cortes.json').cortes, n, base, r) : {msg:'No entendí. ' + COMO};
  if (s.lista) guardar(vigentes(s.lista));
  writeFileSync('respuesta.txt', s.msg); writeFileSync('cerrar.txt', s.cierra ? 'si' : ''); console.log(s.msg);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const m = process.argv[2];
  if (m === 'vigilar') { await vigilar(); const l = lee('data/cortes.json').cortes, v = vigentes(l); if (v.length !== l.length) guardar(v); }
  else if (m === 'responder') responder();
  else if (m === 'prueba') prueba();
  else console.log('Uso: node scripts/cortes.mjs vigilar [seco] | responder | prueba');
}
