# Arma data/casas.json: dónde están las casas de cada pueblo, para las luces de noche y el botón "Ver las calles".
# Lee las teselas abiertas de OpenFreeMap (datos de OpenStreetMap, ODbL). Donde faltan casas en OSM completa con puntos a lo largo
# de las calles reales y lo deja marcado en "calles". Uso: python scripts/casas.py <carpeta-para-guardar-teselas> [--revisar]
from concurrent.futures import ThreadPoolExecutor
import gzip, json, math, os, random, re, sys, unicodedata, urllib.error, urllib.request
CARPETA = sys.argv[1]; os.makedirs(CARPETA, exist_ok=True); Z = 14; N = 2 ** Z
def bajar(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'mapa-casas/1.0'}), timeout=20).read()
    return gzip.decompress(r) if r[:2] == b'\x1f\x8b' else r
def vi(b, i):
    s = v = 0
    while True:
        c = b[i]; i += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v, i
def msg(b):
    i = 0
    while i < len(b):
        k, i = vi(b, i); w = k & 7
        if w == 0: v, i = vi(b, i)
        elif w == 2: n, i = vi(b, i); v = b[i:i+n]; i += n
        else: n = 4 if w == 5 else 8; v = b[i:i+n]; i += n
        yield k >> 3, v
def lista(b):
    i = 0; r = []
    while i < len(b): v, i = vi(b, i); r.append(v)
    return r
def lineas(g):
    x = y = i = 0; R = []; zz = lambda n: (n >> 1) ^ -(n & 1)
    while i < len(g):
        c = g[i]; i += 1
        if c & 7 == 7: continue
        for _ in range(c >> 3):
            x += zz(g[i]); y += zz(g[i+1]); i += 2
            if c & 7 == 1: R.append([])
            R[-1].append((x, y))
    return R
area = lambda r: sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(r, r[1:] + r[:1])) / 2
def tesela(x, y):
    f = os.path.join(CARPETA, f't_{x}_{y}.pbf')
    if os.path.exists(f): return open(f, 'rb').read()
    try: b = bajar(URL.format(z=Z, x=x, y=y))
    except urllib.error.HTTPError as e:
        if e.code not in (204, 404): raise
        b = b''
    open(f, 'wb').write(b); return b
def leer(x, y):
    for k, capa in msg(tesela(x, y)):
        if k != 3: continue
        nom, K, V, F, ext = '', [], [], [], 4096
        for g, w in msg(capa):
            if g == 1: nom = w.decode()
            elif g == 2: F.append(w)
            elif g == 3: K.append(w.decode())
            elif g == 4: V.append(next((v.decode() if n == 1 else v for n, v in msg(w)), None))
            elif g == 5: ext = w
        if nom not in ('building', 'place', 'transportation'): continue
        for f in F:
            d = dict(msg(f)); t = lista(d.get(2, b'')); yield nom, {K[t[i]]: V[t[i+1]] for i in range(0, len(t), 2)}, lineas(lista(d.get(4, b''))), ext
xy = lambda a, b: ((b + 180) / 360 * N, (1 - math.asinh(math.tan(math.radians(a))) / math.pi) / 2 * N)
ll = lambda x, y: (math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N)))), x / N * 360 - 180)
km = lambda a, b: math.hypot((a[0]-b[0]) * 111.2, (a[1]-b[1]) * 111.2 * math.cos(math.radians(a[0])))
nz = lambda s: re.sub(r'^(puerto|villa|caleta) ', '', ''.join(c for c in unicodedata.normalize('NFD', (s or '').lower()) if not unicodedata.combining(c)).replace('ingeniero ', ''))
# Pueblos y coordenadas que usa la página
P = {}
for m in re.finditer(r"\{n:(?:'((?:[^'\\]|\\.)*)'|\"([^\"]*)\"), km:[^}]*?lat:(-[\d.]+), lng:(-[\d.]+)", open('index.html', encoding='utf-8').read()): P[(m[1] or m[2]).replace("\\'", "'")] = (float(m[3]), float(m[4]))
for p in json.load(open('data/lugares.json', encoding='utf-8'))['pueblos']: P.setdefault(p['n'], (p['lat'], p['lng']))
for r in json.load(open('data/ramales.json', encoding='utf-8'))['ramales']:
    for p in r['pueblos']: P.setdefault(p['n'], (p['lat'], p['lng']))
