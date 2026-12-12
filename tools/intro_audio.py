#!/usr/bin/env python3
"""Sound for the Hank intro, synced to render_intro.py's timeline. Writes 48 kHz stereo WAV.

A soft draw of air as the thread crosses, a low plucked string when it's pulled taut, and a
breath falling away when the name sinks back.

Mixed for TV speakers as much as headphones: TVs play almost nothing below ~150 Hz, so the
string's weight sits in its 2nd to 4th harmonics, and its bright upper harmonics die within a
fraction of a second (a long-ringing one is all a TV has left to play, and it reads as a whine).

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


def filtered(x, lo=None, hi=None):
    # brick-wall band in the frequency domain: fine for noise beds, never used on the string
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    if lo: X[f < lo] = 0
    if hi: X[f > hi] = 0
    return np.fft.irfft(X, len(x))


def sweep(x, start, end):
    # noise through a lowpass that moves from start Hz to end Hz: 64 blocks, crossfaded
    out = np.zeros(len(x))
    edges = np.linspace(0, len(x), 65).astype(int)
    for k in range(64):
        a, b = max(edges[k] - 512, 0), min(edges[k + 1] + 512, len(x))
        cut = start * (end / start) ** (k / 63)
        w = np.ones(b - a)
        w[:edges[k] - a] = np.linspace(0, 1, edges[k] - a)
        w[len(w) - (b - edges[k + 1]):] = np.linspace(1, 0, b - edges[k + 1])
        out[a:b] += filtered(x[a:b], 40, cut) * w
    return out


def string(freq, secs, pluck_at=0.2, ring=2.2):
    # A plucked string, built from its harmonics: plucked a fifth of the way along (so the 5th,
    # the one that rang on, isn't there at all), slightly stretched like a real wound string,
    # each harmonic dying faster the higher it is
    m = int(secs * SR)
    tt = np.arange(m) / SR
    out = np.zeros(m)
    for k in range(1, 40):
        f = k * freq * np.sqrt(1 + 0.00025 * k * k)
        if f > 9000: break
        amp = abs(np.sin(k * np.pi * pluck_at)) / k ** 1.25
        decay = ring / (1 + 0.15 * (k - 1) ** 1.8)
        out += amp * np.sin(2 * np.pi * f * tt + rng.uniform(0, 2 * np.pi)) * np.exp(-tt / decay)
    attack = np.minimum(tt / 0.003, 1)  # 3 ms: a finger, not a click
    return out * attack


# The draw: air, brightening as the thread speeds up, panned left to right with it
d = int((T_PLUCK - T_DRAW) * SR)
air = sweep(rng.normal(0, 1, d), 350, 1400)
env = np.sin(np.linspace(0, np.pi * 0.92, d)) ** 2 * np.linspace(0.35, 1, d)
pans = np.linspace(-0.7, 0.5, d)
air *= env
L[int(T_DRAW * SR):][:d] += 0.09 * air * np.cos((pans + 1) * np.pi / 4)
R[int(T_DRAW * SR):][:d] += 0.09 * air * np.sin((pans + 1) * np.pi / 4)

# The pluck: a low A and its fifth, two strings slightly apart, and a short knock of the wood
# (the knock sits around 150 Hz, where a TV speaker can still play it)
add(string(110, 3.1), T_PLUCK, -0.12, 0.62)
add(string(164.8, 2.8, 0.23, 1.7), T_PLUCK + 0.014, 0.18, 0.3)
kn = int(0.09 * SR)
knock = filtered(rng.normal(0, 1, kn), 90, 420) * np.exp(-np.arange(kn) / SR * 55)
add(knock, T_PLUCK, 0, 0.1)
pk = int(0.03 * SR)
pick = filtered(rng.normal(0, 1, pk), 2000, 7000) * np.exp(-np.arange(pk) / SR * 120)
add(pick, T_PLUCK, -0.12, 0.6)  # the fingertip leaving the string
sub = np.sin(2 * np.pi * 55 * t[:SR // 3]) * np.exp(-t[:SR // 3] * 12)
add(sub, T_PLUCK, 0, 0.18)

# The sink: the draw's air again, falling and darkening as the name goes back in
s = int((T_GATHER_END - T_SINK + 0.25) * SR)
fall = sweep(rng.normal(0, 1, s), 1100, 220) * np.sin(np.linspace(0, np.pi, s)) ** 2
add(fall, T_SINK, 0.1, 0.07)

# A small room: a short, dark tail, different in each ear
ir_n = int(0.7 * SR)
ir_t = np.arange(ir_n) / SR
dry_L, dry_R = L.copy(), R.copy()
for dry, out in [(dry_L, L), (dry_R, R)]:
    ir = filtered(rng.normal(0, 1, ir_n), 120, 5000) * np.exp(-ir_t * 6.9 / 0.55)
    ir[: int(0.012 * SR)] = 0  # 12 ms before the first reflection
    ir /= np.sqrt((ir ** 2).sum())
    wet = np.fft.irfft(np.fft.rfft(dry, 2 * n) * np.fft.rfft(ir, 2 * n), 2 * n)[:n]
    out += 0.22 * wet

# Master: nothing below 30 Hz (no speaker plays it, it only costs headroom); this peak puts the
# score at about -18 LUFS, as loud as the old one, so the volume settings still mean what they did
for ch in (L, R):
    ch[:] = filtered(ch, 30)
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.5, R / peak * 0.5
fade = int(0.25 * SR)
L[-fade:] *= np.linspace(1, 0, fade)
R[-fade:] *= np.linspace(1, 0, fade)
pcm = (np.stack([L, R], 1) * 32767).astype("<i2")
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
