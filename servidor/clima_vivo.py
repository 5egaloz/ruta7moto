#!/usr/bin/env python3
"""Clima medido a lo largo de la ruta → clima.json. Corre cada 10 minutos en el servidor (ruta7-clima.timer).

Lo medido manda: estaciones automáticas de la Dirección Meteorológica de Chile y aeródromos (METAR). Donde no hay ninguna
cerca, la página muestra el pronóstico de MET Norway y lo dice (Fer, 26-12-2026); va aparte, en "pron". Lo que pasa de su plazo no se publica: si una estación se cae, su zona queda sin dato.
Usa METEOCHILE_USUARIO y METEOCHILE del entorno. Uso: clima_vivo.py <archivo de salida>
"""
import json, math, os, re, sys, tempfile, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
VIGENTE_EMA, VIGENTE_METAR = 60 * 60, 80 * 60   # segundos; las estaciones mandan cada 15 min y los aeródromos cada hora
EMA = {410005: 'Puerto Montt', 410027: 'Puerto Montt', 420015: 'Chaitén', 430002: 'Futaleufú', 430009: 'Melinka', 440004: 'Puyuhuapi', 450001: 'Puerto Aysén',
       450004: 'Coyhaique', 450022: 'Coyhaique', 450005: 'Balmaceda', 480002: "Villa O'Higgins"}
AERO = {'SCTE': 'Puerto Montt', 'SCTN': 'Chaitén', 'SCFT': 'Futaleufú', 'SCAS': 'Puerto Aysén', 'SCCY': 'Coyhaique', 'SCBA': 'Balmaceda', 'SCCC': 'Chile Chico', 'SCHR': 'Cochrane', 'SCOH': "Villa O'Higgins"}
ahora = time.time()
def pedir(u, seg):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'guia-ruta/1.0'}), timeout=seg) as r: return json.load(r)
def num(x):
    m = re.match(r'\s*-?\d+(\.\d+)?', str(x if x is not None else '')); return float(m[0]) if m else None
utc = lambda m: datetime.strptime(m, '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc).timestamp()
km = lambda a, b: math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians(a[0])))
def visto(w, c):
    for k, r in (('T', 'TS'), ('A', 'RASN|SNRA|PL'), ('N', 'SN|SG'), ('LF', r'\+\w*(RA|DZ)'), ('LL', r'-\w*RA|DZ'), ('L', 'RA'), ('B', r'(^| )FG')):
        if re.search(r, w): return k
    return 'C' if re.search('OVC|BKN|OVX', c) else 'P' if re.search('SCT|FEW', c) else 'D' if re.search('CLR|SKC|CAVOK|NSC|NCD', c) else 'S'
def aerodromos():
    r = []
    for m in pedir('https://aviationweather.gov/api/data/metar?format=json&ids=' + ','.join(AERO), 20):
        n = AERO.get(m.get('icaoId'))
        if not n or m.get('temp') is None or m.get('wspd') is None or ahora - m['obsTime'] > VIGENTE_METAR: continue
        crudo = m.get('rawOb') or ''
        w = ' '.join(x for x in (m.get('wxString') or '').split() if not re.match('VC|RE', x))   # "VCSH" es chubasco en los alrededores, no en el lugar
        k = visto(w, ' '.join(c.get('cover') or '' for c in m.get('clouds') or []) or m.get('cover') or '')
        if k == 'S' and re.search(r'(^| )//( |$)', crudo): continue   # el sensor de lluvia no está informando: no se afirma nada
        r.append([round(m['lat'], 3), round(m['lon'], 3), k, round(m['temp']), round(m['wspd'] * 1.852), m['wdir'] if isinstance(m.get('wdir'), (int, float)) else 0, m['obsTime'], n])
    return r
