"""Vista previa en WhatsApp de cada ruta compartida: arma r/<desde>-a-<hasta>/ (mapa.jpg + una página por ritmo) y yo/<n>/.
Abre la página de verdad y le pide el plan, así los km y días son los mismos que ve la gente.
Rehacer solo si cambian los pueblos, el camino o los alojamientos:
  python -m http.server 8123 --bind 127.0.0.1      (en la carpeta del sitio; si otro proceso ya usa ese puerto, elegir otro y pasar SITIO=http://127.0.0.1:PUERTO/)
  python scripts/paginas-ruta.py 1/1 faltan        (yo/ completo y solo las rutas sin carpeta: al agregar un pueblo)
  python scripts/paginas-ruta.py [parte/total] cambios   (solo las rutas donde cambiaron los km o los días)
  python scripts/paginas-ruta.py [parte/total]     (ej. 1/3, 2/3 y 3/3 para repartirlo; sin nada, todo)
"""
import base64, html, io, json, os, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
parte, total = map(int, (sys.argv[1] if len(sys.argv) > 1 else '1/1').split('/'))
faltan = 'faltan' in sys.argv
cambios = 'cambios' in sys.argv
tope = int(sys.argv[2]) if len(sys.argv) > 2 and not faltan and not cambios else None

JS = r"""
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-');
const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 630; const c = cv.getContext('2d');
const motos = new Image(); motos.src = 'compartir/motos-castillo.jpg';
const listo = Promise.all([document.fonts.load('800 60px "Bricolage Grotesque"'), motos.decode()]);
const G = (peso, px) => { c.font = peso + ' ' + px + 'px "Bricolage Grotesque", sans-serif'; c.fontStretch = 'condensed'; };
const cabe = (txt, peso, px, an) => { do G(peso, px); while (c.measureText(txt).width > an && --px > 24); return px; };
const LINEAS = () => [RUTA_LINEA, ...RAMALES.filter(r => esPrincipal(r)).map(r => r.linea)];
// Como el afiche: a la izquierda la foto de las motos en Cerro Castillo (ya trae el logo), a la derecha blanco con letras negras
function base(pie){
  c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.fillRect(0, 0, 1200, 630); const k = 630 / motos.naturalHeight; c.drawImage(motos, 55, 0, 660 / k, motos.naturalHeight, 0, 0, 660, 630);
  c.fillStyle = '#0B6B3A'; c.fillRect(660, 540, 540, 90); c.fillStyle = '#fff'; cabe(pie, 800, 40, 470); c.fillText(pie, 700, 598);
}
// Un nombre largo se parte en dos líneas antes que achicarse
function nombre(txt, y, px, an){ G(800, px); let l = [txt]; if (c.measureText(txt).width > an) { const w = txt.split(' '), corte = Math.max(1, w.length - 1); l = [w.slice(0, corte).join(' '), w.slice(corte).join(' ')]; }
  l.forEach(x => { cabe(x, 800, px, an); c.fillText(x, 700, y); y += px * .98; }); return y; }
function camino(puntos, x0, x1, y0, y1){
  const kx = Math.cos(45 * Math.PI / 180), la = puntos.map(p => p[0]), lo = puntos.map(p => p[1] * kx), n = Math.max(...la), s = Math.min(...la), o = Math.min(...lo), e = Math.max(...lo);
  const k = Math.min((x1 - x0) / Math.max(e - o, .02), (y1 - y0) / Math.max(n - s, .02));
  return p => [(x0 + x1) / 2 + (p[1] * kx - (o + e) / 2) * k, (y0 + y1) / 2 - (p[0] - (n + s) / 2) * k];
}
const linea = (l, xy, color, w) => { c.beginPath(); l.forEach((p, i) => { const [x, y] = xy(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = color; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
const punto = (p, xy, r, color, borde) => { const [x, y] = xy(p); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 4; c.strokeStyle = borde; c.stroke(); };
const png = () => cv.toDataURL('image/png').split(',')[1];
window.GEN = {
  nombres: () => [...vDesde.options].map(o => o.value),
  async plan(a, b, r){
    vDesde.value = a; vHasta.value = b; vRitmo.value = r; const antes = rutaViva.plan; repintar();
    for (let i = 0; i < 400 && rutaViva.plan === antes; i++) await new Promise(z => setTimeout(z, 5));
    const P = rutaViva.plan; return P === antes ? null : {a:P.a, b:P.b, km:P.km, dias:P.dias, via:P.via, sin:P.sin.length};
  },
  slug,
  async mapa(){
    await listo; const P = rutaViva.plan; base('Mírala o arma la tuya');
    const xy = camino([...P.pts, P.pA, P.pB], 1060, 1160, 45, 495);
    c.save(); c.beginPath(); c.rect(1040, 0, 160, 540); c.clip(); LINEAS().forEach(l => linea(l, xy, '#D3D7D9', 5)); linea(P.pts, xy, '#0B6B3A', 9); c.restore();
    punto(P.pA, xy, 11, '#fff', '#1B1D1F'); punto(P.pB, xy, 14, '#F2C230', '#1B1D1F');
    c.fillStyle = '#1B1D1F'; let y = nombre(P.a, 105, 68, 325); y = nombre('a ' + P.b, y + 10, 68, 325);
    G(800, 92); c.fillStyle = '#0B6B3A'; c.fillText(P.km + ' km', 698, 490, 340); return png();
  },
  async yo(n, tot){
    await listo; base('Marca los tuyos'); const L = LINEAS(), xy = camino(L.flat(), 1060, 1160, 45, 495); L.forEach(l => linea(l, xy, '#0B6B3A', 6));
    G(800, 60); c.fillStyle = '#1B1D1F'; c.fillText('Conozco', 700, 110); G(800, 150); c.fillStyle = '#0B6B3A'; c.fillText(n + ' de ' + tot, 696, 250, 345);
    G(800, 46); c.fillStyle = '#1B1D1F'; c.fillText('pueblos', 700, 318); c.fillText('de la Ruta 7', 700, 368); G(800, 56); c.fillText('¿Y tú, cuántos?', 700, 480, 345); return png();
  }
};
"""

