// Filtro de la CNE (Bencina en Línea): lo usan la página (precios en vivo) y scripts/bencina-cne.mjs
// (respaldo data/bencina.json que GitHub actualiza todos los días). Un solo filtro para los dos.
export const API_CNE = 'https://api.bencinaenlinea.cl/api/busqueda_estacion_filtro';
const NOMBRE = {'93':'93', '95':'95', '97':'97', 'DI':'Diésel'};
const MARCA = {4:'Shell', 5:'Copec', 151:'Aramco'};

export function estacionesCNE(respuesta, ahora = Date.now()){
  const todas = Array.isArray(respuesta) ? respuesta : (respuesta && respuesta.data) || [];
  return todas
    .map(e => ({...e, lat:+e.latitud, lng:+e.longitud}))
    // Aysén completo y Los Lagos desde Chaitén al sur (Chaitén, Futaleufú, Palena)
    // (lng > -73.58 deja fuera Chiloé; Caleta Tortel está en -73.53)
    // más Hornopirén (-41.96), última bencina antes de las barcazas a Chaitén
    // Desde el 22-12-2026 también Puerto Montt y la ruta hasta La Arena (km 0 de la hoja); lng > -73.02 deja fuera Calbuco
    .filter(e => (e.lat < -42.6 || (e.lat < -41.9 && e.lat > -42.1 && e.lng > -72.6) || (e.lat < -41.42 && e.lat > -41.9 && e.lng > -73.02 && e.lng < -72.4)) && e.lat > -49.5 && e.lng > -73.58 && e.lng < -71)
    .map(e => ({
      id: e.id,
      marca: e.marca,
      nombre: MARCA[e.marca] || 'Bencinera',
      direccion: String(e.direccion || '').replace(/\s+0$/, '').trim(),
      comuna: e.comuna,
      lat: e.lat, lng: e.lng,
      horario: e.horario || '',
      comb: (e.combustibles || []).filter(c => c.suministra && NOMBRE[c.nombre_corto]).map(c => ({
        t: NOMBRE[c.nombre_corto], precio: Math.round(+c.precio), fecha: String(c.precio_fecha || '').slice(0, 10),
      })),
    }))
    // Precios de hace más de 90 días no sirven (en Cochrane hay una estación con datos de 2021 que no existe)
    .map(e => ({...e, comb: e.comb.filter(c => ahora - new Date(c.fecha) < 90 * 864e5)}))
    .filter(e => e.comb.length);
}
// Si la CNE responde vacío o a medias, mejor quedarse con lo anterior
export const MINIMO_ESTACIONES = 15;