def estaciones(aero):
    r = []
    d = pedir('https://climatologia.meteochile.gob.cl/application/servicios/getDatosRecientesRedEma?' + urllib.parse.urlencode({'usuario': os.environ['METEOCHILE_USUARIO'], 'token': os.environ['METEOCHILE']}), 60)
    for e in d.get('datosEstaciones') or []:
        s = e.get('estacion') or {}; n = EMA.get(int(s.get('codigoNacional') or 0))
        filas = sorted((x for x in (e.get('datos') if isinstance(e.get('datos'), list) else []) if x.get('momento')), key=lambda x: x['momento'], reverse=True)
        if not n or not filas: continue
        u = filas[0]; hora = utc(u['momento']); t = num(u.get('temperatura')); v = num(u.get('fuerzaDelVientoPromedio10Minutos')); v = num(u.get('fuerzaDelViento')) if v is None else v
        ll = [(hora - utc(x['momento']), num(x.get('aguaCaidaDelMinuto'))) for x in filas]; ll = [x for x in ll if x[1] is not None and x[0] <= 3600]
        if t is None or v is None or len(ll) < 10 or ahora - hora > VIGENTE_EMA: continue   # sin pluviómetro o atrasada: no se afirma nada
        mm = round(sum(x[1] for x in ll), 1); llueve = mm > 0 and any(x[0] <= 1800 and x[1] > 0 for x in ll)
        p = [round(float(s['latitud']), 4), round(float(s['longitud']), 4)]
        # El cielo no lo mide la estación: lo pone el aeródromo si informó hace poco; si no, solo se dice que no llueve
        a = next((m for m in aero if m[7] == n and km(m, p) < 25), None); cielo = a[2] if a else 'S'; garua = not llueve and cielo not in 'CPDBS'
        k = 'T' if cielo == 'T' else ('N' if t <= 1 else 'LL' if mm < .5 else 'L' if mm < 4 else 'LF') if llueve else cielo
        r.append(p + [k, round(t), round(v * 1.852), round(num(u.get('direccionDelVientoPromedio10Minutos')) or 0), int(hora), n, mm if llueve else None if garua else 0])
    return r
# Pronóstico por hora en los puntos de la ruta (puntos_pronostico.json, cada unos 14 km). Se renueva cada 55 min; si falla, sirve el anterior mientras le queden horas
def signo(c, mm, t):
    if 'thunder' in c: return 'T'
    if mm >= .2: return 'N' if 'snow' in c else 'A' if 'sleet' in c else 'LL' if mm < .5 else 'L' if mm < 4 else 'LF'
    return 'B' if 'fog' in c else 'D' if 'clearsky' in c else 'P' if 'fair' in c or 'partly' in c else 'C'
def punto(p):
    try: d = pedir(f'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={p[0]}&lon={p[1]}', 15)
    except Exception: return None
    h = []
    for x in d['properties']['timeseries'][:12]:
        i = x['data']['instant']['details']; n = x['data'].get('next_1_hours'); s = utc(x['time'].replace('T', ' ').rstrip('Z'))
        if not n or s < ahora - 3600 or len(h) > 7: continue
        mm = n['details'].get('precipitation_amount') or 0
        h.append([int(s), signo(n['summary']['symbol_code'], mm, i['air_temperature']), round(i['air_temperature']), round(i['wind_speed'] * 3.6), round(i['wind_from_direction']), mm])
    return p + [h] if h else None
def pronostico(antes):
    if antes.get('hecho', 0) > ahora - 55 * 60: return antes
    pts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'puntos_pronostico.json')))
    with ThreadPoolExecutor(4) as e: r = [x for x in e.map(punto, pts) if x]
    if len(r) < len(pts) * .8: print('Pronóstico incompleto:', len(r), 'de', len(pts), flush=True); return antes
    return {'hecho': int(ahora), 'puntos': r}
def probar(f, *a):
    try: return f(*a)
    except Exception as x: print(f.__name__, 'no respondió:', type(x).__name__, flush=True); return []   # sin el mensaje: la dirección lleva la clave
aero = probar(aerodromos); medido = probar(estaciones, aero) + aero
salida = sys.argv[1]
try: antes = json.load(open(salida, encoding='utf-8')).get('pron') or {}
except Exception: antes = {}
pron = probar(pronostico, antes) or antes
if not medido and not pron: print('Nada vigente: no se pisa el archivo'); sys.exit(1)
fd, tmp = tempfile.mkstemp(dir=os.path.dirname(salida) or '.')
with os.fdopen(fd, 'w', encoding='utf-8') as f: json.dump({'fuente': 'Dirección Meteorológica de Chile y aeródromos', 'generado': int(ahora), 'medido': medido, 'pron': pron}, f, ensure_ascii=False, separators=(',', ':'))
os.chmod(tmp, 0o644); os.replace(tmp, salida)
print(len(pron.get('puntos') or []), 'puntos de pronóstico |', len(medido), ' | '.join(f'{m[7]} {m[2]} {m[3]}° hace {round((ahora - m[6]) / 60)} min' for m in medido))
