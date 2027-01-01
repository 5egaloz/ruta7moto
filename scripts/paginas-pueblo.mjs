// Una página por pueblo para Google (ruta7moto.cl/cochrane/, /chaiten/…): la gente busca "bencina Cochrane"
// o "alojamiento Villa O'Higgins", no "Carretera Austral". Cada pueblo sale en español, inglés (/en/cochrane/)
// y portugués (/pt/cochrane/): textos de la página en TXT (abajo) y los de los datos en i18n.js, que es el
// mismo diccionario de la hoja; destacados y que-hacer traen su propio en/pt. Todo sale de los mismos datos de la hoja:
// PUEBLOS y TRAMOS de index.html, data/lugares.json (OSM), data/bencina.json (CNE), data/transito.json (MOP),
// data/desvios.json, data/ramales.json, data/destacados.json y data/fotos.json. Sin texto inventado.
//   node scripts/paginas-pueblo.mjs   →   <slug>/index.html, en/<slug>/index.html, pt/<slug>/index.html + sitemap.xml
// Corre solo en GitHub Actions cada vez que cambian los datos (.github/workflows/paginas.yml).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';

const SITIO = 'https://ruta7moto.cl/';
const leer = f => JSON.parse(readFileSync(f, 'utf8'));
const L = leer('data/lugares.json'), B = leer('data/bencina.json'), T = leer('data/transito.json');
const D = leer('data/desvios.json').desvios, RAM = leer('data/ramales.json').ramales;
const DEST = leer('data/destacados.json').destacados || [], F = leer('data/fotos.json');
const QH = existsSync('data/que-hacer.json') ? leer('data/que-hacer.json').pueblos : [];
// Carabineros, bomberos y salud (scripts/emergencias.mjs). Fer, 2026-12-22
const EM = existsSync('data/emergencias.json') ? leer('data/emergencias.json') : {items:[], numeros:[]};
// Horarios de barcazas publicados por la naviera (data/barcazas.json). Fer, 2026-12-27
const BARC = existsSync('data/barcazas.json') ? leer('data/barcazas.json').cruces : [];
// Buses para quien viaja a pie (data/buses.json); viajesBus y diasBus se leen de index.html. Fer, 2026-12-29
const BUS = leer('data/buses.json');
const TIPOS_EM = [['salud', 'Salud'], ['carabineros', 'Carabineros'], ['bomberos', 'Bomberos']];
const html = readFileSync('index.html', 'utf8');
const {viajesBus, diasBus} = (() => { const i = html.indexOf('/* buses:inicio'), j = html.indexOf('/* buses:fin */'); if (i < 0 || j < i) throw new Error('No encontré las funciones de buses en index.html');
  return Function(html.slice(i, j) + ';return {viajesBus, diasBus}')(); })();
const hoy = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Santiago'});
const I18N = (() => { const w = {}; Function('window', readFileSync('i18n.js', 'utf8'))(w); return w.I18N; })();

// PUEBLOS y TRAMOS se leen de index.html para que haya una sola fuente
const bloque = nombre => { const i = html.indexOf('const ' + nombre + ' = ['); if (i < 0) throw new Error('No encontré ' + nombre);
  const j = html.indexOf('\n];', i); return Function('"use strict";return ' + html.slice(i + nombre.length + 9, j + 2))(); };