def guardar(b64, destino):
    # 900 px basta para WhatsApp y Facebook, y son cientos de imágenes
    destino.parent.mkdir(parents=True, exist_ok=True)
    Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB').resize((900, 473), Image.Resampling.LANCZOS).save(destino, quality=74, optimize=True, progressive=True)

def pagina(destino, titulo, texto, imagen, url, params):
    """Página mínima: WhatsApp lee las etiquetas; la persona pasa directo a la hoja de ruta."""
    e = lambda s: html.escape(s, quote=True)
    img = 'https://ruta7moto.cl/' + imagen
    destino.mkdir(parents=True, exist_ok=True)
    (destino / 'index.html').write_text(f'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'self' 'unsafe-inline' https://gc.zgo.at"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title><meta name="robots" content="noindex"><meta name="description" content="{e(texto)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Ruta 7 Moto"><meta property="og:locale" content="es_CL">
<meta property="og:url" content="https://ruta7moto.cl/{url}"><meta property="og:title" content="{e(titulo)}"><meta property="og:description" content="{e(texto)}">
<meta property="og:image" content="{img}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="900"><meta property="og:image:height" content="473">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace('/?{params}' + (location.search ? '&' + location.search.slice(1) : ''))</script>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#141D18;color:#fff;font:700 1.2rem system-ui,sans-serif}}a{{color:#F2C230}}</style>
</head><body><a href="/?{e(params)}">{e(titulo)}</a></body></html>
''', encoding='utf-8', newline='\n')

with sync_playwright() as pw:
    nav = pw.chromium.launch(channel='chrome')
    ctx = nav.new_context(service_workers='block', viewport={'width': 1200, 'height': 800}, reduced_motion='reduce')
    ctx.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in ('gc.zgo.at', 'goatcounter', 'tile.openstreetmap', 'cloudflareinsights')) else r.continue_())
    p = ctx.new_page(); p.goto(os.environ.get('SITIO', 'http://127.0.0.1:8123/')); p.wait_for_timeout(4500); p.evaluate(JS + ';0')
    nombres = p.evaluate('GEN.nombres()'); malas = []; hechas = 0
    if parte == 1 and not cambios:
        for n in range(1, len(nombres) + 1):
            guardar(p.evaluate('([n,t]) => GEN.yo(n,t)', [n, len(nombres)]), RAIZ / f'yo/{n}/mapa.jpg')
            pagina(RAIZ / f'yo/{n}', f'Conozco {n} de los {len(nombres)} pueblos de la Ruta 7' if n < len(nombres) else 'Conozco todos los pueblos de la Ruta 7',
                   '¿Y tú, cuántos? Marca los pueblos donde has estado y mira cuántos te faltan.', f'yo/{n}/mapa.jpg', f'yo/{n}/', f'yo={n}')
    pares = [(a, b) for a in nombres for b in nombres if a != b][parte - 1::total][:tope]
    if faltan: pares = [(a, b) for a, b in pares if not (RAIZ / 'r' / p.evaluate('([a,b]) => GEN.slug(a) + "-a-" + GEN.slug(b)', [a, b])).exists()]; print(len(pares), 'por hacer')
    for a, b in pares:
        sa, sb = p.evaluate('([a,b]) => [GEN.slug(a), GEN.slug(b)]', [a, b]); base = f'r/{sa}-a-{sb}'; q = f'desde={sa}&hasta={sb}'
        if cambios:
            def igual(r):
                P = p.evaluate('([a,b,r]) => GEN.plan(a,b,r)', [a, b, str(r)]); f = RAIZ / base / str(r) / 'index.html'
                return P and f.exists() and html.escape(f"{a} a {b}: {P['km']} km en {P['dias']} día" + ('' if P['dias'] == 1 else 's'), quote=True) + '</title>' in f.read_text(encoding='utf-8')
            if all(igual(r) for r in (150, 250, 350)): continue
        for r in (150, 250, 350):
            P = p.evaluate('([a,b,r]) => GEN.plan(a,b,r)', [a, b, str(r)])
            if not P or P['a'] != a or P['b'] != b: malas.append((a, b, r, P)); break
            titulo = f"{a} a {b}: {P['km']} km en {P['dias']} día" + ('' if P['dias'] == 1 else 's')
            texto = 'Mi ruta por la Carretera Austral. Mírala, cámbiala a tu gusto o arma la tuya, con bencina, comida y dónde dormir.'
            if r == 150:
                guardar(p.evaluate('GEN.mapa()'), RAIZ / base / 'mapa.jpg')
                pagina(RAIZ / base, f'{a} a {b} por la Carretera Austral', texto, base + '/mapa.jpg', base + '/', q)
            pagina(RAIZ / base / str(r), titulo, texto, base + '/mapa.jpg', f'{base}/{r}/', f'{q}&ritmo={r}')
        hechas += 1
    print(f'parte {parte}/{total}: {hechas} rutas de {len(pares)}, sin página: {json.dumps(malas, ensure_ascii=False)}')
    nav.close()
