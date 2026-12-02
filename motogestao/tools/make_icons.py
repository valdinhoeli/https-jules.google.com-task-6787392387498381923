"""Gera ícones do app (web + Android) a partir do emoji 🏍️ sobre gradiente."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'

def emoji(size):
    # emoji_moto.png é gerado em alta resolução por tools/render_emoji.js
    im = Image.open(os.path.join(ROOT, 'tools', 'emoji_moto.png')).convert('RGBA')
    im = im.crop(im.getbbox())
    r = size / max(im.size)
    return im.resize((max(1, int(im.width * r)), max(1, int(im.height * r))), Image.LANCZOS)

def gradient(size):
    a, b = (99, 102, 241), (236, 72, 153)
    g = Image.new('RGBA', (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
    return g

def icon(size, rounded=True, scale=0.62):
    bg = gradient(size)
    if rounded:
        mask = Image.new('L', (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
        out = Image.new('RGBA', (size, size), (0, 0, 0, 0)); out.paste(bg, (0, 0), mask); bg = out
    e = emoji(int(size * scale))
    bg.alpha_composite(e, ((size - e.width) // 2, (size - e.height) // 2))
    return bg

def round_icon(size):
    bg = icon(size, rounded=False, scale=0.58)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0)); out.paste(bg, (0, 0), mask)
    return out

www = os.path.join(ROOT, 'www')
icon(192).save(os.path.join(www, 'icon-192.png'))
icon(512).save(os.path.join(www, 'icon-512.png'))
icon(512, rounded=False, scale=0.5).save(os.path.join(www, 'icon-maskable-512.png'))

res = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
for d, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    p = os.path.join(res, 'mipmap-' + d); os.makedirs(p, exist_ok=True)
    icon(s).save(os.path.join(p, 'ic_launcher.png'))
    round_icon(s).save(os.path.join(p, 'ic_launcher_round.png'))
    fs = int(s * 108 / 48)  # foreground adaptativo (108dp), emoji dentro da zona segura
    fg = Image.new('RGBA', (fs, fs), (0, 0, 0, 0))
    e = emoji(int(fs * 0.46))
    fg.alpha_composite(e, ((fs - e.width) // 2, (fs - e.height) // 2))
    fg.save(os.path.join(p, 'ic_launcher_foreground.png'))
print('icons ok')
