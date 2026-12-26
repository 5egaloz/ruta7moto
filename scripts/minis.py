"""Foto chica (144x144) de cada Destacado para su pin del mapa: fotos/destacados/mini/<id>.jpg
Sale de la primera foto de data/destacados.json, recortada en su "foco". Correr al agregar un Destacado o cambiarle la portada:
  python scripts/minis.py
"""
import json, os
from PIL import Image, ImageOps
os.makedirs('fotos/destacados/mini', exist_ok=True)
for x in json.load(open('data/destacados.json', encoding='utf-8-sig'))['destacados']:
    if not x.get('fotos'): print('sin foto:', x['nombre']); continue
    fx, fy = (float(v.rstrip('%')) / 100 for v in x.get('foco', '50% 50%').split())
    im = ImageOps.exif_transpose(Image.open(x['fotos'][0])).convert('RGB')
    ImageOps.fit(im, (144, 144), Image.LANCZOS, centering=(fx, fy)).save(f"fotos/destacados/mini/{x['id']}.jpg", quality=80, optimize=True)
