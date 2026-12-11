#!/usr/bin/env python3
"""Sound for the Hank intro, synced to render_intro.py's timeline. Writes 48 kHz stereo WAV.

A soft draw of air as the thread crosses, a low plucked string when it's pulled taut, and a
quiet fall when the name sinks back.

usage: intro_audio.py OUT.wav
"""
import sys
import wave

import numpy as np

SR = 48000
DURATION = 4.2
T_DRAW, T_PLUCK = 0.25, 1.05
T_SINK, T_GATHER_END = 3.02, 3.85

n = int(DURATION * SR)
t = np.arange(n) / SR
rng = np.random.default_rng(7)
L = np.zeros(n)
R = np.zeros(n)


def add(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    sig = sig[: n - i] * gain
    L[i:i + len(sig)] += sig * np.cos((pan + 1) * np.pi / 4)
    R[i:i + len(sig)] += sig * np.sin((pan + 1) * np.pi / 4)


def lowpass(x, a):
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc)
        y[i] = acc
    return y


def pluck(freq, secs, damp=0.996):
    # Karplus–Strong: a string, not a synth
    period = int(SR / freq)
    buf = lowpass(rng.uniform(-1, 1, period), 0.5)
    out = np.empty(int(secs * SR))
    for i in range(len(out)):
        v = buf[i % period]
        out[i] = v
        buf[i % period] = damp * 0.5 * (v + buf[(i + 1) % period])
    return out


# The draw: filtered air, panned left to right with the thread
d = int((T_PLUCK - T_DRAW) * SR)
air = lowpass(rng.normal(0, 1, d), 0.06)
env = np.sin(np.linspace(0, np.pi, d)) ** 2 * np.linspace(0.4, 1, d)
for k, pan in enumerate(np.linspace(-0.7, 0.5, 8)):
    seg = slice(k * d // 8, (k + 1) * d // 8)
    part = np.zeros(d)
    part[seg] = (air * env)[seg]
    add(part, T_DRAW, pan, 0.22)

# The pluck: a low A and its fifth, with a soft thump under it
add(pluck(110, 2.9), T_PLUCK, -0.1, 0.55)
add(pluck(164.8, 2.6, 0.995), T_PLUCK + 0.012, 0.15, 0.32)
th = np.sin(2 * np.pi * 55 * t[:SR // 3]) * np.exp(-t[:SR // 3] * 14)
add(th, T_PLUCK, 0, 0.35)

# The sink: a quiet, falling tone
s = int((T_GATHER_END - T_SINK) * SR)
f = np.linspace(330, 165, s)
fall = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.linspace(0, np.pi, s)) ** 2
add(fall, T_SINK, 0, 0.08)

# A small room
for delay, g in [(0.031, 0.25), (0.047, 0.2), (0.073, 0.14), (0.113, 0.09)]:
    k = int(delay * SR)
    L[k:] += g * R[:-k]
    R[k:] += g * L[:-k]

peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.7, R / peak * 0.7
fade = int(0.25 * SR)
L[-fade:] *= np.linspace(1, 0, fade)
R[-fade:] *= np.linspace(1, 0, fade)
pcm = (np.stack([L, R], 1) * 32767).astype("<i2")
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