P = {n: c for n, c in P.items() if not re.match('Paso|Miradores|Reserva|Estancia|Senda|Valle Chacabuco', n)}
# Radio en km: hasta dónde llega el pueblo. Con pocas casas en OSM (menos que las de MINIMO) se completa con las calles
RADIO = {'Puerto Montt': 6.5, 'Coyhaique': 4, 'Puerto Aysén': 3, 'Caleta Tortel': 1.8}; TOPE = {'Puerto Montt': 2600, 'Coyhaique': 1900}
MINIMO = {'Hornopirén': 500, 'La Junta': 380, 'Chile Chico': 900, 'Puyuhuapi': 200, 'Villa Cerro Castillo': 200, 'Futaleufú': 500, 'Puerto Cisnes': 500, 'Palena': 350, 'Lago Verde': 160, 'Contao': 160, 'Caleta Puelche': 40, 'Mallín Grande': 40}
R = {'fuente': 'OpenStreetMap (ODbL), vía OpenFreeMap', 'pueblos': {}}; random.seed(7)
faltan = lambda: json.loads(bajar('https://tiles.openfreemap.org/planet'))['tiles'][0]
URL = faltan()
for n, c0 in P.items():
    r = RADIO.get(n, 1.6); g = max(r, 2.4) / 111.2; x0, y0 = xy(c0[0] + g, c0[1] - g * 1.45); x1, y1 = xy(c0[0] - g, c0[1] + g * 1.45)
    T = [(x, y) for x in range(int(x0), int(x1) + 1) for y in range(int(y0), int(y1) + 1)]
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda q: tesela(*q), T))
    C, L, S = [], [], []
    for x, y in T:
        for nom, p, gs, e in leer(x, y):
            pt = lambda q: ll(x + q[0] / e, y + q[1] / e)
            if nom == 'place':
                if nz(p.get('name')) == nz(n): L.append(pt(gs[0][0]))
            elif nom == 'building':
                for s in gs:
                    u, w = sum(q[0] for q in s) / len(s), sum(q[1] for q in s) / len(s)
                    if area(s) > 0 and 0 <= u < e and 0 <= w < e: C.append(pt((u, w)))
            elif p.get('class') in ('minor', 'tertiary', 'secondary', 'primary') : S += [([pt(q) for q in s if -64 <= q[0] <= e + 64], p.get('class')) for s in gs]
    lugar = min(L, key=lambda q: km(q, c0)) if L else None; centro = lugar or c0
    H = [q for q in C if km(q, centro) <= r]
    if len(H) > 8:   # centro real: la mediana de las casas, y se vuelve a cortar por ahí
        md = lambda k: sorted(q[k] for q in H)[len(H) // 2]; centro = (md(0), md(1)); H = [q for q in C if km(q, centro) <= r]
    calles = 0; meta = MINIMO.get(n, 0)
    if len(H) < meta:
        cand = []; ct = lugar or c0
        for s, cl in S:
            for a, b in zip(s, s[1:]):
                d = km(a, b); k = int(d / .022)
                for i in range(k):
                    f = (i + random.random()) / k; q = (a[0] + (b[0]-a[0]) * f, a[1] + (b[1]-a[1]) * f); lado = random.choice((-1, 1)) * .013 / 111.2; h = math.atan2(b[0]-a[0], b[1]-a[1])
                    q = (q[0] + math.cos(h) * lado, q[1] - math.sin(h) * lado * 1.4)
                    if km(q, ct) < 1.5 and cl == 'minor' and all(km(q, o) > .018 for o in H[:400]): cand.append(q)
        random.shuffle(cand); cand = cand[:meta - len(H)]; calles = len(cand); H += cand
        if H: md = lambda k: sorted(q[k] for q in H)[len(H) // 2]; centro = (md(0), md(1))
    if len(H) < 4: print('SIN CASAS', n, len(H)); continue
    total = len(H); D = sorted(km(q, centro) for q in H); rad = max(.35, D[int(len(D) * .9)]) / 111.2 / math.cos(math.radians(centro[0]))
    H = random.sample(H, min(len(H), TOPE.get(n, 900)))
    R['pueblos'][n] = {'lat': round(centro[0], 5), 'lng': round(centro[1], 5), 'r': round(rad, 4), 'total': total, **({'calles': calles} if calles else {}), 'c': [v for q in H for v in (round((q[0]-centro[0]) * 1e4, 1), round((q[1]-centro[1]) * 1e4, 1))]}
    d = km(c0, centro); print(f"{n:30} casas {total - calles:5} + calles {calles:4} | punto de la página a {d:.2f} km del centro{'  <<<' if d > .6 else ''}", '' if L else '(sin nombre en OSM)', flush=True)
json.dump(R, open('data/casas.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('peso', os.path.getsize('data/casas.json') // 1024, 'KB', len(R['pueblos']), 'pueblos')
