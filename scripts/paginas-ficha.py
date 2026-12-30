"""Enlace propio de cada Destacado, activo o en muestra: ficha/<nombre>/ con su foto y su nombre para la vista previa de WhatsApp, Facebook e Instagram.
La persona pasa directo a la ficha. Correr al activar un Destacado o cambiarle el nombre, la portada o el texto:
  python scripts/paginas-ficha.py [--solo id,id]
Deja también historia.jpg (1080x1920), la imagen que comparte el botón "Instagram" de la ficha; si hay oferta, la lleva escrita.
Las muestras (desde en el futuro) usan el mismo enlace, que abre la vista previa. Al pagar, correrlo de nuevo con --solo para que abra la ficha activa.
"""
import datetime, hashlib, html, json, pathlib, re, sys, unicodedata
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
args = sys.argv[1:]; solo = None
if '--solo' in args: i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
hoy = datetime.date.today().isoformat()
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c))).strip('-')
e = lambda s: html.escape(s, quote=True)
LETRA = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&display=block">'
BASE = '*{box-sizing:border-box;margin:0}body{background:#fff;color:#1B1D1F;font-family:"Bricolage Grotesque";font-stretch:75%;overflow:hidden}.f{background-size:cover}h1{font-weight:800;line-height:.98;text-wrap:balance}p{font-weight:600;color:#4B5256}.p{position:absolute;left:0;right:0;bottom:0;background:#0B6B3A;color:#fff;font-weight:800;display:flex;align-items:center}'
AJUSTA = "([px, alto]) => { const h = document.querySelector('h1'); do h.style.fontSize = px + 'px'; while ((h.scrollHeight > alto || h.scrollWidth > h.clientWidth) && --px > 30); }"

def pagina(d, u, img):
    titulo = f"{d['nombre']}, {d['loc']}"; texto = re.split(r'(?<=[.!?])\s', d.get('desc') or '')[0] or 'Fotos, contacto y cómo llegar, en Ruta 7 Moto.'
    q = json.dumps(d['id'])[1:-1]; previa = 'vista-previa&' if d.get('desde', '') > hoy else ''
    return f'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'self' 'unsafe-inline' https://gc.zgo.at"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title><meta name="robots" content="noindex"><meta name="description" content="{e(texto)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Ruta 7 Moto"><meta property="og:locale" content="es_CL">
<meta property="og:url" content="https://ruta7moto.cl/{u}"><meta property="og:title" content="{e(titulo)}"><meta property="og:description" content="{e(texto)}">
<meta property="og:image" content="https://ruta7moto.cl/{img}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace('/?{previa}ficha={q}' + (location.search ? '&' + location.search.slice(1) : ''))</script>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#141D18;color:#fff;font:700 1.2rem system-ui,sans-serif}}a{{color:#F2C230}}</style>
</head><body><a href="/?{e(previa)}ficha={e(d['id'])}">{e(titulo)}</a></body></html>
'''

lista = [d for d in json.loads((RAIZ / 'data/destacados.json').read_text(encoding='utf-8-sig'))['destacados'] if hoy <= d.get('hasta', '9') and (not solo or d['id'] in solo)]
with sync_playwright() as pw:
    nav = pw.chromium.launch(channel='chrome'); p = nav.new_page()
    molde = RAIZ / '.molde-ficha.html'
    def foto(w, h, cuerpo, destino, ajuste):
        destino.parent.mkdir(parents=True, exist_ok=True); p.set_viewport_size({'width': w, 'height': h})
        molde.write_text(f'<!doctype html><meta charset="utf-8">{LETRA}{cuerpo}', encoding='utf-8'); p.goto(molde.as_uri(), wait_until='load')
        if not p.evaluate("document.fonts.load('800 60px \"Bricolage Grotesque\"').then(l => l.length)"): raise SystemExit('No cargó la letra: revisar internet')
        p.evaluate(AJUSTA, ajuste); p.screenshot(path=str(destino), type='jpeg', quality=82)
    try:
        for d in lista:
            s = slug(d['nombre']); u = f'ficha/{s}/'; img = 'compartir/tarjeta.jpg?v=2'
            if d.get('fotos'):
                f = f"background-image:url('{d['fotos'][0]}');background-position:{d.get('foco', '50% 50%')}"; n, l = e(d['nombre']), e(d['loc'])
                foto(1200, 630, f'<style>{BASE}.f{{position:absolute;left:0;top:0;width:720px;height:630px;{f}}}.d{{position:absolute;left:760px;right:36px;top:50px}}p{{font-size:40px;margin-top:20px}}.p{{left:720px;height:96px;font-size:38px;padding:0 40px}}</style><div class="f"></div><div class="d"><h1>{n}</h1><p>{l}<br>Carretera Austral</p></div><div class="p">Ruta 7 Moto</div>', RAIZ / u / 'foto.jpg', [78, 310])
                img = u + 'foto.jpg?v=' + hashlib.md5((RAIZ / u / 'foto.jpg').read_bytes()).hexdigest()[:6]
                oferta = f'<div class="o"><i>Oferta</i>{e(d["oferta"])}</div>' if d.get('oferta') else ''; H = 1000 if oferta else 1130
                foto(1080, 1920, f'<style>{BASE}.f{{height:{H}px;{f}}}.o{{margin-top:34px;padding:26px 32px;border-radius:20px;background:#C8102E;color:#fff;font-size:44px;font-weight:700;line-height:1.15}}.o i{{display:block;font-style:normal;font-weight:800;font-size:50px;margin-bottom:6px}}.d{{padding:56px 70px 0}}b{{display:block;font-size:52px;font-weight:700;color:#0B6B3A;margin-bottom:18px}}p{{font-size:50px;margin-top:22px}}.p{{height:250px;padding:0 70px 50px}}.p span{{display:block;font-size:42px;font-weight:600;margin-bottom:8px}}.p u{{display:block;text-decoration:none;white-space:nowrap;font-size:{min(56, int(940 / (.43 * len('ruta7moto.cl/ficha/' + s))))}px}}</style><div class="f"></div><div class="d"><b>En la Ruta 7</b><h1>{n}</h1><p>{l}, Carretera Austral</p>{oferta}</div><div class="p"><div><span>Fotos, contacto y cómo llegar en</span><u>ruta7moto.cl/ficha/{s}</u></div></div>', RAIZ / u / 'historia.jpg', [104 if oferta else 118, 235])
            (RAIZ / u).mkdir(parents=True, exist_ok=True); (RAIZ / u / 'index.html').write_text(pagina(d, u, img), encoding='utf-8', newline='\n'); print(u)
    finally:
        molde.unlink(missing_ok=True); nav.close()
