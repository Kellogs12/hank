#!/usr/bin/env python3
"""Render the Hank intro as a PNG sequence.

A hank is a coil of thread. One red thread is drawn across the dark, pulled taut and plucked;
the name rises out of it, holds, sinks back, and the thread draws itself in.

usage: render_intro.py OUT_DIR [--frames 0,60,120] [--w 1920 --h 1080 --fps 60]
"""
import argparse
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "fonts", "BebasNeue-Regular.ttf")

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--frames", default="")
ap.add_argument("--w", type=int, default=1920)
ap.add_argument("--h", type=int, default=1080)
ap.add_argument("--fps", type=int, default=60)
ap.add_argument("--sub", type=int, default=4, help="motion-blur subframes")
args = ap.parse_args()

W, H, FPS = args.w, args.h, args.fps
DURATION = 4.2
N = int(DURATION * FPS)
os.makedirs(args.out, exist_ok=True)

# Red, so the app's accent setting can hue-rotate it to the viewer's colour
ACCENT = np.array([229, 9, 20], np.float32) / 255.0
TEXT = "HANK"

# Timeline (seconds). intro_audio.py uses the same numbers.
T_DRAW, T_TAUT = 0.25, 1.05     # the thread crosses the screen and pulls tight
T_PLUCK = 1.05                  # it's plucked: a small vibration that settles
T_RISE, T_RISE_STEP, T_RISE_DUR = 1.12, 0.055, 0.62
T_SHEEN, T_SHEEN_END = 1.95, 2.75
T_SINK, T_SINK_STEP, T_SINK_DUR = 3.02, 0.04, 0.38
T_GATHER, T_GATHER_END = 3.38, 3.85
T_END = 3.95


def clamp(x):
    return min(max(x, 0.0), 1.0)


def ease_out_expo(x):
    x = clamp(x)
    return 1.0 if x >= 1 else 1 - 2 ** (-10 * x)


def ease_out_quint(x):
    return 1 - (1 - clamp(x)) ** 5


def ease_in_cubic(x):
    return clamp(x) ** 3


def ease_in_out(x):
    x = clamp(x)
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


# ---------------------------------------------------------------- the wordmark
SS = 2                                  # everything is drawn at 2x and scaled down
CAP = int(H * 0.21)                     # cap height on screen
font = ImageFont.truetype(FONT, int(CAP * SS / 0.7))   # Bebas Neue's caps are ~70% of its size
TRACK = CAP * SS * 0.05

letters = []                            # (mask, x offset) at 2x
x = 0.0
for ch in TEXT:
    l, t, r, b = font.getbbox(ch)
    m = Image.new("L", (r - l + 8, b - t + 8), 0)
    ImageDraw.Draw(m).text((4 - l, 4 - t), ch, font=font, fill=255)
    letters.append((m, x))
    x += (r - l) + TRACK
WORD_W = x - TRACK
WORD_H = max(m.size[1] for m, _ in letters)

CX, CY = W * SS / 2, H * SS / 2
BASE = CY + WORD_H / 2                  # the thread lies just under the letters' feet
GAP = CAP * SS * 0.07
LINE_Y = BASE + GAP
HALF = WORD_W / 2 + CAP * SS * 0.38     # the taut thread runs a little past the name
LINE_W = max(2.0, H * SS / 540)         # a hairline: 2 px at 1080p


def push(t):
    # A slow push-in while the name holds
    return 1.0 + 0.03 * ease_in_out((t - T_RISE) / (T_SINK + 0.3 - T_RISE))


def thread_points(t):
    """The thread as a polyline at 2x, and how bright it is."""
    if t < T_DRAW or t > T_END:
        return None, 0.0
    s = push(t)
    left_end, right_end = CX - HALF * s, CX + HALF * s
    # Drawing: the tip runs ahead, the tail follows it in from off-screen
    tip = -0.08 * W * SS + (right_end + 0.08 * W * SS) * ease_out_expo((t - T_DRAW) / (T_TAUT - T_DRAW))
    tail = -0.08 * W * SS + (left_end + 0.08 * W * SS) * ease_in_out((t - T_DRAW - 0.1) / (T_TAUT + 0.12 - T_DRAW - 0.1))
    # Gathering: both ends draw in to the centre
    g = ease_in_out((t - T_GATHER) / (T_GATHER_END - T_GATHER))
    tip = tip + (CX - tip) * g
    tail = tail + (CX - tail) * g
    if tip - tail < 1:
        return None, 0.0
    xs = np.linspace(tail, tip, 160)
    u = (xs - tail) / (tip - tail)
    # Slack while it's drawn, gone once it's taut
    slack = H * SS * 0.05 * (1 - ease_out_quint((t - T_DRAW - 0.15) / (T_TAUT - T_DRAW - 0.1)))
    ys = LINE_Y + slack * np.sin(np.pi * u) * np.sin(np.pi * u * 0.5 + 0.4)
    # The pluck: one string mode, damped
    if t >= T_PLUCK:
        d = t - T_PLUCK
        ys = ys + H * SS * 0.012 * math.exp(-d * 7.5) * math.sin(2 * math.pi * 11 * d) * np.sin(np.pi * u)
    bright = 1.0 - 0.85 * clamp((t - T_GATHER_END + 0.1) / (T_END - T_GATHER_END + 0.1))
    return list(zip(xs.tolist(), ys.tolist())), bright


