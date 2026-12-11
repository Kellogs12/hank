#!/usr/bin/env python3
"""Render every Hank icon from code: an H standing on the red thread from the intro.

usage: render_icon.py            (writes into the repo; needs Pillow, and iconutil on a Mac for .icns)
"""
import os
import shutil
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "tv", "app", "src", "mobile", "res", "font", "bebas_neue.ttf")
RED = (229, 9, 20)
TOP, BOTTOM = (42, 42, 42), (17, 17, 17)   # the dark tile, as in ic_launcher_background.xml
S = 2048                                    # master size; everything is scaled down from it


def gradient(w, h):
    g = Image.new("RGB", (1, h))
    for y in range(h):
        k = y / max(h - 1, 1)
        g.putpixel((0, y), tuple(int(a + (b - a) * k) for a, b in zip(TOP, BOTTOM)))
    return g.resize((w, h))


def mark(w, h, text="H", cap=0.58, thread=0.55):
    """The red mark on transparency: the letters on a hairline thread that runs past them, with a soft glow."""
    cappx = int(h * cap)
    font = ImageFont.truetype(FONT, int(cappx / 0.7))
    track = cappx * 0.05
    boxes = [font.getbbox(c) for c in text]
    word_w = sum(b[2] - b[0] for b in boxes) + track * (len(text) - 1)
    gap = cappx * 0.09
    line_h = max(2, round(cappx * 0.035))
    block_h = cappx + gap + line_h
    x = (w - word_w) / 2
    top = (h - block_h) / 2
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    for c, (l, t, r, b) in zip(text, boxes):
        d.text((x - l, top - t + (cappx - (b - t))), c, font=font, fill=255)
        x += (r - l) + track
    y = top + cappx + gap
    half = word_w / 2 + cappx * 0.42 * thread
    d.rectangle([w / 2 - half, y, w / 2 + half, y + line_h], fill=255)
    glow = m.filter(ImageFilter.GaussianBlur(h * 0.02)).point(lambda v: int(v * 0.45))
    a = Image.composite(Image.new("L", (w, h), 255), glow, m)
    out = Image.new("RGBA", (w, h), RED + (0,))
    out.putalpha(a)
    return out


def tile(size, radius, inset=0, shadow=False):
    """The dark rounded tile with the mark, on a transparent canvas."""
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    side = S - 2 * inset
    t = gradient(side, side).convert("RGBA")
    t.alpha_composite(mark(side, side))
    mask = Image.new("L", (side, side), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, side - 1, side - 1], radius=int(radius * side), fill=255)
    if shadow:
        sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        sh.paste((0, 0, 0, 110), (inset, inset + int(S * 0.012)), mask)
        canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(S * 0.014)))
    canvas.paste(t, (inset, inset), mask)
    return canvas.resize((size, size), Image.LANCZOS)


def save(img, *parts):
    path = os.path.join(ROOT, *parts)
    img.save(path, optimize=True)
    print(path)


# Desktop (macOS's icon grid: an 824 px tile on a 1024 canvas, with a soft shadow)
desk = tile(1024, 0.225, inset=int(S * 100 / 1024), shadow=True)
save(desk, "app", "images", "icon.png")
save(desk.resize((512, 512), Image.LANCZOS), "app", "images", "icon-512.png")
save(desk.resize((256, 256), Image.LANCZOS), "app", "images", "icon-256.png")
# Windows: small sizes fill the square, as Windows icons do
win = tile(256, 0.18, inset=int(S * 0.02))
win.save(os.path.join(ROOT, "app", "images", "icon.ico"), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
if shutil.which("iconutil"):
    with tempfile.TemporaryDirectory() as d:
        iconset = os.path.join(d, "icon.iconset")
        os.mkdir(iconset)
        for px in (16, 32, 128, 256, 512):
            desk.resize((px, px), Image.LANCZOS).save(os.path.join(iconset, f"icon_{px}x{px}.png"))
            desk.resize((px * 2, px * 2), Image.LANCZOS).save(os.path.join(iconset, f"icon_{px}x{px}@2x.png"))
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", os.path.join(ROOT, "app", "images", "icon.icns")], check=True)

# Discord status: the square tile (Discord rounds it itself)
save(tile(512, 0.0), "app", "images", "presence", "logo.png")

# iPhone: full bleed, no transparency (iOS cuts the corners)
save(tile(1024, 0.0).convert("RGB"), "ios", "Dxbi", "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png")

# Android: the old-style square icon, and the adaptive icon's foreground (108 dp, art inside the
# middle 66 dp the launchers never cut)
for name, px in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    save(tile(px, 0.18, inset=int(S * 0.04)), "tv", "app", "src", "main", "res", f"mipmap-{name}", "ic_launcher.png")
    fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    art = int(S * 66 / 108)
    fg.alpha_composite(mark(art, art), ((S - art) // 2, (S - art) // 2))
    save(fg.resize((px * 9 // 4, px * 9 // 4), Image.LANCZOS), "tv", "app", "src", "main", "res", f"mipmap-{name}", "ic_launcher_foreground.png")

# TV home-screen banner: the whole name
banner = gradient(1280, 720).convert("RGBA")
banner.alpha_composite(mark(1280, 720, "HANK", cap=0.30, thread=0.6))
save(banner.resize((320, 180), Image.LANCZOS), "tv", "app", "src", "main", "res", "drawable", "banner.png")

# The README's banner: the whole name on black
readme = Image.new("RGBA", (1600, 416), (0, 0, 0, 255))
readme.alpha_composite(mark(1600, 416, "HANK", cap=0.36, thread=0.6))
readme.convert("RGB").save(os.path.join(ROOT, "screenshots", "banner.jpg"), quality=90, optimize=True)
print(os.path.join(ROOT, "screenshots", "banner.jpg"))