const PUEBLOS = bloque('PUEBLOS'), TRAMOS = bloque('TRAMOS');
const kmDe = n => PUEBLOS.find(p => p.n === n).km;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug = n => n.replace(/['’]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const IDIOMAS = ['es', 'en', 'pt'], LOCALE = {es:'es-CL', en:'en-US', pt:'pt-BR'}, OG = {es:'es_CL', en:'en_US', pt:'pt_BR'};
const fmt = (n, lg = 'es') => n.toLocaleString(LOCALE[lg]);
const fecha = (f, lg = 'es') => !f ? '' : new Date(f.slice(0, 10) + 'T12:00').toLocaleDateString(LOCALE[lg], {day:'numeric', month:'long', year:'numeric'});
// Rutas: el español queda en la raíz (/cochrane/), el inglés y el portugués en /en/ y /pt/
const pre = lg => lg === 'es' ? '' : lg + '/';
const inicio = lg => lg === 'es' ? '/' : '/?lang=' + lg;

// Textos de la página por idioma. Clave: el español tal cual; {0}, {1}… se reemplazan. Lo que no esté aquí se busca
// en i18n.js (subtipos, descripciones, tramos, rutas) y, si tampoco está, queda en español.
const TXT = {
en: {
  "{0}: qué hacer, clima, bencina y dónde dormir": "{0}: things to do, weather, fuel and where to stay",
  "{0}: horarios de la barcaza, clima y bencina": "{0}: ferry schedule, weather and fuel",
  "Horarios de la barcaza {0}–{1}, clima de hoy, bencina más cercana y dónde dormir. ": "Ferry schedule {0}–{1}, today's weather, nearest fuel and where to stay. ",
  "Barcaza": "Ferry",
  "Clima ahora": "Weather now",
  "Bencina": "Fuel",
  "Obras hoy": "Roadworks today",
  "Dormir": "Stay",
  "{0} salidas al día a {1}, de {2} a {3}. Gratis y sin reserva.": "{0} departures a day to {1}, from {2} to {3}. Free, no booking.",
  "Confirma el horario con la naviera.": "Confirm the schedule with the operator.",
  "Buscando el clima…": "Loading the weather…",
  "No se pudo cargar el clima. Revisa tu señal.": "Could not load the weather. Check your signal.",
  "Sí hay": "Yes, in town",
  "Solo diésel.": "Diesel only.",
  "No hay.": "None in town.",
  "Más cercana: {0}, a {1} km": "Nearest: {0}, {1} km away",
  " más el cruce en barcaza": " plus the ferry crossing",
  "; después {0}, a {1} km": "; then {0}, {1} km away",
  "Sin esperas informadas.": "No waits reported.",
  "1 obra con espera, hasta {0} min.": "1 site with waits, up to {0} min.",
  "{1} obras con espera, la más larga de hasta {0} min.": "{1} sites with waits, the longest up to {0} min.",
  "Sin alojamiento registrado.": "No lodging listed.",
  "Horarios de la barcaza": "Ferry schedule",
  "Desde {0}": "From {0}",
  "Horario del {0} al {1}.": "Schedule from {0} to {1}.",
  "No se paga ni se reserva: subes por orden de llegada. Preséntate 60 minutos antes y lleva tu carnet o pasaporte.": "No fare and no booking: you board in order of arrival. Be there 60 minutes early and bring your ID or passport.",
  "Los horarios pueden cambiar por el clima. Fuente: {0}, revisado el {1}.": "Times can change with the weather. Source: {0}, checked on {1}.",
  "Preguntar a la naviera": "Ask the ferry company",
  "El horario publicado ya venció: confírmalo con la naviera antes de salir.": "The published schedule has expired: confirm it with the ferry company before you leave.",
  "Los viernes la primera salida se atrasa 10 minutos: 08:10 desde Puerto Yungay y 09:10 desde Río Bravo.": "On Fridays the first departure is 10 minutes later: 08:10 from Puerto Yungay and 09:10 from Río Bravo.",
  "Son las salidas de la barcaza Padre Antonio Ronchi. En enero y febrero navega además una segunda barcaza: confirma sus horas con la naviera.": "These are the departures of the Padre Antonio Ronchi ferry. In January and February a second ferry also runs: confirm its times with the ferry company.",
  "Clima en {0}": "Weather in {0}",
  "Próximas horas": "Next hours",
  "Próxima salida: {0}": "Next departure: {0}",
  "Medido en {0} a las {1}": "Measured in {0} at {1}",
  "Pronóstico para esta hora": "Forecast for this hour",
  "viento {0} km/h": "wind {0} km/h",
  "Pronóstico: {0}. Mediciones: Dirección Meteorológica de Chile y Aviation Weather Center.": "Forecast: {0}. Measurements: Dirección Meteorológica de Chile and Aviation Weather Center.",
  "Tormenta": "Storm",
  "Nieve": "Snow",
  "Aguanieve": "Sleet",
  "Lluvia fuerte": "Heavy rain",
  "Lluvia": "Rain",
  "Llovizna": "Drizzle",
  "Niebla": "Fog",
  "Nublado": "Cloudy",
  "Algo nublado": "Partly cloudy",
  "Despejado": "Clear",
  "Sin lluvia": "No rain",
  '{0} es el <b>km 0</b> de la Carretera Austral (Ruta 7): aquí empieza la ruta.': '{0} is <b>km 0</b> of the Carretera Austral (Route 7): the route starts here.',
  '{0} está en el <b>km {1}</b> de la Carretera Austral (Ruta 7), contando desde el km 0 de Puerto Montt.': '{0} is at <b>km {1}</b> of the Carretera Austral (Route 7), counting from km 0 in Puerto Montt.',
  'Al norte: {0}, a {1} km.': 'To the north: {0}, {1} km away.', 'Al sur: {0}, a {1} km.': 'To the south: {0}, {1} km away.',
  '{0} queda fuera de la Ruta 7, en un desvío: ': '{0} is off Route 7, on a detour: ',
  '{0} km desde {1} (ida, y la misma vuelta).': '{0} km from {1} (out and back the same way).',
  '{0} km desde {1} y {2} km hasta {3}.': '{0} km from {1} and {2} km on to {3}.',
  ' El pueblo de la hoja de ruta más cercano es {0}, a unos {1} km en línea recta.': ' The nearest town on the roadbook is {0}, about {1} km in a straight line.',
  '{0} queda en la {1}, a {2} km de {3}': '{0} is on {1}, {2} km from {3}',
  ' ({0} % de ripio en ese camino, según OpenStreetMap).': ' ({0}% gravel on that road, according to OpenStreetMap).',
  '{0} a {1}: {2} km, {3} % ripio': '{0} to {1}: {2} km, {3}% gravel', 'Dificultad {0} · mejor época: {1}': 'Difficulty: {0} · best season: {1}',
  'Solo diésel: no hay gasolina.': 'Diesel only: no petrol.', 'Precio informado a la CNE el {0}.': 'Price reported to the CNE on {0}.', 'Cómo llegar': 'Directions',
  'Esta bencinera no informa precios a la CNE': 'This fuel station does not report prices to the CNE', '. Horario en OpenStreetMap: {0}': '. Opening hours on OpenStreetMap: {0}',
  '. Confirma antes de contar con ella. ': '. Check before counting on it. ', 'No hay bencinera registrada en {0}. Carga antes de llegar.': 'There is no fuel station listed in {0}. Fill up before you get there.',
  'No informa precios a la CNE': 'Does not report prices to the CNE',
  'Corte': 'Closure', 'Tránsito diferido': 'Alternating traffic', ', de {0} a {1}': ', from {0} to {1}', '; espera de hasta {0} min': '; wait of up to {0} min', ' (<b>desde el {0}</b>': ' (<b>from {0}</b>', ' hasta el {0}': ' until {0}', ' (hasta el {0})': ' (until {0})',
  'Sin cortes ni tránsito diferido en este tramo según la planilla del MOP.': 'No closures or alternating traffic on this stretch according to the MOP schedule.',
  'Además hay 1 obra sin restricción de tránsito informada.': 'There is also 1 roadwork with no traffic restriction reported.',
  'Además hay {0} obras sin restricción de tránsito informada.': 'There are also {0} roadworks with no traffic restriction reported.',
  'Fuente: {0}, planilla emitida el {1}': 'Source: {0}, schedule issued on {1}', ', vigente hasta el {0}': ', valid until {0}',
  'La planilla ya venció: confirma en la fuente antes de salir.': 'The schedule has expired: check the source before you set off.', 'Revisado el {0}.': 'Checked on {0}.', 'Ver la fuente': 'See the source',
  'Obras y restricciones (planilla de faenas; fuente Unidad Ruta 7, MOP)': 'Roadworks and restrictions (works schedule; source: Route 7 Unit, MOP)',
  ' · queda en <b>{0}</b>': ' · located in <b>{0}</b>', 'Escribir por WhatsApp': 'Message on WhatsApp',
  '1 bencinera con precio CNE': '1 fuel station with CNE prices', '{0} bencineras con precio CNE': '{0} fuel stations with CNE prices',
  'bencinera sin precio CNE': 'fuel station without CNE prices', 'sin bencinera': 'no fuel station',
  '1 alojamiento': '1 place to stay', '{0} alojamientos': '{0} places to stay', 'sin alojamiento registrado': 'no lodging listed',
  '1 taller': '1 workshop', '{0} talleres': '{0} workshops', 'sin taller registrado': 'no workshop listed',
  '1 lugar para comer': '1 place to eat', '{0} lugares para comer': '{0} places to eat', 'sin lugar para comer registrado': 'no place to eat listed',
  '{0} en moto por la Ruta 7: bencina, alojamiento y talleres': '{0} by motorcycle on Route 7: fuel, lodging and workshops',
  '{0} en moto, desvío de la Ruta 7: bencina, alojamiento y talleres': '{0} by motorcycle, a detour off Route 7: fuel, lodging and workshops',
  '{0}, km {1} de la Carretera Austral: {2}. Obras del MOP y km al pueblo siguiente.': '{0}, km {1} of the Carretera Austral: {2}. MOP roadworks and km to the next town.',
  '{0}, Carretera Austral: {1}. Obras del MOP y km al pueblo siguiente.': '{0}, Carretera Austral: {1}. MOP roadworks and km to the next town.',
  'Ver {0} en la hoja de ruta': 'See {0} on the route sheet', 'Ruta 7 en moto': 'Route 7 by motorcycle', '{0}, Región de Aysén, Chile': '{0}, Aysén Region, Chile', '{0}, Región de Los Lagos, Chile': '{0}, Los Lagos Region, Chile', '{0}, Región de Magallanes, Chile': '{0}, Magallanes Region, Chile',
  'a unos {0} km': 'about {0} km away', 'camino de ripio': 'gravel road', 'Fuente: ': 'Source: ',
  'Recopilado de sitios oficiales, blogs de viaje y foros de motoqueros. Lo marcado {0} conviene preguntarlo en el pueblo. ¿Sabes algo que falte? Escribe a {1}.':
    'Gathered from official sites, travel blogs and motorcycle forums. Anything marked {0} is worth asking about in town. Know something that is missing? Write to {1}.',
  'Qué hacer en {0}': 'What to do in {0}', '{0} en el mapa': '{0} on the map',
  'Mapa de {0} con bencineras, alojamientos, talleres y lugares para comer': 'Map of {0} with fuel stations, lodging, workshops and places to eat',
  'Muestra u oculta cada tipo arriba a la derecha del mapa. Mapa: © colaboradores de OpenStreetMap.': 'Show or hide each type at the top right of the map. Map: © OpenStreetMap contributors.',
  'Bencina en {0}': 'Fuel in {0}', 'Precios de {0}, revisados el {1}. En la {2} calculas si te alcanza el estanque hasta la próxima.': 'Prices from {0}, checked on {1}. On the {2} you can work out whether your tank reaches the next one.',
  'hoja de ruta': 'roadbook', 'Obras y esperas cerca de {0}': 'Roadworks and waits near {0}', 'Los tramos': 'The stretches',
  'Km por camino; el % de ripio sale de OpenStreetMap y es aproximado.': 'Km by road; the gravel % comes from OpenStreetMap and is approximate.',
  'Dónde dormir en {0}': 'Where to sleep in {0}', 'Talleres y gomerías': 'Workshops and tyre repair', 'Dónde comer': 'Where to eat', 'Balsas y barcazas': 'Ferries',
  'Revisa horarios y tarifas con el operador antes de salir.': 'Check timetables and fares with the operator before you set off.', 'Qué ver': 'What to see',
  'Negocios y lugares: © colaboradores de OpenStreetMap (ODbL). Si falta tu negocio o un dato está mal, escribe a {0}. Página revisada el {1}.':
    'Businesses and places: © OpenStreetMap contributors (ODbL). If your business is missing or something is wrong, write to {0}. Page checked on {1}.',
  'Otros pueblos de la ruta': 'Other towns on the route', 'En {0}: {1}.': 'In {0}: {1}.', 'Fuentes: ': 'Sources: ', 'Foto: {0}, {1} ({2})': 'Photo: {0}, {1} ({2})',
  'Abrir la hoja de ruta': 'Open the roadbook',
  'la Carretera Austral en moto, de Puerto Montt a Villa O\'Higgins, kilómetro a kilómetro. Hecha en Coyhaique.': 'the Carretera Austral by motorcycle, from Puerto Montt to Villa O\'Higgins, kilometre by kilometre. Made in Coyhaique.',
  'No se pudo cargar el mapa. Revisa tu señal.': 'The map could not load. Check your signal.',
  'Bencineras': 'Fuel stations', 'Alojamientos': 'Lodging', 'Talleres': 'Workshops', 'Ver en Google Maps': 'View on Google Maps',
  'Idioma': 'Language', 'las 24 horas': '24 hours', 'lunes a domingo': 'Monday to Sunday', 'lunes a sábado': 'Monday to Saturday', 'lunes a viernes': 'Monday to Friday',
  'Queda fuera de la Ruta 7, a orillas del lago General Carrera; se entra por un camino que sale de la Austral al norte de Puerto Río Tranquilo.':
    'It is off Route 7, on the shore of Lake General Carrera; you get in on a road that leaves the Carretera Austral north of Puerto Río Tranquilo.',
  'Está sobre la Carretera Austral, al sur de Chaitén, junto a la entrada sur del Parque Pumalín y a las termas de El Amarillo.':
    'It is on the Carretera Austral, south of Chaitén, next to the southern entrance of Pumalín Park and the El Amarillo hot springs.',
  'Está sobre la Carretera Austral, a orillas del lago Yelcho, entre Chaitén y Villa Santa Lucía.': 'It is on the Carretera Austral, on the shore of Lake Yelcho, between Chaitén and Villa Santa Lucía.',
  'No hay camino: Puerto Edén está en la isla Wellington y solo se llega por mar.': 'There is no road: Puerto Edén is on Wellington Island and can only be reached by sea.',
},
pt: {
  "{0}: qué hacer, clima, bencina y dónde dormir": "{0}: o que fazer, clima, combustível e onde dormir",
  "{0}: horarios de la barcaza, clima y bencina": "{0}: horários da balsa, clima e combustível",
  "Horarios de la barcaza {0}–{1}, clima de hoy, bencina más cercana y dónde dormir. ": "Horários da balsa {0}–{1}, clima de hoje, combustível mais próximo e onde dormir. ",
  "Barcaza": "Balsa",
  "Clima ahora": "Clima agora",
  "Bencina": "Combustível",
  "Obras hoy": "Obras hoje",
  "Dormir": "Dormir",
  "{0} salidas al día a {1}, de {2} a {3}. Gratis y sin reserva.": "{0} saídas por dia para {1}, das {2} às {3}. Grátis e sem reserva.",
  "Confirma el horario con la naviera.": "Confirme o horário com a empresa.",
  "Buscando el clima…": "Carregando o clima…",
  "No se pudo cargar el clima. Revisa tu señal.": "Não foi possível carregar o clima. Verifique o sinal.",
  "Sí hay": "Tem",
  "Solo diésel.": "Só diesel.",
  "No hay.": "Não tem.",
  "Más cercana: {0}, a {1} km": "Mais próximo: {0}, a {1} km",
  " más el cruce en barcaza": " mais a travessia de balsa",
  "; después {0}, a {1} km": "; depois {0}, a {1} km",
  "Sin esperas informadas.": "Sem esperas informadas.",
  "1 obra con espera, hasta {0} min.": "1 obra com espera, até {0} min.",
  "{1} obras con espera, la más larga de hasta {0} min.": "{1} obras com espera, a mais longa de até {0} min.",
  "Sin alojamiento registrado.": "Sem hospedagem registrada.",
  "Horarios de la barcaza": "Horários da balsa",
  "Desde {0}": "De {0}",
  "Horario del {0} al {1}.": "Horário de {0} a {1}.",
  "No se paga ni se reserva: subes por orden de llegada. Preséntate 60 minutos antes y lleva tu carnet o pasaporte.": "Não se paga nem se reserva: o embarque é por ordem de chegada. Chegue 60 minutos antes e leve documento ou passaporte.",
  "Los horarios pueden cambiar por el clima. Fuente: {0}, revisado el {1}.": "Os horários podem mudar com o clima. Fonte: {0}, revisado em {1}.",
  "Preguntar a la naviera": "Perguntar à empresa",
  "El horario publicado ya venció: confírmalo con la naviera antes de salir.": "O horário publicado já venceu: confirme com a empresa antes de sair.",
  "Los viernes la primera salida se atrasa 10 minutos: 08:10 desde Puerto Yungay y 09:10 desde Río Bravo.": "Às sextas a primeira saída atrasa 10 minutos: 08:10 de Puerto Yungay e 09:10 de Río Bravo.",
  "Son las salidas de la barcaza Padre Antonio Ronchi. En enero y febrero navega además una segunda barcaza: confirma sus horas con la naviera.": "São as saídas da balsa Padre Antonio Ronchi. Em janeiro e fevereiro navega também uma segunda balsa: confirme os horários com a empresa.",
  "Clima en {0}": "Clima em {0}",
  "Próximas horas": "Próximas horas",
  "Próxima salida: {0}": "Próxima saída: {0}",
  "Medido en {0} a las {1}": "Medido em {0} às {1}",
  "Pronóstico para esta hora": "Previsão para esta hora",
  "viento {0} km/h": "vento {0} km/h",
  "Pronóstico: {0}. Mediciones: Dirección Meteorológica de Chile y Aviation Weather Center.": "Previsão: {0}. Medições: Dirección Meteorológica de Chile e Aviation Weather Center.",
  "Tormenta": "Tempestade",
  "Nieve": "Neve",
  "Aguanieve": "Chuva com neve",
  "Lluvia fuerte": "Chuva forte",
  "Lluvia": "Chuva",
  "Llovizna": "Garoa",
  "Niebla": "Neblina",
  "Nublado": "Nublado",
  "Algo nublado": "Parcialmente nublado",
  "Despejado": "Céu limpo",
  "Sin lluvia": "Sem chuva",
  '{0} es el <b>km 0</b> de la Carretera Austral (Ruta 7): aquí empieza la ruta.': '{0} é o <b>km 0</b> da Carretera Austral (Rota 7): aqui começa a rota.',
  '{0} está en el <b>km {1}</b> de la Carretera Austral (Ruta 7), contando desde el km 0 de Puerto Montt.': '{0} fica no <b>km {1}</b> da Carretera Austral (Rota 7), contando desde o km 0 de Puerto Montt.',
  'Al norte: {0}, a {1} km.': 'Ao norte: {0}, a {1} km.', 'Al sur: {0}, a {1} km.': 'Ao sul: {0}, a {1} km.',
  '{0} queda fuera de la Ruta 7, en un desvío: ': '{0} fica fora da Rota 7, num desvio: ',
  '{0} km desde {1} (ida, y la misma vuelta).': '{0} km desde {1} (ida, e a mesma volta).',
  '{0} km desde {1} y {2} km hasta {3}.': '{0} km desde {1} e {2} km até {3}.',
  ' El pueblo de la hoja de ruta más cercano es {0}, a unos {1} km en línea recta.': ' O povoado do roadbook mais próximo é {0}, a uns {1} km em linha reta.',
  '{0} queda en la {1}, a {2} km de {3}': '{0} fica na {1}, a {2} km de {3}',
  ' ({0} % de ripio en ese camino, según OpenStreetMap).': ' ({0}% de cascalho nessa estrada, segundo o OpenStreetMap).',
  '{0} a {1}: {2} km, {3} % ripio': '{0} a {1}: {2} km, {3}% de cascalho', 'Dificultad {0} · mejor época: {1}': 'Dificuldade {0} · melhor época: {1}',
  'Solo diésel: no hay gasolina.': 'Só diesel: não há gasolina.', 'Precio informado a la CNE el {0}.': 'Preço informado à CNE em {0}.', 'Cómo llegar': 'Como chegar',
  'Esta bencinera no informa precios a la CNE': 'Este posto não informa preços à CNE', '. Horario en OpenStreetMap: {0}': '. Horário no OpenStreetMap: {0}',
  '. Confirma antes de contar con ella. ': '. Confirme antes de contar com ele. ', 'No hay bencinera registrada en {0}. Carga antes de llegar.': 'Não há posto de combustível registrado em {0}. Abasteça antes de chegar.',
  'No informa precios a la CNE': 'Não informa preços à CNE',
  'Corte': 'Interdição', 'Tránsito diferido': 'Trânsito em meia pista', ', de {0} a {1}': ', das {0} às {1}', '; espera de hasta {0} min': '; espera de até {0} min', ' (<b>desde el {0}</b>': ' (<b>a partir de {0}</b>', ' hasta el {0}': ' até {0}', ' (hasta el {0})': ' (até {0})',
  'Sin cortes ni tránsito diferido en este tramo según la planilla del MOP.': 'Sem interdições nem trânsito em meia pista neste trecho segundo a planilha do MOP.',
  'Además hay 1 obra sin restricción de tránsito informada.': 'Além disso há 1 obra sem restrição de trânsito informada.',
  'Además hay {0} obras sin restricción de tránsito informada.': 'Além disso há {0} obras sem restrição de trânsito informada.',
  'Fuente: {0}, planilla emitida el {1}': 'Fonte: {0}, planilha emitida em {1}', ', vigente hasta el {0}': ', válida até {0}',
  'La planilla ya venció: confirma en la fuente antes de salir.': 'A planilha já venceu: confirme na fonte antes de sair.', 'Revisado el {0}.': 'Revisado em {0}.', 'Ver la fuente': 'Ver a fonte',
  'Obras y restricciones (planilla de faenas; fuente Unidad Ruta 7, MOP)': 'Obras e restrições (planilha de obras; fonte Unidade Rota 7, MOP)',
  ' · queda en <b>{0}</b>': ' · fica em <b>{0}</b>', 'Escribir por WhatsApp': 'Escrever pelo WhatsApp',
  '1 bencinera con precio CNE': '1 posto com preço da CNE', '{0} bencineras con precio CNE': '{0} postos com preço da CNE',
  'bencinera sin precio CNE': 'posto sem preço da CNE', 'sin bencinera': 'sem posto de combustível',
  '1 alojamiento': '1 hospedagem', '{0} alojamientos': '{0} hospedagens', 'sin alojamiento registrado': 'sem hospedagem registrada',
  '1 taller': '1 oficina', '{0} talleres': '{0} oficinas', 'sin taller registrado': 'sem oficina registrada',
  '1 lugar para comer': '1 lugar para comer', '{0} lugares para comer': '{0} lugares para comer', 'sin lugar para comer registrado': 'sem lugar para comer registrado',
  '{0} en moto por la Ruta 7: bencina, alojamiento y talleres': '{0} de moto pela Rota 7: combustível, hospedagem e oficinas',
  '{0} en moto, desvío de la Ruta 7: bencina, alojamiento y talleres': '{0} de moto, desvio da Rota 7: combustível, hospedagem e oficinas',
  '{0}, km {1} de la Carretera Austral: {2}. Obras del MOP y km al pueblo siguiente.': '{0}, km {1} da Carretera Austral: {2}. Obras do MOP e km até o próximo povoado.',
  '{0}, Carretera Austral: {1}. Obras del MOP y km al pueblo siguiente.': '{0}, Carretera Austral: {1}. Obras do MOP e km até o próximo povoado.',
  'Ver {0} en la hoja de ruta': 'Ver {0} no roteiro', 'Ruta 7 en moto': 'Rota 7 de moto', '{0}, Región de Aysén, Chile': '{0}, Região de Aysén, Chile', '{0}, Región de Los Lagos, Chile': '{0}, Região de Los Lagos, Chile', '{0}, Región de Magallanes, Chile': '{0}, Região de Magallanes, Chile',
  'a unos {0} km': 'a uns {0} km', 'camino de ripio': 'estrada de cascalho', 'Fuente: ': 'Fonte: ',
  'Recopilado de sitios oficiales, blogs de viaje y foros de motoqueros. Lo marcado {0} conviene preguntarlo en el pueblo. ¿Sabes algo que falte? Escribe a {1}.':
    'Reunido de sites oficiais, blogs de viagem e fóruns de motociclistas. O que estiver marcado {0} convém perguntar no povoado. Sabe de algo que falta? Escreva para {1}.',
  'Qué hacer en {0}': 'O que fazer em {0}', '{0} en el mapa': '{0} no mapa',
  'Mapa de {0} con bencineras, alojamientos, talleres y lugares para comer': 'Mapa de {0} com postos de combustível, hospedagens, oficinas e lugares para comer',
  'Muestra u oculta cada tipo arriba a la derecha del mapa. Mapa: © colaboradores de OpenStreetMap.': 'Mostre ou oculte cada tipo no canto superior direito do mapa. Mapa: © colaboradores do OpenStreetMap.',
  'Bencina en {0}': 'Combustível em {0}', 'Precios de {0}, revisados el {1}. En la {2} calculas si te alcanza el estanque hasta la próxima.': 'Preços de {0}, revisados em {1}. No {2} você calcula se o tanque chega até o próximo.',
  'hoja de ruta': 'roadbook', 'Obras y esperas cerca de {0}': 'Obras e esperas perto de {0}', 'Los tramos': 'Os trechos',
  'Km por camino; el % de ripio sale de OpenStreetMap y es aproximado.': 'Km pela estrada; o % de cascalho vem do OpenStreetMap e é aproximado.',
  'Dónde dormir en {0}': 'Onde dormir em {0}', 'Talleres y gomerías': 'Oficinas e borracharias', 'Dónde comer': 'Onde comer', 'Balsas y barcazas': 'Balsas',
  'Revisa horarios y tarifas con el operador antes de salir.': 'Confira horários e tarifas com o operador antes de sair.', 'Qué ver': 'O que ver',
  'Negocios y lugares: © colaboradores de OpenStreetMap (ODbL). Si falta tu negocio o un dato está mal, escribe a {0}. Página revisada el {1}.':
    'Negócios e lugares: © colaboradores do OpenStreetMap (ODbL). Se falta o seu negócio ou um dado está errado, escreva para {0}. Página revisada em {1}.',
  'Otros pueblos de la ruta': 'Outros povoados da rota', 'En {0}: {1}.': 'Em {0}: {1}.', 'Fuentes: ': 'Fontes: ', 'Foto: {0}, {1} ({2})': 'Foto: {0}, {1} ({2})',
  'Abrir la hoja de ruta': 'Abrir o roadbook',
  'la Carretera Austral en moto, de Puerto Montt a Villa O\'Higgins, kilómetro a kilómetro. Hecha en Coyhaique.': 'a Carretera Austral de moto, de Puerto Montt a Villa O\'Higgins, quilômetro a quilômetro. Feita em Coyhaique.',
  'No se pudo cargar el mapa. Revisa tu señal.': 'Não foi possível carregar o mapa. Verifique o sinal.',
  'Bencineras': 'Postos de combustível', 'Alojamientos': 'Hospedagens', 'Talleres': 'Oficinas', 'Ver en Google Maps': 'Ver no Google Maps',
  'Idioma': 'Idioma', 'las 24 horas': '24 horas', 'lunes a domingo': 'segunda a domingo', 'lunes a sábado': 'segunda a sábado', 'lunes a viernes': 'segunda a sexta',
  'Queda fuera de la Ruta 7, a orillas del lago General Carrera; se entra por un camino que sale de la Austral al norte de Puerto Río Tranquilo.':
    'Fica fora da Rota 7, à beira do lago General Carrera; entra-se por uma estrada que sai da Austral ao norte de Puerto Río Tranquilo.',
  'Está sobre la Carretera Austral, al sur de Chaitén, junto a la entrada sur del Parque Pumalín y a las termas de El Amarillo.':
    'Fica na Carretera Austral, ao sul de Chaitén, junto à entrada sul do Parque Pumalín e às termas de El Amarillo.',
  'Está sobre la Carretera Austral, a orillas del lago Yelcho, entre Chaitén y Villa Santa Lucía.': 'Fica na Carretera Austral, à beira do lago Yelcho, entre Chaitén e Villa Santa Lucía.',
  'No hay camino: Puerto Edén está en la isla Wellington y solo se llega por mar.': 'Não há estrada: Puerto Edén fica na ilha Wellington e só se chega por mar.',
},
};
// tr(lg, 'texto {0}', a…): primero TXT, después i18n.js; si no hay traducción queda en español
const tr = (lg, s, ...a) => {
  if (s == null || s === '') return s;
  const r = lg === 'es' ? s : TXT[lg]?.[s] ?? I18N[lg]?.[s] ?? s;
  return a.length ? r.replace(/\{(\d)\}/g, (_, i) => a[i]) : r;
};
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
[['Chile Chico', 'chilechico'], ['Puerto Ingeniero Ibáñez', 'ibanez'], ['Puerto Raúl Marín Balmaceda', 'raulmarin'], ['Palena', 'palena']].forEach(([n, id]) => {
  const r = RAM.find(x => x.id === id), pt = r.pueblos.find(x => x.n === n);
  PAG.push({n, lat:pt.lat, lng:pt.lng, ramal:r, kmRamal:pt.km});
});
// Caseríos sin pueblo en la hoja ni ruta lateral (2026-12-14): su distancia es en línea recta al pueblo de la Austral más cercano
[['Puerto Ramírez', 'futaleufu'], ['Mallín Grande', 'chilechico']].forEach(([n, id]) => {
  const r = RAM.find(x => x.id === id), pt = r.pueblos.find(x => x.n === n);
  PAG.push({n, lat:pt.lat, lng:pt.lng, ramal:r, kmRamal:pt.km});
});
[
  ['Bahía Murta', false, 'Queda fuera de la Ruta 7, a orillas del lago General Carrera; se entra por un camino que sale de la Austral al norte de Puerto Río Tranquilo.', ['Villa Cerro Castillo', 'Puerto Río Tranquilo']],
  ['El Amarillo', true, 'Está sobre la Carretera Austral, al sur de Chaitén, junto a la entrada sur del Parque Pumalín y a las termas de El Amarillo.', ['Chaitén', 'Villa Santa Lucía'], 192],
  ['Puerto Cárdenas', true, 'Está sobre la Carretera Austral, a orillas del lago Yelcho, entre Chaitén y Villa Santa Lucía.', ['Chaitén', 'Villa Santa Lucía'], 212],
  ['Puerto Edén', false, 'No hay camino: Puerto Edén está en la isla Wellington y solo se llega por mar.'],
].forEach(([n, enAustral, texto, tramo, kmAustral]) => {   // tramo: pueblos de la Austral entre los que queda, para buscarle las obras; kmAustral: su km (OSRM desde Chaitén)
  const c = L.pueblos.find(x => x.n === n);
  const base = PAG.filter(x => x.enRuta).sort((a, b) => dist(c, a) - dist(c, b))[0];
  // A Puerto Edén no se llega por tierra: una distancia en línea recta no le sirve a nadie
  const km = Math.round(dist(c, base));
  PAG.push({n, lat:c.lat, lng:c.lng, caserio:{texto, enAustral, base:km < 60 ? base : null, km, kmAustral, tramo:tramo?.map(x => PUEBLOS.find(y => y.n === x).km)}});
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
// Dónde se cruza en barcaza: Caleta La Arena, Hornopirén y Puerto Yungay (km de la hoja, medio km después del embarque)
const MAR = ['Caleta La Arena', 'Hornopirén', 'Puerto Yungay'].map(n => kmDe(n) + .5);
function bencinas(p){
  return B.estaciones.filter(e => dist(p, e) <= 12).sort((a, b) => dist(p, a) - dist(p, b));
}
// Obras del MOP entre el pueblo anterior y el siguiente (km de la hoja)
function obras(p){
  const [desde, hasta] = p.enRuta ? [p.antes?.km ?? 0, p.despues?.km ?? 9999] : p.caserio?.tramo || [];
  return (T.obras || []).filter(o => desde != null ? o.km != null && o.km >= desde && o.km <= hasta
    : o.ramal && (o.ramal === p.desvio?.id || o.ramal === p.ramal?.id || (RAM.find(r => r.id === o.ramal)?.pueblos || []).some(x => x.n === p.n)));
}
const activo = d => (!d.desde || d.desde <= hoy) && (!d.hasta || d.hasta >= hoy);

function lista(items, fila){ return items.length ? '<ul class="lista">' + items.map(fila).join('') + '</ul>' : ''; }
// Teléfonos: la misma función de index.html (separa dos números juntos y arregla los antiguos). Los cortos (133) van tal cual
const telLinks = (() => { const i = html.indexOf('function telNum('), j = html.indexOf('function horarioTxt(');
  if (i < 0 || j < i) throw new Error('No encontré telNum en index.html');
  return Function('esc', html.slice(i, j) + ';return telLinks')(esc); })();
const telHtml = t => !t ? '' : /^\d{3,4}$/.test(t) ? '<a href="tel:' + t + '">' + t + '</a>' : telLinks({tel:t});
const telLink = t => t ? ' · ' + telHtml(t) : '';
const LOS_LAGOS = ['Puerto Montt','Coihuín','La Vara','Senda Sur','Caleta La Arena','Caleta Puelche','Contao','Hornopirén','Caleta Gonzalo','Chaitén','El Amarillo','Puerto Cárdenas','Villa Santa Lucía','Puerto Ramírez','Futaleufú','Palena'];
const regionDe = loc => LOS_LAGOS.includes(loc) ? 'Los Lagos' : loc === 'Puerto Edén' ? 'Magallanes' : 'Aysén';
const gm = l => 'https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(l.n + ', ' + l.loc + ', ' + regionDe(l.loc) + ', Chile');
const filaLugar = (l, lg) => '<li><a class="nombre" href="' + gm(l) + '" target="_blank" rel="noopener">' + esc(l.n) + '</a>'
  + ' <span class="sub">' + esc(subDe(l, lg)) + '</span>' + telLink(l.tel) + '</li>';
const subDe = (l, lg) => { const s = tr(lg, l.sub); return l.cocina ? s + ', ' + [].concat(l.cocina).map(c => tr(lg, c)).join(', ') : s; };

function pagina(p, lg){
  const T_ = (s, ...a) => tr(lg, s, ...a);
  const enlace = n => '<a href="/' + pre(lg) + slug(n) + '/">' + esc(n) + '</a>';
  const url = SITIO + pre(lg) + p.slug + '/';
  const del = L.lugares.filter(l => l.loc === p.n);
  const de = c => del.filter(l => l.cat === c).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  const aloj = de('alojamiento'), comida = de('comida'), taller = de('taller'), ver = de('atractivo'), balsa = de('balsa');
  const est = bencinas(p), foto = fotoDe(p); let ob = obras(p);
  // Bencineras de OpenStreetMap en el pueblo que no informan precios a la CNE (p. ej. Mañihuales): existen, pero sin precio
  const sinCne = L.lugares.filter(l => l.cat === 'bencina' && l.loc === p.n && !est.some(e => dist(l, e) < 2));
  const nBenc = est.length + sinCne.length;
  const horaOsm = h => String(h).replace('24/7', T_('las 24 horas')).replace(/Mo-Su/g, T_('lunes a domingo')).replace(/Mo-Sa/g, T_('lunes a sábado')).replace(/Mo-Fr/g, T_('lunes a viernes'));
  const comb = c => T_(c);   // 93, 95, 97 quedan igual; Diésel → Diesel
  // cerca: el negocio queda en un lugar sin página propia (p. ej. Puerto Sánchez) y se muestra en el pueblo más cercano
  const dest = DEST.filter(d => (d.loc === p.n || d.cerca === p.n) && activo(d));
  const destIds = new Set(dest.map(d => d.id));
  // Emergencias: lo del pueblo y, si falta un tipo, el más cercano aunque esté en otro pueblo
  const numEm = tipo => (EM.numeros.find(x => x.tipo === tipo) || {}).tel || '';
  const emerg = TIPOS_EM.flatMap(([tipo]) => {
    const aqui = EM.items.filter(e => e.tipo === tipo && e.loc === p.n);
    if (aqui.length) return aqui;
    const cerca = EM.items.filter(e => e.tipo === tipo).map(e => ({...e, km:Math.round(dist(p, e))})).sort((a, b) => a.km - b.km)[0];
    return cerca ? [cerca] : [];
  });
  const emHtml = '<p class="emerg-nums">' + EM.numeros.map(x => '<a href="tel:' + x.tel + '"><b>' + x.tel + '</b> ' + esc(T_(x.n)) + '</a>').join('') + '</p>'
    + '<p class="sub">' + T_('Son gratis y funcionan desde cualquier celular en Chile.') + '</p>'
    + TIPOS_EM.map(([tipo, nom]) => { const xs = emerg.filter(e => e.tipo === tipo); return xs.length ? '<h3>' + esc(T_(nom)) + '</h3><ul class="lista">' + xs.map(e =>
      '<li><a class="nombre" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + e.lat + ',' + e.lng + '" target="_blank" rel="noopener">' + esc(e.n) + '</a> <span class="sub">' + esc(T_(e.sub))
      + (e.km != null ? ', ' + esc(T_('en {0}, a {1} km en línea recta', e.loc, e.km)) : '') + '</span>' + telLink(e.tel) + '</li>').join('') + '</ul>' : ''; }).join('')
    + '<p class="sub">' + T_('Ubicaciones de OpenStreetMap: puede faltar alguna. En una emergencia, llama primero.') + '</p>';
  // Buses: dónde se toman y a dónde van
  const busP = BUS.puntos.filter(x => x.loc === p.n), busV = viajesBus(BUS, p.n);
  const busHtml = busV.length ? (busP.length ? '<ul class="lista">' + busP.map(x => '<li><a class="nombre" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + x.lat + ',' + x.lng + '&amp;travelmode=walking" target="_blank" rel="noopener">' + esc(T_(x.n)) + '</a>' + (x.dir ? ' <span class="sub">' + esc(x.dir) + '</span>' : '') + '</li>').join('') + '</ul>'
      : '<p class="sub">' + T_('No tenemos el punto de salida: pregúntale a la empresa dónde se toma.') + '</p>')
    + '<ul class="lista">' + busV.map(v => '<li><b>' + esc(T_('A {0}', T_(v.a))) + '</b> <span class="sub">' + [esc(v.e.n), esc(diasBus(v.dias, lg, T_)), v.pasa.length ? esc(T_('Pasa por {0}', v.pasa.join(', '))) : '', v.viene ? esc(T_('Viene de {0}: reserva y pregunta a qué hora pasa', v.viene)) : '', v.nota ? esc(T_(v.nota)) : ''].filter(Boolean).join('. ') + '.</span> '
      + [v.e.wa && '<a href="https://wa.me/' + v.e.wa + '" target="_blank" rel="noopener">WhatsApp</a>', v.e.tel && '<a href="tel:' + v.e.tel + '">' + T_('Llamar') + '</a>', v.e.web && '<a href="' + esc(v.e.web) + '" target="_blank" rel="noopener">' + T_('Sitio web') + '</a>'].filter(Boolean).join(' · ') + '</li>').join('') + '</ul>'
    + '<p class="sub">' + T_('Los días cambian por temporada y feriados: confirma la hora y el cupo con la empresa. Datos del {0}.', fecha(BUS.revisado, lg)) + ' <a href="' + BUS.fuente + '" target="_blank" rel="noopener">' + T_('Fuente') + '</a></p>' : '';
  // Mapa del pueblo: [lat, lng, capa, nombre, detalle, teléfono, destacado]
  const pin = (l, capa, det) => [l.lat, l.lng, capa, l.n, det || '', telHtml(l.tel), destIds.has(l.id) ? ((dest.find(d => d.id === l.id).fotos || []).length ? l.id : 1) : 0];
  const PINES = [
    ...sinCne.map(l => [l.lat, l.lng, 'bencina', l.n, T_(l.aviso || 'No informa precios a la CNE') + (l.horario ? ' · ' + horaOsm(l.horario) : ''), telHtml(l.tel), 0]),
    ...est.map(e => [e.lat, e.lng, 'bencina', MARCA[e.marca] || e.nombre,
      e.comb.slice().sort((a, b) => ORDEN_COMB.indexOf(a.t) - ORDEN_COMB.indexOf(b.t)).map(c => comb(c.t) + ' $' + fmt(c.precio, lg)).join(' · '), '', 0]),
    ...aloj.map(l => pin(l, 'alojamiento', T_(l.sub))),
    ...taller.map(l => pin(l, 'taller', l.desc ? T_(l.sub) + ': ' + T_(l.desc) : T_(l.sub))),
    ...comida.map(l => pin(l, 'comida', subDe(l, lg))),
    ...busP.map(x => [x.lat, x.lng, 'bus', T_(x.n), x.dir || '', '', 0]),
    ...emerg.filter(e => e.loc === p.n).map(e => [e.lat, e.lng, e.tipo, e.n, T_(e.sub), telHtml(e.tel || numEm(e.tipo)), 0]),
  ].filter(x => x[0] != null);

  // Dónde queda
  let queda;
  if (p.enRuta) {
    queda = p.km === 0 ? T_('{0} es el <b>km 0</b> de la Carretera Austral (Ruta 7): aquí empieza la ruta.', esc(p.n))
      : T_('{0} está en el <b>km {1}</b> de la Carretera Austral (Ruta 7), contando desde el km 0 de Puerto Montt.', esc(p.n), p.km);
    const tramo = [];
    if (p.antes) tramo.push(T_('Al norte: {0}, a {1} km.', enlace(p.antes.n), p.km - p.antes.km));
    if (p.despues) tramo.push(T_('Al sur: {0}, a {1} km.', enlace(p.despues.n), p.despues.km - p.km));
    queda += ' ' + tramo.join(' ');
  } else if (p.desvio) {
    const d = p.desvio;
    queda = T_('{0} queda fuera de la Ruta 7, en un desvío: ', esc(p.n)) + (d.desde === d.hasta
      ? T_('{0} km desde {1} (ida, y la misma vuelta).', d.a, enlace(d.desde))
      : T_('{0} km desde {1} y {2} km hasta {3}.', d.a, enlace(d.desde), d.b, enlace(d.hasta)));
  } else if (p.caserio) {
    const c = p.caserio;
    queda = esc(T_(c.texto)) + (c.base ? T_(' El pueblo de la hoja de ruta más cercano es {0}, a unos {1} km en línea recta.', enlace(c.base.n), c.km) : '');
  } else {
    const r = p.ramal;
    queda = T_('{0} queda en la {1}, a {2} km de {3}', esc(p.n), esc(T_(r.ruta)), p.kmRamal, enlace(r.desde))
      + (r.ripio != null ? T_(' ({0} % de ripio en ese camino, según OpenStreetMap).', r.ripio) : '.');
  }
  const tramos = p.enRuta ? TRAMOS.filter(t => t.a === p.n || t.b === p.n) : [];
  const tramosHtml = tramos.map(t => '<div class="tramo"><h3>' + T_('{0} a {1}: {2} km, {3} % ripio', esc(t.a), esc(t.b), kmDe(t.b) - kmDe(t.a), t.ripio)
    + '</h3><p class="sub">' + T_('Dificultad {0} · mejor época: {1}', esc(T_(t.dif).toLowerCase()), esc(T_(t.temp))) + '</p>'
    + lista(t.ojo, o => '<li>' + esc(T_(o)) + '</li>') + '</div>').join('');

  // Bencina
  const comoLlegar = (lat, lng) => '<a href="https://www.google.com/maps/dir/?api=1&amp;destination=' + lat + ',' + lng + '" target="_blank" rel="noopener">' + T_('Cómo llegar') + '</a>';
  let benc = '';
  if (nBenc) {
    benc = est.map(e => {
      const c = [...e.comb].sort((a, b) => ORDEN_COMB.indexOf(a.t) - ORDEN_COMB.indexOf(b.t));
      const soloDiesel = c.length && c.every(x => x.t === 'Diésel');
      const f = c.map(x => x.fecha).sort().pop();
      return '<div class="estacion"><h3>' + esc(MARCA[e.marca] || e.nombre) + ' · ' + esc(e.direccion) + '</h3>'
        + (soloDiesel ? '<p class="ojo">' + T_('Solo diésel: no hay gasolina.') + '</p>' : '')
        + '<p class="precios">' + c.map(x => '<span><b>' + esc(comb(x.t)) + '</b> $' + fmt(x.precio, lg) + '</span>').join('') + '</p>'
        + '<p class="sub">' + T_('Precio informado a la CNE el {0}.', fecha(f, lg)) + ' ' + comoLlegar(e.lat, e.lng) + '</p></div>';
    }).join('') + sinCne.map(l => '<div class="estacion"><h3>' + esc(l.n) + '</h3>'
      + (l.aviso ? '<p class="ojo">' + esc(T_(l.aviso)) + '</p>' : '')
      + '<p class="sub">' + T_('Esta bencinera no informa precios a la CNE') + (l.horario ? T_('. Horario en OpenStreetMap: {0}', esc(horaOsm(l.horario))) : '') + (l.confirmada ? '. ' : T_('. Confirma antes de contar con ella. '))
      + comoLlegar(l.lat, l.lng) + '</p></div>').join('');
  } else benc = '<p class="ojo">' + T_('No hay bencinera registrada en {0}. Carga antes de llegar.', esc(p.n)) + '</p>';

  // Obras: el nombre y el tramo de cada obra quedan como los publica el MOP
  const obSin = ob.filter(o => !(o.restricciones || []).length).length; ob = ob.filter(o => (o.restricciones || []).length);
  const obHtml = (ob.length ? ob.map(o => '<div class="obra"><h3>' + esc(o.nombre) + '</h3><p class="sub">' + esc(o.tramo) + (o.km != null ? ' · km ' + o.km : '') + ' · ' + esc(o.obra) + '</p>'
    + lista(o.restricciones || [], r => '<li>' + (r.tipo === 'corte' ? '<b>' + T_('Corte') + '</b>' : r.tipo === 'diferido' ? '<b>' + T_('Tránsito diferido') + '</b>' : '<b>' + esc(r.tipo) + '</b>')
      + ', ' + esc(T_(r.diasTexto || '')) + (r.inicio ? T_(', de {0} a {1}', esc(r.inicio), esc(r.fin)) : '')
      + (r.esperaMaxima ? T_('; espera de hasta {0} min', r.esperaMaxima) : '') + (r.vigenteDesde > hoy ? T_(' (<b>desde el {0}</b>', fecha(r.vigenteDesde, lg)) + (r.vigenteHasta ? T_(' hasta el {0}', fecha(r.vigenteHasta, lg)) : '') + ')' : r.vigenteHasta ? T_(' (hasta el {0})', fecha(r.vigenteHasta, lg)) : '') + '.</li>')
    + '</div>').join('') : '<p>' + T_('Sin cortes ni tránsito diferido en este tramo según la planilla del MOP.') + '</p>')
    + (obSin ? '<p class="sub">' + (obSin === 1 ? T_('Además hay 1 obra sin restricción de tránsito informada.') : T_('Además hay {0} obras sin restricción de tránsito informada.', obSin)) + '</p>' : '');
  const vencida = T.venceEl && T.venceEl < hoy;
  const obFuente = '<p class="sub">' + T_('Fuente: {0}, planilla emitida el {1}', esc(T_(T.fuente)), fecha(T.emitidaEl, lg)) + (T.venceEl ? T_(', vigente hasta el {0}', fecha(T.venceEl, lg)) : '') + '. '
    + (vencida ? '<b>' + T_('La planilla ya venció: confirma en la fuente antes de salir.') + '</b> ' : '')
    + T_('Revisado el {0}.', fecha(T.generado, lg)) + ' <a href="' + esc(T.url) + '" target="_blank" rel="noopener">' + T_('Ver la fuente') + '</a>.</p>';

  // Lo que más se busca, arriba: barcaza, clima, bencina, obras y dormir
  const cruce = BARC.find(c => c.loc === p.n), per = cruce && cruce.periodos.find(x => x.desde <= hoy && hoy <= x.hasta);
  const hayBencina = n => { const c = L.pueblos.find(x => x.n === n); return L.lugares.some(l => l.cat === 'bencina' && l.loc === n && !l.aviso) || (c && bencinas(c).some(e => e.comb.some(x => x.t !== 'Diésel'))); };
  // [pueblo, km por tierra, si hay que cruzar en barcaza]. Las que piden barcaza van al final
  const cercanas = () => { const km = p.enRuta ? p.km : p.caserio?.kmAustral; if (km == null) return [];
    const ruta = [...PUEBLOS, ...PAG.filter(x => x.caserio?.kmAustral).map(x => ({n:x.n, km:x.caserio.kmAustral}))].sort((x, y) => x.km - y.km).filter(x => x.n !== p.n && hayBencina(x.n)), xs = [];
    const mar = x => MAR.some(m => m > Math.min(x, km) && m < Math.max(x, km));
    const an = ruta.filter(x => x.km < km).pop(), de = ruta.find(x => x.km > km);
    [an, de].forEach(x => x && xs.push([x.n, Math.abs(x.km - km), mar(x.km)]));
    D.filter(d => hayBencina(d.n)).forEach(d => { if (d.desde === p.n) xs.push([d.n, d.a]); else if (d.hasta === p.n) xs.push([d.n, d.b]); });
    return xs.sort((x, y) => (x[2] || 0) - (y[2] || 0) || x[1] - y[1]).slice(0, 2); };
  const conGasolina = est.some(e => e.comb.some(x => x.t !== 'Diésel')) || sinCne.some(l => !l.aviso);
  const cer = conGasolina ? [] : cercanas(), barcaza = x => x[2] ? T_(' más el cruce en barcaza') : '';
  const espera = obras(p).map(o => Math.max(0, ...(o.restricciones || []).filter(x => (!x.vigenteDesde || x.vigenteDesde <= hoy) && (!x.vigenteHasta || x.vigenteHasta >= hoy)).map(x => x.esperaMaxima || 0))).filter(Boolean);
  const corte = obras(p).some(o => (o.restricciones || []).some(x => x.tipo === 'corte' && (!x.vigenteDesde || x.vigenteDesde <= hoy) && (!x.vigenteHasta || x.vigenteHasta >= hoy)));
  const planillaVence = T.venceEl && T.venceEl < hoy;
  const respuestas = '<dl class="resp">' + [
    cruce && ['barcaza', 'Barcaza', per ? T_('{0} salidas al día a {1}, de {2} a {3}. Gratis y sin reserva.', per.ida.length, esc(cruce.b), per.ida[0], per.ida.at(-1)) + ' <b id="prox"></b>' : T_('Confirma el horario con la naviera.')],
    ['clima', 'Clima ahora', '<span id="clima-ahora">' + T_('Buscando el clima…') + '</span>'],
    ['bencina', 'Bencina', conGasolina ? T_('Sí hay') + ': ' + nBenc : (nBenc ? T_('Solo diésel.') : T_('No hay.')) + (cer.length ? ' ' + T_('Más cercana: {0}, a {1} km', enlace(cer[0][0]), cer[0][1]) + barcaza(cer[0]) + (cer[1] ? T_('; después {0}, a {1} km', enlace(cer[1][0]), cer[1][1]) + barcaza(cer[1]) : '') + '.' : '')],
    !planillaVence && ['obras', 'Obras hoy', (corte ? '<b>' + T_('Corte') + '.</b> ' : '') + (espera.length ? T_(espera.length === 1 ? '1 obra con espera, hasta {0} min.' : '{1} obras con espera, la más larga de hasta {0} min.', Math.max(...espera), espera.length) : corte ? '' : T_('Sin esperas informadas.'))],
    ['dormir', 'Dormir', aloj.length ? (aloj.length === 1 ? T_('1 alojamiento') : T_('{0} alojamientos', aloj.length)) : T_('Sin alojamiento registrado.')],
  ].filter(Boolean).map(x => '<div><dt><a href="#' + x[0] + '">' + T_(x[1]) + '</a></dt><dd>' + x[2] + '</dd></div>').join('') + '</dl>';
  const horas = (de, xs, id) => '<div><h3>' + T_('Desde {0}', esc(de)) + '</h3><ul class="horas"' + (id ? ' id="' + id + '"' : '') + '>' + xs.map(h => '<li><time>' + h + '</time></li>').join('') + '</ul></div>';
  const barcazaHtml = cruce ? (per ? '<div class="cruce">' + horas(cruce.a, per.ida, 'ida') + horas(cruce.b, per.vuelta) + '</div><p>' + T_('Horario del {0} al {1}.', fecha(per.desde, lg), fecha(per.hasta, lg)) + ' ' + esc(T_(per.nota)) + '</p>'
      : '<p class="ojo">' + T_('El horario publicado ya venció: confírmalo con la naviera antes de salir.') + '</p>')
    + '<p>' + T_('No se paga ni se reserva: subes por orden de llegada. Preséntate 60 minutos antes y lleva tu carnet o pasaporte.') + '</p>'
    + '<p><a class="boton wa" href="https://wa.me/' + cruce.whatsapp + '" target="_blank" rel="noopener">' + T_('Preguntar a la naviera') + '</a></p>'
    + '<p class="sub">' + T_('Los horarios pueden cambiar por el clima. Fuente: {0}, revisado el {1}.', '<a href="' + esc(cruce.fuente) + '" target="_blank" rel="noopener">' + esc(cruce.operador) + '</a>', fecha(cruce.revisado, lg)) + '</p>' : '';
  const climaHtml = '<div id="clima-det"><p>' + T_('Buscando el clima…') + '</p></div><p class="sub">' + T_('Pronóstico: {0}. Mediciones: Dirección Meteorológica de Chile y Aviation Weather Center.', '<a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>') + '</p>';
  const CLIMA_TXT = {cod:Object.fromEntries(Object.entries({T:'Tormenta', N:'Nieve', A:'Aguanieve', LF:'Lluvia fuerte', L:'Lluvia', LL:'Llovizna', B:'Niebla', C:'Nublado', P:'Algo nublado', D:'Despejado', S:'Sin lluvia'}).map(([k, v]) => [k, T_(v)])),
    medido:T_('Medido en {0} a las {1}'), pron:T_('Pronóstico para esta hora'), viento:T_('viento {0} km/h'), prox:T_('Próximas horas'), falla:T_('No se pudo cargar el clima. Revisa tu señal.'), salida:T_('Próxima salida: {0}')};

  // Destacados primero. El saludo de WhatsApp va en español: lo lee el negocio
  const destHtml = dest.map(d => { const l = L.lugares.find(x => x.id === d.id) || {n:d.nombre, sub:'', loc:p.n};
    const x = (lg !== 'es' && d[lg]) || {};
    const wa = d.whatsapp ? 'https://wa.me/' + String(d.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent('Hola, vengo de Ruta 7 Moto (https://ruta7moto.cl/) y quería consultar por ' + d.nombre + '.') : '';
    const ver = '/' + pre(lg) + '?ficha=' + encodeURIComponent(d.id), f0 = (d.fotos || [])[0];
    return '<article class="destacado">' + (f0 ? '<a class="foto" href="' + ver + '" tabindex="-1" aria-hidden="true"><img src="/' + esc(f0) + '" alt="" loading="lazy" width="640" height="400"' + (d.foco ? ' style="object-position:' + esc(d.foco) + '"' : '') + '></a>' : '') + '<div class="d-in"><h3>' + esc(d.nombre) + '</h3><p class="sub">' + esc(T_(l.sub)) + (d.loc !== p.n ? T_(' · queda en <b>{0}</b>', esc(d.loc)) : '') + (d.horario ? ' · ' + esc(x.horario || d.horario) : '') + '</p>'
      + (d.desc ? '<p class="txt">' + esc(x.desc || d.desc) + '</p>' : '')
      + '<div class="acc-d">' + (wa ? '<a class="boton wa wa-d" href="' + wa + '" target="_blank" rel="noopener" data-wa="' + esc(d.id) + '">' + T_('Escribir por WhatsApp') + '</a>' : '') + '<a class="boton" href="' + ver + '">' + T_('Ver ficha completa') + '</a></div></div></article>'; }).join('');
  // La hoja abierta en este pueblo (index.html entiende ?pueblo=)
  // Los que no tienen casilla en la hoja (Puerto Edén, El Amarillo…) la abren desde el principio
  const enHoja = p.enRuta || leer('data/ramales.json').ramales.some(r => r.pueblos.some(x => x.n === p.n && x.lat != null));
  if (!enHoja && lg === 'es') console.log('sin casilla en la hoja:', p.n);
  const irHoja = enHoja ? '<a class="ir" href="/' + pre(lg) + '?pueblo=' + p.slug + '">' + T_('Ver {0} en la hoja de ruta', esc(p.n)) + '</a>'
    : '<a class="ir" href="' + inicio(lg) + '#hoja">' + T_('Abrir la hoja de ruta') + '</a>';
  const sinDest = xs => xs.filter(l => !destIds.has(l.id));
  // Listas largas plegadas: el texto queda en la página, pero no hay que pasar 90 nombres para llegar a lo demás
  const plegada = (xs, uno, varios, fila) => xs.length > 6 ? '<details class="mas"><summary>' + cuenta(xs.length, uno, varios) + '</summary>' + lista(xs, fila) + '</details>' : lista(xs, fila);

  const nAloj = aloj.length, nCom = comida.length, nTal = taller.length;
  const cuenta = (n, uno, varios, cero) => n ? (n === 1 ? T_(uno) : T_(varios, n)) : T_(cero);
  const partes = [est.length ? cuenta(est.length, '1 bencinera con precio CNE', '{0} bencineras con precio CNE') : sinCne.length ? T_('bencinera sin precio CNE') : T_('sin bencinera'),
    cuenta(nAloj, '1 alojamiento', '{0} alojamientos', 'sin alojamiento registrado'), cuenta(nTal, '1 taller', '{0} talleres', 'sin taller registrado'),
    cuenta(nCom, '1 lugar para comer', '{0} lugares para comer', 'sin lugar para comer registrado')];
  const titulo = T_(cruce ? '{0}: horarios de la barcaza, clima y bencina' : '{0}: qué hacer, clima, bencina y dónde dormir', p.n);
  const desc = (cruce ? T_('Horarios de la barcaza {0}–{1}, clima de hoy, bencina más cercana y dónde dormir. ', cruce.a, cruce.b) : '')
    + (p.enRuta ? T_('{0}, km {1} de la Carretera Austral: {2}. Obras del MOP y km al pueblo siguiente.', p.n, p.km, partes.join(', '))
    : T_('{0}, Carretera Austral: {1}. Obras del MOP y km al pueblo siguiente.', p.n, partes.join(', ')));

  const ld = {'@context':'https://schema.org', '@graph':[
    {'@type':'BreadcrumbList', itemListElement:[{'@type':'ListItem', position:1, name:T_('Ruta 7 en moto'), item:SITIO + inicio(lg).slice(1)},
      {'@type':'ListItem', position:2, name:p.n, item:url}]},
    {'@type':'WebPage', '@id':url, url, name:titulo, description:desc, inLanguage:lg, dateModified:hoy,
      isPartOf:{'@id':SITIO + '#web'}, about:{'@type':'Place', name:T_(regionDe(p.n) === 'Los Lagos' ? '{0}, Región de Los Lagos, Chile' : regionDe(p.n) === 'Magallanes' ? '{0}, Región de Magallanes, Chile' : '{0}, Región de Aysén, Chile', p.n),
        geo:{'@type':'GeoCoordinates', latitude:p.lat, longitude:p.lng}}, ...(foto ? {primaryImageOfPage:SITIO + foto.src.replace(/^\//, '')} : {})},
  ]};

  // Qué hacer: investigado en sitios oficiales, blogs y foros de motoqueros (data/que-hacer.json); lo no confirmado se marca
  const qh0 = QH.find(x => x.loc === p.n), qx = qh0 && lg !== 'es' && qh0[lg];
  const qh = qh0 && qx ? {...qh0, resumen:qx.resumen || qh0.resumen, actividades:qh0.actividades.map((a, i) => ({...a, ...((qx.actividades || [])[i] || {})}))} : qh0;
  const dominio = u => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  const porConfirmar = '<span class="pc">' + T_('Por confirmar') + '</span>';
  const qhHtml = qh ? (qh.resumen ? '<p>' + esc(qh.resumen) + '</p>' : '') + lista(qh.actividades, a => '<li><b>' + esc(a.t) + '</b>'
      + (a.verificar ? ' ' + porConfirmar : '') + '<br>' + esc(a.d)
      + (a.km != null || a.ripio ? '<br><span class="sub">' + [a.km != null ? T_('a unos {0} km', a.km) : '', a.ripio ? T_('camino de ripio') : ''].filter(Boolean).join(', ') + '</span>' : '')
      + (a.fuentes.length ? '<br><span class="sub">' + T_('Fuente: ') + a.fuentes.slice(0, 2).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(dominio(u)) + '</a>').join(', ') + '</span>' : '') + '</li>')
    + '<p class="sub">' + T_('Recopilado de sitios oficiales, blogs de viaje y foros de motoqueros. Lo marcado {0} conviene preguntarlo en el pueblo. ¿Sabes algo que falte? Escribe a {1}.',
      porConfirmar, '<a href="mailto:contacto@ruta7moto.cl">contacto@ruta7moto.cl</a>') + '</p>' : '';

  const otros = PAG.filter(x => x !== p);
  const seccion = (id, h, cuerpo) => cuerpo ? '<section id="' + id + '"><h2>' + h + '</h2>' + cuerpo + '</section>' : '';
  const alternas = IDIOMAS.map(l => '<link rel="alternate" hreflang="' + l + '" href="' + SITIO + pre(l) + p.slug + '/">').join('\n')
    + '\n<link rel="alternate" hreflang="x-default" href="' + p.url + '">';
  const idiomas = '<span class="idiomas" aria-label="' + T_('Idioma') + '">' + IDIOMAS.map(l => '<a href="/' + pre(l) + p.slug + '/" hreflang="' + l + '" lang="' + l + '"'
    + (l === lg ? ' aria-current="true"' : '') + '>' + l.toUpperCase() + '</a>').join('') + '</span>';
  const MAPA_TXT = {nombre:{bencina:T_('Bencineras'), alojamiento:T_('Alojamientos'), taller:T_('Talleres'), comida:T_('Dónde comer'), bus:T_('Buses'), emergencia:T_('Emergencias')},
    destacado:T_('Destacado'), gmaps:T_('Ver en Google Maps'), llegar:T_('Cómo llegar'), sinMapa:T_('No se pudo cargar el mapa. Revisa tu señal.')};

  return `<!doctype html>
<html lang="${lg}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://gc.zgo.at; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org https://*.tile.openstreetmap.org https://cdnjs.cloudflare.com https://ruta7moto.goatcounter.com; connect-src 'self' https://ruta7.146-181-35-77.sslip.io https://api.bencinaenlinea.cl https://ruta7moto.goatcounter.com; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} | Ruta 7 Moto</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
${alternas}
<meta name="theme-color" content="#0F1612">
<link rel="icon" href="/compartir/icono-192.png">
<link rel="apple-touch-icon" href="/compartir/icono-180.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ruta 7 Moto">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${foto ? SITIO + esc(foto.src.replace(/^\//, '')) : SITIO + 'compartir/tarjeta.jpg'}">
<meta property="og:locale" content="${OG[lg]}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark;--papel:#141D18;--sup:#1C2822;--tinta:#EDF0EA;--tinta-2:#BAC4BC;--regla:#34443B;--rojo:#FF8A80;--lago:#7FD8E3;--verde:#0B6B3A;--oro:#F2C230;--f:"Bricolage Grotesque",system-ui,sans-serif}
*{box-sizing:border-box}
html{scroll-behavior:smooth;overflow-x:clip}
[id]{scroll-margin-top:72px}
body{margin:0;background:var(--papel);color:var(--tinta);font:400 17px/1.55 var(--f);overflow-x:clip}
a{color:var(--lago);text-underline-offset:3px}
:focus-visible{outline:3px solid var(--oro);outline-offset:3px}
.cab{position:sticky;top:0;z-index:1200;background:#0F1612;border-bottom:2px solid var(--tinta);min-height:56px;padding:6px 16px;display:flex;align-items:center;gap:12px}
.marca{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff;background:var(--verde);border-radius:5px;padding:4px 14px 4px 6px;box-shadow:inset 0 0 0 2px var(--verde),inset 0 0 0 3.5px #fff;white-space:nowrap}
.marca svg{width:30px;height:35px;flex:none}
.marca b{font:800 1.15rem/1 var(--f);font-stretch:112%;text-transform:uppercase}
.idiomas{display:flex;margin-left:auto}
.idiomas a{display:grid;place-items:center;min-width:40px;min-height:44px;font-size:14px;font-weight:700;color:var(--tinta-2);text-decoration:none}
.idiomas a[aria-current]{color:var(--tinta);text-decoration:underline;text-decoration-thickness:2px}
main{max-width:1080px;margin:0 auto;padding:0 16px 56px}
.migas{font-size:15px;color:var(--tinta-2);margin:14px 0 10px}
.cabeza{display:grid;gap:22px}.texto{margin:18px 0 16px}
h1{font-size:clamp(2.7rem,9vw,4.6rem);line-height:.95;margin:0;font-stretch:78%;font-weight:800;letter-spacing:-.01em;text-wrap:balance}
h1 small{display:block;margin-top:10px;font-size:1.1rem;line-height:1.35;font-weight:500;font-stretch:100%;letter-spacing:0;color:var(--tinta-2)}
h2{font-size:clamp(1.6rem,4vw,2.1rem);line-height:1.1;margin:44px 0 14px;font-stretch:80%;font-weight:800}
h3{font-size:1.1rem;line-height:1.3;margin:0 0 4px}
figure{margin:0}
.cabeza img{width:100%;aspect-ratio:16/10;object-fit:cover;display:block;border-radius:8px;height:auto}
figcaption,.sub{font-size:15px;color:var(--tinta-2)}
figcaption{margin-top:6px;font-size:13px}
.lead{font-size:1.15rem;margin:0 0 12px}
.ojo{color:var(--rojo);font-weight:700;margin:4px 0}
.ir{display:flex;align-items:center;justify-content:center;min-height:56px;padding:12px 22px;border-radius:8px;background:var(--oro);color:#141D18;font-weight:800;font-size:1.15rem;line-height:1.2;text-align:center;text-decoration:none}
.ir:hover{background:#FFD75A}
.resp{margin:0 0 18px;border-top:1px solid var(--regla)}
.resp div{display:grid;grid-template-columns:6.4rem 1fr;gap:12px;padding:11px 0;border-bottom:1px solid var(--regla)}
.resp dt a{color:var(--tinta-2);font-weight:600;text-decoration:none}.resp dt a:hover{text-decoration:underline}
.resp dd{margin:0;font-weight:600}.resp #prox{color:var(--oro)}
.cruce{display:grid;gap:18px 36px;margin-bottom:14px}
.horas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:8px 0 0;padding:0;list-style:none}
.horas li{padding:10px 0;border-radius:6px;background:var(--sup);text-align:center;font-weight:700;font-size:1.15rem;font-variant-numeric:tabular-nums}
.horas .pasada{opacity:.5;font-weight:500}.horas .sigue{background:var(--oro);color:#141D18}
.cl-hoy{font-size:1.3rem;font-weight:700;margin:0}.cl-horas{display:flex;overflow-x:auto;gap:22px;margin:12px 0;padding:0 0 6px;list-style:none}
.cl-horas li{flex:none;min-width:76px}.cl-horas b{display:block;font-size:1.25rem;font-variant-numeric:tabular-nums}.cl-horas span{display:block;font-size:14px;color:var(--tinta-2)}
.precios{display:flex;flex-wrap:wrap;gap:6px 22px;margin:6px 0;font-size:1.2rem;font-variant-numeric:tabular-nums}
.precios b{color:var(--tinta-2);font-weight:600;font-size:1rem}
.estacion,.obra,.tramo{padding:14px 0;border-bottom:1px solid var(--regla)}
.estacion p,.obra p,.tramo p{margin:2px 0}.obra .lista{margin:4px 0 0}.obra .lista li{padding:5px 0;border:0}
.dest{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));align-items:start}
.destacado{border:2px solid var(--oro);border-radius:8px;overflow:hidden;background:var(--sup)}
.destacado>a.foto{display:block}
.destacado img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover}
.destacado .d-in{padding:14px 16px 16px}
.destacado h3{font-size:1.45rem;font-stretch:82%;font-weight:800;line-height:1.1}
.destacado .txt{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:6px 0 14px}
.destacado .sub{margin:4px 0}
.acc-d{display:flex;flex-wrap:wrap;gap:10px}
.boton{display:inline-flex;align-items:center;min-height:46px;padding:8px 14px;font-stretch:88%;border-radius:6px;background:var(--oro);color:#141D18;text-decoration:none;font-weight:800}
.boton.wa{background:#1F7A4D;color:#fff}
.boton.wa-d{background:#25D366;color:#06270F}
@media (max-width:640px){.acc-d .boton{flex:1 1 100%;justify-content:center}}
.lista{padding:0;margin:6px 0;list-style:none}
.lista li{margin:0;padding:10px 0;border-bottom:1px solid var(--regla)}
.nombre{font-weight:700}
details.mas{border-top:1px solid var(--regla);border-bottom:1px solid var(--regla)}
details.mas summary{cursor:pointer;min-height:52px;display:flex;align-items:center;font-weight:700;color:var(--tinta)}
details.mas summary::after{content:"";width:9px;height:9px;margin-left:auto;margin-right:6px;border:solid currentColor;border-width:0 2px 2px 0;rotate:45deg}
details.mas[open] summary::after{rotate:225deg}
.pc{display:inline-block;background:#3B3214;color:#F6DC8A;font-size:13px;font-weight:700;padding:1px 7px;border-radius:3px}
.pueblos{columns:2;gap:24px;padding:0;list-style:none}.pueblos a{display:inline-flex;align-items:center;min-height:42px}
.pie{background:#0B110E;color:var(--tinta-2);padding:28px 16px;font-size:15px}
.pie a{color:var(--tinta)}
.pie div{max-width:1048px;margin:0 auto}
#mapa{height:380px;margin:8px 0 6px;border-radius:8px;background:#26332D;filter:brightness(.92)}
@media (min-width:700px){.pueblos{columns:4}#mapa{height:480px}}
@media (min-width:860px){.cruce{grid-template-columns:1fr 1fr}.cabeza{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:36px;align-items:center}.ir{display:inline-flex}.texto{max-width:72ch}}
.pin{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--pc);border:2px solid #fff;box-shadow:0 1px 4px rgb(0 0 0 / .45)}
.emerg-nums{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.emerg-nums a{padding:10px 14px;border-radius:8px;background:#B3261E;color:#fff;text-decoration:none;font-weight:600}.emerg-nums b{font-size:1.2em}
.pin svg{width:15px;height:15px}
.pin-salud{background:#fff;border:1.5px solid #D11A1A}.pin-salud svg{width:18px;height:18px}
.pin-prem{position:relative;width:46px;height:46px;border:0;outline:3px solid #E8B923}.pin-prem svg{width:21px;height:21px}.pin-prem img{position:absolute;inset:0;width:100%;height:100%;border-radius:50%}
.grupo{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--pc);color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgb(0 0 0 / .45);font:700 13px/1 var(--f)}
.leaflet-container a{color:#0F7F8C}.leaflet-control-layers,.leaflet-popup-content{color:#1E2124;color-scheme:light}
.leaflet-popup-content{font:15px/1.4 "Bricolage Grotesque",system-ui,sans-serif;margin:10px 12px}
.leaflet-popup-content b{display:block}.leaflet-popup-content .t{display:block;color:#575C61;font-size:13px}
.leaflet-popup-content .acc{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px}
.leaflet-control-layers label{font:15px "Bricolage Grotesque",system-ui,sans-serif}
</style>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" integrity="sha512-h9FcoyWjHcOcmEVkxOfTLnmZFWIH0iZhZT1H2TbOq55xssQGEJHEaIm+PgoUaZbRvQTNTluNOEfb1ZRy6D3BOw==" crossorigin="anonymous">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css" integrity="sha512-mQ77VzAakzdpWdgfL/lM1ksNy89uFgibRQANsNneSTMD/bj0Y/8+94XMwYhnbzx8eki2hrbPpDm0vD0CiT2lcg==" crossorigin="anonymous">
</head>
<body>
<header class="cab"><a class="marca" href="${inicio(lg)}"><svg viewBox="0 0 40 46" aria-hidden="true"><path d="M3 3H37V20C37 33 28 40 20 44C12 40 3 33 3 20Z" fill="#fff" stroke="#1E2124" stroke-width="2.5"/><text x="20" y="13" text-anchor="middle" font-family="Bricolage Grotesque, Arial, sans-serif" font-weight="800" font-size="7.5" fill="#1E2124" letter-spacing=".6">RUTA</text><text x="20" y="35" text-anchor="middle" font-family="Bricolage Grotesque, Arial, sans-serif" font-weight="800" font-size="23" fill="#1E2124">7</text></svg><b>Ruta 7 Moto</b></a>${idiomas}</header>
<main>
<p class="migas"><a href="${inicio(lg)}">${T_('Ruta 7 en moto')}</a> › ${esc(p.n)}</p>
<div class="cabeza"><div><h1>${esc(p.n)}<small>${esc(titulo.replace(p.n, '').trim().replace(/^[,:]\s*/, '').replace(/^./, c => c.toUpperCase()))}</small></h1>
<div class="texto"><p class="lead">${queda}</p>
${p.texto ? '<p>' + esc(T_(p.texto)) + '</p>' : ''}
${p.fuentes ? '<p class="sub">' + T_('Fuentes: ') + p.fuentes.map(f => '<a href="' + esc(f.u) + '" target="_blank" rel="noopener">' + esc(f.t) + '</a>').join(', ') + '</p>' : ''}
${respuestas}</div>
${irHoja}</div>
${foto ? '<figure><img src="' + esc(foto.src) + '" alt="' + esc(p.n) + '" width="960" height="540" fetchpriority="high"><figcaption>' + T_('Foto: {0}, {1} ({2})', esc(foto.autor), esc(foto.licencia), '<a href="' + esc(foto.fuente) + '" target="_blank" rel="noopener">Wikimedia Commons</a>') + '</figcaption></figure>' : ''}</div>
${seccion('barcaza', T_('Horarios de la barcaza') + (cruce ? ' ' + esc(cruce.a) + '–' + esc(cruce.b) : ''), barcazaHtml)}
${seccion('clima', T_('Clima en {0}', esc(p.n)), climaHtml)}
${seccion('destacados', T_('Destacados en {0}', esc(p.n)), destHtml && '<div class="dest">' + destHtml + '</div>')}
${seccion('que-hacer', T_('Qué hacer en {0}', esc(p.n)), qhHtml)}
${seccion('bencina', T_('Bencina en {0}', esc(p.n)), benc + '<p class="sub">' + T_('Precios de {0}, revisados el {1}. En la {2} calculas si te alcanza el estanque hasta la próxima.',
  '<a href="https://bencinaenlinea.cl/" target="_blank" rel="noopener">Bencina en Línea (CNE)</a>', fecha(B.generado, lg), '<a href="' + inicio(lg) + '#hoja">' + T_('hoja de ruta') + '</a>') + '</p>')}
${seccion('obras', T_('Obras y esperas cerca de {0}', esc(p.n)), obHtml + obFuente)}
${PINES.length ? '<section id="en-el-mapa"><h2>' + T_('{0} en el mapa', esc(p.n)) + '</h2><div id="mapa" role="region" aria-label="' + esc(T_('Mapa de {0} con bencineras, alojamientos, talleres y lugares para comer', p.n)) + '"></div><p class="sub">' + T_('Muestra u oculta cada tipo arriba a la derecha del mapa. Mapa: © colaboradores de OpenStreetMap.') + '</p></section>' : ''}
${tramosHtml ? seccion('tramos', T_('Los tramos'), tramosHtml + '<p class="sub">' + T_('Km por camino; el % de ripio sale de OpenStreetMap y es aproximado.') + '</p>') : ''}
${seccion('dormir', T_('Dónde dormir en {0}', esc(p.n)), plegada(sinDest(aloj), '1 alojamiento', '{0} alojamientos', l => filaLugar(l, lg)))}
${seccion('comer', T_('Dónde comer'), plegada(sinDest(comida), '1 lugar para comer', '{0} lugares para comer', l => filaLugar(l, lg)))}
${seccion('talleres', T_('Talleres y gomerías'), lista(sinDest(taller), l => filaLugar(l, lg).replace('</li>', (l.desc ? '<br><span class="sub">' + esc(T_(l.desc)) + '</span>' : '') + '</li>')))}
${seccion('buses', T_('Buses en {0}', esc(p.n)), busHtml)}
${seccion('emergencias', T_('Emergencias en {0}', esc(p.n)), emHtml)}
${seccion('balsas', T_('Balsas y barcazas'), cruce ? '' : lista(balsa, l => filaLugar(l, lg)) + (balsa.length ? '<p class="sub">' + T_('Revisa horarios y tarifas con el operador antes de salir.') + '</p>' : ''))}
${seccion('ver', T_('Qué ver'), lista(sinDest(ver), l => filaLugar(l, lg)))}
<div style="margin-top:40px">${irHoja}</div>
<p class="sub">${T_('Negocios y lugares: © colaboradores de OpenStreetMap (ODbL). Si falta tu negocio o un dato está mal, escribe a {0}. Página revisada el {1}.', '<a href="mailto:contacto@ruta7moto.cl">contacto@ruta7moto.cl</a>', fecha(hoy, lg))}</p>
<section id="pueblos"><h2>${T_('Otros pueblos de la ruta')}</h2><ul class="pueblos">${otros.map(x => '<li>' + enlace(x.n) + '</li>').join('')}</ul></section>
</main>
<footer class="pie"><div><a href="${inicio(lg)}">Ruta 7 Moto</a>: ${T_('la Carretera Austral en moto, de Puerto Montt a Villa O\'Higgins, kilómetro a kilómetro. Hecha en Coyhaique.')}</div></footer>
${PINES.length ? `<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js" integrity="sha512-puJW3E/qXDqYp9IfhAI54BJEaWIfloJ7JWs7OeD5i6ruC9JZL1gERT1wjtwXFlh7CjE7ZJ+/vcRZRkIYIb6p4g==" crossorigin="anonymous"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js" integrity="sha512-OFs3W4DIZ5ZkrDhBFtsCP6JXtMEDGmhl0QPlmWYBJay40TT1n3gt2Xuw8Pf/iezgW9CdabjkNChRqozl/YADmg==" crossorigin="anonymous"></script>
<script>
(function(){
var TXT = ${JSON.stringify(MAPA_TXT).replace(/</g, '\\u003c')};
if (!window.L) { var m = document.getElementById('mapa'); m.innerHTML = '<p style="padding:16px"></p>'; m.firstChild.textContent = TXT.sinMapa; return; }
var PINES = ${JSON.stringify(PINES).replace(/</g, '\\u003c')}, CENTRO = [${p.lat}, ${p.lng}], PUEBLO = ${JSON.stringify(p.n).replace(/</g, '\\u003c')}, REGION = ${JSON.stringify(regionDe(p.n))};
var COLOR = {bencina:'#0F7F8C', alojamiento:'#7048E8', taller:'#1E2124', comida:'#E8590C', carabineros:'#1F6E43', bomberos:'#C92A2A', salud:'#1C64B4', bus:'#1D4ED8'};
var ICONO = {
  bus:'<rect x="4.5" y="4" width="15" height="14" rx="2.5"/><path d="M4.5 12.5h15M12 4v8.5M7.5 18v2.5M16.5 18v2.5M8 15.3h.1M16 15.3h.1"/>',
  bencina:'<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 9h6M14 11h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  alojamiento:'<path d="M3 19V6M3 14h18v5M21 14a3.5 3.5 0 0 0-3.5-3.5H11V14"/><circle cx="7" cy="11" r="1.8"/>',
  taller:'<path d="M14.7 6.3a4 4 0 0 0-5.3 5.3L3 18l3 3 6.4-6.4a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  comida:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 0-3.5 2.5-3.5 6v4H17"/>',
  carabineros:'<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>',
  bomberos:'<path d="M12 3c1 3 4.5 4.8 4.5 9a4.5 4.5 0 0 1-9 0c0-2.2 1.2-3.6 2.3-4.6.1 2 1 3.1 2.2 3.1 0-3-1.2-5 0-7.5z"/>',
  salud:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="#D11A1A" stroke="none"/>'};
// Carabineros, bomberos y salud van juntos en la capa Emergencias
var capaDe = function(c){ return c === 'carabineros' || c === 'bomberos' || c === 'salud' ? 'emergencia' : c; };
var NOMBRE = TXT.nombre;
var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var icono = function(c, prem){ return L.divIcon({className:'', iconSize: prem ? [46, 46] : [26, 26],
  html:'<span class="pin' + (prem ? ' pin-prem' : c === 'salud' ? ' pin-salud' : '') + '" style="--pc:' + COLOR[c] + '"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONO[c] + '</svg>' + (prem && prem !== 1 ? '<img src="/fotos/destacados/mini/' + esc(prem) + '.jpg" alt="" onerror="this.remove()">' : '') + '</span>'}); };
var mapa = L.map('mapa', {scrollWheelZoom:false}).setView(CENTRO, 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(mapa);
var capas = {}, todos = [];
['bencina', 'alojamiento', 'taller', 'comida', 'bus', 'emergencia'].forEach(function(c){
  if (!PINES.some(function(x){ return capaDe(x[2]) === c; })) return;
  capas[c] = c === 'alojamiento' || c === 'comida'
    ? L.markerClusterGroup({showCoverageOnHover:false, maxClusterRadius:40, iconCreateFunction:function(g){
        return L.divIcon({className:'', iconSize:[32, 32], html:'<span class="grupo" style="--pc:' + COLOR[c] + '">' + g.getChildCount() + '</span>'}); }})
    : L.layerGroup();
});
PINES.forEach(function(x){
  var q = encodeURIComponent(x[3] + ', ' + PUEBLO + ', ' + REGION + ', Chile');
  var m = L.marker([x[0], x[1]], {icon:icono(x[2], x[6]), title:x[3], keyboard:true, zIndexOffset: x[6] ? 1000 : 0})
    .bindPopup('<b>' + esc(x[3]) + '</b>' + (x[6] ? '<span class="t">' + esc(TXT.destacado) + '</span>' : '') + (x[4] ? '<span class="t">' + esc(x[4]) + '</span>' : '')
      + '<div class="acc"><a href="https://www.google.com/maps/search/?api=1&query=' + q + '" target="_blank" rel="noopener">' + esc(TXT.gmaps) + '</a>'
      + '<a href="https://www.google.com/maps/dir/?api=1&destination=' + x[0] + ',' + x[1] + '" target="_blank" rel="noopener">' + esc(TXT.llegar) + '</a>'
      + x[5] + '</div>', {maxWidth:250});
  capas[capaDe(x[2])].addLayer(m); todos.push([x[0], x[1]]);
});
var filtro = {};
Object.keys(capas).forEach(function(c){ capas[c].addTo(mapa); filtro[NOMBRE[c]] = capas[c]; });
L.control.layers(null, filtro, {collapsed:innerWidth < 700, position:'topright'}).addTo(mapa);
// Encuadra lo que está cerca del pueblo (dentro de 5 km), sin irse a los alojamientos lejanos
var cerca = todos.filter(function(t){ return mapa.distance(CENTRO, t) < 5000; });
if (cerca.length > 1) mapa.fitBounds(cerca, {padding:[24, 24], maxZoom:15});
})();
</script>
` : ''}<script>
// Clima (el mismo servidor de la hoja, cada 10 min) y próxima salida de la barcaza en hora de Chile
(function(){
var X = ${JSON.stringify(CLIMA_TXT).replace(/</g, '\\u003c')}, P = [${p.lat}, ${p.lng}], a = document.getElementById('clima-ahora'), det = document.getElementById('clima-det');
var hora = function(ts){ return new Date(ts * 1000).toLocaleTimeString('es-CL', {hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'America/Santiago'}); };
var ida = document.getElementById('ida');
if (ida) { var ya = hora(Date.now() / 1000), sig = null; [].forEach.call(ida.children, function(li){ if (li.textContent < ya) li.className = 'pasada'; else if (!sig) { sig = li.textContent; li.className = 'sigue'; } });
  if (sig) document.getElementById('prox').textContent = X.salida.replace('{0}', sig) + '.'; }
var km = function(q){ return Math.hypot((q[0] - P[0]) * 111.2, (q[1] - P[1]) * 111.2 * Math.cos(P[0] * Math.PI / 180)); };
var frase = function(c, t, v){ return Math.round(t) + '°, ' + (X.cod[c] || '').toLowerCase() + (v != null ? ', ' + X.viento.replace('{0}', Math.round(v)) : ''); };
fetch('https://ruta7.146-181-35-77.sslip.io/clima.json').then(function(r){ if (!r.ok) throw 0; return r.json(); }).then(function(j){
  var ms = Date.now(), m = (j.medido || []).filter(function(q){ return ms - q[6] * 1000 < 6e6 && q[3] != null && km(q) < 20; }).sort(function(x, y){ return km(x) - km(y); })[0];
  var f = ((j.pron || {}).puntos || []).filter(function(q){ return km(q) < 25; }).sort(function(x, y){ return km(x) - km(y); })[0];
  var hs = f ? f[2].filter(function(h){ return h[0] * 1000 > ms - 36e5; }) : [], h = hs[0];
  if (h && h[0] * 1000 > ms) h = null;
  if (!m && !h) throw 0;
  a.textContent = m ? frase(m[2], m[3], m[4]) : frase(h[1], h[2], h[3]);
  det.textContent = '';
  var pon = function(tag, cls, txt, en){ var e = document.createElement(tag); if (cls) e.className = cls; e.textContent = txt; (en || det).appendChild(e); return e; };
  pon('p', 'cl-hoy', a.textContent); pon('p', 'sub', m ? X.medido.replace('{0}', m[7]).replace('{1}', hora(m[6])) : X.pron);
  if (hs.length > 1) { pon('h3', '', X.prox); var ul = pon('ul', 'cl-horas', ''); hs.filter(function(q){ return q[0] * 1000 > ms; }).forEach(function(q){ var li = pon('li', '', '', ul); pon('span', '', hora(q[0]), li); pon('b', '', Math.round(q[2]) + '°', li); pon('span', '', X.cod[q[1]] || '', li); }); }
}).catch(function(){ a.textContent = X.falla; det.textContent = X.falla; });
})();
</script>
<script>
// GoatCounter: la misma cuenta de la hoja; los clics al WhatsApp de un Destacado cuentan como wa/<id>
(function(){var s=document.createElement('script');s.async=true;s.src='https://gc.zgo.at/count.js';s.dataset.goatcounter='https://ruta7moto.goatcounter.com/count';document.head.append(s);
document.addEventListener('click',function(e){var a=e.target.closest('[data-wa]');if(a&&window.goatcounter&&goatcounter.count)goatcounter.count({path:'wa/'+a.dataset.wa,title:'WhatsApp destacado',event:true});});})();
</script>
</body>
</html>
`;
}

// Borra páginas de pueblos que ya no existen (solo carpetas que este script creó: tienen la marca), en los tres idiomas
const MARCA_ARCHIVO = '.pagina-pueblo';
for (const lg of IDIOMAS) {
  const base = pre(lg) || '.';
  if (!existsSync(base)) mkdirSync(base, {recursive:true});
  for (const d of readdirSync(base, {withFileTypes:true}))
    if (d.isDirectory() && existsSync(pre(lg) + d.name + '/' + MARCA_ARCHIVO) && !PAG.some(p => p.slug === d.name)) rmSync(pre(lg) + d.name, {recursive:true});
  for (const p of PAG) {
    const dir = pre(lg) + p.slug;
    if (existsSync(dir) && !existsSync(dir + '/' + MARCA_ARCHIVO)) throw new Error('La carpeta ' + dir + ' ya existe y no es una página de pueblo');
    mkdirSync(dir, {recursive:true});
    writeFileSync(dir + '/index.html', pagina(p, lg));
    writeFileSync(dir + '/' + MARCA_ARCHIVO, '');
  }
}

// Sitemap: la hoja y cada pueblo en los 3 idiomas, con sus alternativas
const altDe = f => '\n' + IDIOMAS.map(l => '    <xhtml:link rel="alternate" hreflang="' + l + '" href="' + f(l) + '"/>').join('\n') + '\n    <xhtml:link rel="alternate" hreflang="x-default" href="' + f('es') + '"/>';
const url = (loc, extra = '') => '  <url>\n    <loc>' + loc + '</loc>\n    <lastmod>' + hoy + '</lastmod>' + extra + '\n  </url>';
const hojaDe = l => SITIO + inicio(l).slice(1), pueblo = p => l => SITIO + pre(l) + p.slug + '/';
const PRIV = {es:'privacidad/', en:'en/privacy/', pt:'pt/privacidade/'}, privDe = l => SITIO + PRIV[l];
writeFileSync('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
  // La hoja va una sola vez: /?lang=en y /?lang=pt son el mismo index.html con canónica a la raíz, y en el sitemap Google las marca como duplicadas
  + [url(hojaDe('es')),
     ...PAG.flatMap(p => IDIOMAS.map(l => url(pueblo(p)(l), altDe(pueblo(p))))),
     ...IDIOMAS.map(l => url(privDe(l), altDe(privDe))), url(SITIO + 'novedades/')].join('\n') + '\n</urlset>\n');

// Lista de enlaces para index.html (entre las marcas <!-- pueblos --> … <!-- /pueblos -->), para que Google llegue a las páginas
const ini = '<!-- pueblos -->', fin = '<!-- /pueblos -->';
if (html.includes(ini)) {
  const enlaces = PAG.map(p => '<a href="' + p.slug + '/">' + esc(p.n) + '</a>').join(' · ');
  const nuevo = html.slice(0, html.indexOf(ini) + ini.length) + enlaces + html.slice(html.indexOf(fin));
  if (nuevo !== html) writeFileSync('index.html', nuevo);
}
console.log(PAG.length + ' páginas: ' + PAG.map(p => p.slug).join(', '));