def layers(t):
    """Letters and thread as separate float masks, at 2x."""
    word = Image.new("L", (W * SS, H * SS), 0)
    s = push(t)
    for i, (m, off) in enumerate(letters):
        rise = ease_out_quint((t - T_RISE - i * T_RISE_STEP) / T_RISE_DUR)
        sink = ease_in_cubic((t - T_SINK - (len(letters) - 1 - i) * T_SINK_STEP) / T_SINK_DUR)
        up = rise * (1 - sink)
        if up <= 0:
            continue
        mw, mh = int(m.size[0] * s), int(m.size[1] * s)
        ms = m.resize((mw, mh), Image.LANCZOS)
        x0 = CX + (off - WORD_W / 2) * s
        y0 = LINE_Y - GAP - mh + (1 - up) * (mh + GAP * 1.5)
        word.paste(ms, (int(round(x0)), int(round(y0))), ms)
    w = np.asarray(word, np.float32) / 255.0
    # The thread is a horizon: nothing of the name shows below it
    w[int(LINE_Y - LINE_W):, :] = 0

    line = Image.new("L", (W * SS, H * SS), 0)
    pts, bright = thread_points(t)
    if pts:
        ImageDraw.Draw(line).line(pts, fill=255, width=int(round(LINE_W)), joint="curve")
    ln = np.asarray(line, np.float32) / 255.0 * bright
    return w, ln, pts


def sheen(t, shape):
    """One soft diagonal highlight across the name while it holds."""
    p = (t - T_SHEEN) / (T_SHEEN_END - T_SHEEN)
    if p <= 0 or p >= 1:
        return 0.0
    hh, ww = shape
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    pos = (CX - WORD_W * 0.7) + ease_in_out(p) * WORD_W * 1.4
    d = (xx + (yy - CY) * 0.35) - pos
    return np.exp(-(d / (CAP * SS * 0.9)) ** 2) * 0.28 * math.sin(math.pi * p)


def blur(a, r):
    return np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255.0


def frame_at(t):
    # Motion blur from subframes inside the shutter (180°)
    acc_w = acc_l = None
    sub = args.sub
    for k in range(sub):
        w, ln, _ = layers(t + (k / sub - 0.5) * 0.5 / FPS)
        acc_w = w if acc_w is None else acc_w + w
        acc_l = ln if acc_l is None else acc_l + ln
    w, ln = acc_w / sub, acc_l / sub
    # Down to the output size
    w = np.asarray(Image.fromarray(np.uint8(w * 255)).resize((W, H), Image.LANCZOS), np.float32) / 255.0
    ln = np.asarray(Image.fromarray(np.uint8(np.clip(ln, 0, 1) * 255)).resize((W, H), Image.LANCZOS), np.float32) / 255.0

    sh = sheen(t, (H * SS, W * SS))
    if not isinstance(sh, float):
        sh = np.asarray(Image.fromarray(np.uint8(sh * 255)).resize((W, H), Image.LANCZOS), np.float32) / 255.0

    # The thread is hotter than the letters: its core runs toward white
    rgb = w[..., None] * ACCENT
    rgb = rgb + (w * sh)[..., None] * (1 - ACCENT) * 0.9
    rgb = rgb + ln[..., None] * (ACCENT * 0.6 + 0.4)
    # Bloom: a tight glow and a wide, faint one
    glow_src = w * 0.55 + ln * 1.8
    rgb = rgb + (blur(glow_src, H / 140) * 0.55)[..., None] * ACCENT
    rgb = rgb + (blur(glow_src, H / 28) * 0.35)[..., None] * ACCENT
    rgb = np.clip(rgb, 0, 1) ** (1 / 1.05)
    return Image.fromarray(np.uint8(rgb * 255 + 0.5))


def render(i):
    path = os.path.join(args.out, f"f{i:04d}.png")
    frame_at(i / FPS).save(path)
    return path


if __name__ == "__main__":
    frames = [int(f) for f in args.frames.split(",") if f] or list(range(N))
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as ex:
        for _ in ex.map(render, frames, chunksize=4):
            pass
    print(f"{len(frames)} frames in {args.out}")
