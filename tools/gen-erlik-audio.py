# Erlik Han and his Körmös: every sound synthesized from scratch (no samples, no web service), same licence as the code.
# (owner 2026-12-23: "seslerini hiç beğenmedim"; before, he had Tepegöz's and Evren's roars played slower)
# The voice is kargyraa, the deepest throat singing of the steppe: glottal pulses with the vocal folds and the false folds an
# octave apart, shaped by a throat longer than a man's, in a stone hall under the earth.
#   py -3 tools/gen-erlik-audio.py [only]      needs numpy, scipy, ffmpeg; writes assets/sfx/erlik_*.mp3, kormos_*.mp3 only
import os, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR, OUT = 44100, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sfx')
R = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def curve(d, pts):   # smooth line through (share of the length, value)
    x = np.linspace(0, 1, int(d * SR)); return np.interp(x, [p[0] for p in pts], [p[1] for p in pts])
def bp(x, lo, hi, n=2): return sosfilt(butter(n, [lo, min(hi, SR / 2.1)], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, n=2): return sosfilt(butter(n, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, n=2): return sosfilt(butter(n, f, 'highpass', fs=SR, output='sos'), x)
VOW = {'u': (300, 620, 2200), 'o': (430, 800, 2350), 'a': (680, 1120, 2450), 'e': (460, 1750, 2500), 'i': (290, 2050, 2750), 'ı': (340, 1350, 2350)}
def formants(x, vow, size=.84):   # vow: [(share, vowel), ...]; a bank of resonators, crossfaded in short frames
    n = len(x); H = 1024; out = np.zeros(n + H * 2); w = np.hanning(H * 2); K = [(p, np.array(VOW[v]) * size) for p, v in vow]
    f = np.array([[np.interp(i / n, [k[0] for k in K], [k[1][j] for k in K]) for j in range(3)] for i in range(0, n, H)])
    pad = np.concatenate([np.zeros(H * 4), x, np.zeros(H * 4)])
    for i in range(len(f)):
        a = i * H; seg = pad[a + H * 2: a + H * 6 - H]   # (a run-up of one frame so the resonators have settled)
        y = np.zeros(len(seg))
        for j, (g, bw) in enumerate([(.8, 80), (.95, 110), (.6, 170)]):
            r = np.exp(-np.pi * bw / SR); c = 2 * r * np.cos(2 * np.pi * f[i][j] / SR); y += g * lfilter([(1 - r) * 6], [1, -c, r * r], seg)
        y = y[H:H * 3]; out[a:a + H * 2] += y * w
    y = out[H:n + H]; hi = hp(y, 750, 2); k = np.std(y) / (np.std(hi) + 1e-9)
    return y + hi * min(8, .75 * k)   # presence: whatever the vowel, the part above 750 Hz is loud enough for a laptop's speaker
def pulse(k, o, c): return np.where(k < o, np.sin(np.pi * k / (2 * o)) ** 2, np.clip(1 - (k - o) / c, 0, 1))   # opens slowly, shuts at once: the shutting makes the rasp
def throat(d, f0, vow, rough=.35, breath=.05, size=.84, sub=.75, over=0):
    f = curve(d, f0) * (1 + .012 * np.sin(2 * np.pi * 4.6 * T(d) + R.uniform(0, 6)) * np.minimum(1, T(d) * 2)) * (1 + .01 * lp(R.normal(0, 1, int(d * SR)), 9) * 12)
    ph = np.cumsum(f) / SR; k = ph % 1; s = pulse(k, .46, .025); s = np.diff(s, prepend=0) * 30   # folds
    k2 = (ph / 2) % 1; s2 = pulse(k2, .3, .02); s2 = np.diff(s2, prepend=0) * 45                  # false folds, an octave under
    x = s * (1 - sub * .45) + s2 * sub; x *= 1 + rough * lp(R.normal(0, 1, len(x)), 70) * 5
    x = x - .7 * np.concatenate([[0], x[:-1]]); x /= np.std(x) + 1e-9   # brighter: the voice has to carry on a laptop's speaker
    x += breath * R.normal(0, 1, len(x)) * (.3 + np.where(k < .5, .7, 0)); y = formants(x, vow, size)
    if over:   # one overtone sung out above the drone, stepping through the scale
        steps = np.interp(np.linspace(0, 1, len(f)), np.linspace(0, 1, 6), [8, 9, 10, 12, 10, 9]); y += over * np.sin(2 * np.pi * np.cumsum(f * np.round(steps)) / SR) * np.std(y) * 2
    return np.tanh(y / (np.std(y) * 3.2 + 1e-9))
def env(x, a, r, p=1.6): n = len(x); e = np.minimum(1, np.arange(n) / (a * SR)); q = np.clip((n - np.arange(n)) / (r * SR), 0, 1) ** p; return x * e * q
IR = {}
def hall(x, wet=.4, d=2.2, dark=2600, tail=1.4):   # a stone hall under the earth
    k = (d, dark)
    if k not in IR:
        t = T(d); h = R.normal(0, 1, len(t)) * np.exp(-t * 6.9 / d); h = .75 * lp(h, dark) + .5 * lp(h, 700); h[:int(.018 * SR)] = 0
        for ms, g in [(23, .8), (37, .6), (53, .5), (79, .35)]: h[int(ms * SR / 1000)] += g * 14
        IR[k] = h / np.sqrt(np.sum(h * h))
    y = fftconvolve(np.concatenate([x, np.zeros(int(tail * SR))]), IR[k])[:len(x) + int(tail * SR)]; dry = np.concatenate([x, np.zeros(int(tail * SR))])
    return dry * (1 - wet * .5) + y * wet * 1.5
def drum(d=1.4, f=52, hit=1.):   # a kös struck under the ground
    t = T(d); s = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.3 * np.exp(-t * 26))) / SR) * np.exp(-t * 4.2); s += .4 * np.sin(2 * np.pi * f * 1.59 * t) * np.exp(-t * 8); return s + hit * lp(R.normal(0, 1, len(t)), 900) * np.exp(-t * 45) * .8
def crack(d=1.3):   # earth breaking open
    t = T(d); x = lp(R.normal(0, 1, len(t)), 420) * np.exp(-t * 3) * 2.2; g = np.zeros(len(t))
    for _ in range(46): a = int(R.beta(1.2, 3) * len(t) * .9); n = min(len(t) - a, int(R.uniform(.004, .03) * SR)); g[a:a + n] += R.normal(0, 1, n) * np.exp(-np.linspace(0, 6, n)) * R.uniform(.3, 1)
    return x + bp(g, 180, 2600) * 1.6
def choir(d, root, chord, vow, size=.95, n=2):   # lost souls: airy voices, never quite together
    out = np.zeros(int(d * SR))
    for c in chord:
        for _ in range(n):
            dt = R.uniform(-.012, .012); f = [(0, root * c * (1 + dt)), (.5, root * c * (1 + dt + R.uniform(-.006, .006))), (1, root * c * (1 + dt - .012))]
            v = throat(d, f, vow, rough=.06, breath=.5, size=size * R.uniform(.94, 1.08), sub=.05); out += env(v, R.uniform(.12, .35) * d, .5 * d) * R.uniform(.7, 1)
    return out / np.sqrt(len(chord) * n)
def whisper(d, lo=900, hi=5200):
    x = R.normal(0, 1, int(d * SR)); s = np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, int(d * 11) + 2), R.uniform(0, 1, int(d * 11) + 2) ** 2)
    return formants(x, [(0, 'ı'), (.3, 'e'), (.55, 'u'), (.8, 'ı'), (1, 'o')], 1.05) * s * .5 + bp(x, lo, hi) * s * .16
def mix(*L):
    n = max(int(a * SR) + len(x) for a, g, x in L); o = np.zeros(n)
    for a, g, x in L: i = int(a * SR); o[i:i + len(x)] += x * g
    return o
unit = lambda x: x / (np.max(np.abs(x)) + 1e-9)
def noiseSweep(d, a, b):   # wind of a thrown flame: a band sliding from a to b Hz
    n = int(d * SR); x = R.normal(0, 1, n); o = np.zeros(n); H = 2048; w = np.hanning(H * 2)
    for i in range(0, n - H * 2, H): f = a * (b / a) ** (i / n); o[i:i + H * 2] += bp(x[i:i + H * 2], f * .65, f * 1.5) * w
    return o

def select(vow, f0, d, over=0): v = throat(d, f0, vow, rough=.3, over=over); low = throat(d, [(p, f / 2) for p, f in f0], vow, rough=.5, size=.76); return hall(env(unit(v) + .45 * unit(low), .05, .35), .42)
def shout(vow, f0, d): v = throat(d, f0, vow, rough=.9, breath=.14, sub=.95); return hall(mix((0, 1, env(unit(v), .025, .3)), (0, .5, unit(drum(.8, 58)))), .4)
def snort(): x = R.normal(0, 1, int(.42 * SR)); t = T(.42); return bp(x, 220, 1500) * (np.exp(-((t - .09) / .05) ** 2) + .8 * np.exp(-((t - .28) / .06) ** 2)) * (1 + .7 * np.sin(2 * np.pi * 34 * t))
SFX = {
  'erlik_select1': (lambda: select([(0, 'e'), (.38, 'e'), (.55, 'i'), (1, 'i')], [(0, 74), (.3, 78), (.55, 70), (1, 58)], 1.35), 15),
  'erlik_select2': (lambda: select([(0, 'u'), (.35, 'o'), (.7, 'a'), (1, 'u')], [(0, 62), (.4, 70), (1, 60)], 1.7, over=.22), 15),
  'erlik_select3': (lambda: select([(0, 'a'), (.45, 'o'), (1, 'u')], [(0, 82), (.25, 78), (1, 55)], 1.25), 15),
  'erlik_move1': (lambda: hall(mix((0, .8, unit(snort())), (.38, 1, env(unit(throat(.95, [(0, 66), (.4, 72), (1, 60)], [(0, 'o'), (.6, 'u'), (1, 'u')])), .05, .3))), .34), 16),
  'erlik_move2': (lambda: hall(mix((0, 1, env(unit(throat(.8, [(0, 60), (.5, 68), (1, 63)], [(0, 'ı'), (.5, 'a'), (1, 'a')])), .04, .25)), (.1, .4, unit(drum(.7, 48, .4))), (.42, .4, unit(drum(.7, 44, .4)))), .34), 16),
  'erlik_attack1': (lambda: shout([(0, 'o'), (.2, 'a'), (1, 'a')], [(0, 70), (.25, 104), (1, 84)], .95), 13),
  'erlik_attack2': (lambda: shout([(0, 'u'), (.3, 'a'), (.75, 'e'), (1, 'e')], [(0, 64), (.35, 98), (1, 72)], 1.15), 13),
  'erlik_call1': (lambda: hall(mix((0, 1, unit(drum(1.8, 46))), (.05, .6, unit(crack(1.5))), (.1, .75, env(unit(throat(2.1, [(0, 58), (.35, 73), (.8, 73), (1, 55)], [(0, 'u'), (.35, 'a'), (.75, 'o'), (1, 'u')], rough=.55)), .15, .7)), (.3, .55, unit(choir(2.3, 146, [1, 1.189, 1.498, 2], [(0, 'u'), (.5, 'a'), (1, 'u')]))), (.5, .3, unit(whisper(1.8)))), .5, 2.8, tail=1.6), 13),
  'erlik_call2': (lambda: hall(mix((0, 1, unit(drum(1.4, 50))), (.28, .8, unit(drum(1.8, 42))), (.3, .6, unit(crack(1.4))), (.32, .75, env(unit(throat(2., [(0, 65), (.3, 82), (1, 58)], [(0, 'e'), (.4, 'a'), (1, 'o')], rough=.6)), .12, .7)), (.2, .55, unit(choir(2.4, 130, [1, 1.189, 1.587, 2.378], [(0, 'o'), (.45, 'a'), (1, 'u')]))), (.1, .3, unit(whisper(2.1)))), .5, 2.8, tail=1.6), 13),
  'erlik_cast1': (lambda: hall(mix((0, .8, env(unit(noiseSweep(.75, 2600, 420)), .01, .5)), (0, .6, env(unit(choir(.8, 293, [1, 1.5], [(0, 'u'), (1, 'o')], 1.1)), .02, .5)), (0, .55, unit(drum(.6, 64, .5)))), .35, 1.5, 3600, .7), 17),
  'erlik_cast2': (lambda: hall(mix((0, .8, env(unit(noiseSweep(.8, 3100, 380)), .01, .5)), (0, .6, env(unit(choir(.85, 261, [1, 1.5], [(0, 'o'), (1, 'u')], 1.1)), .02, .5)), (0, .55, unit(drum(.6, 60, .5)))), .35, 1.5, 3600, .7), 17),
  'erlik_life1': (lambda: hall(env(unit(choir(1.9, 196, [1, 1.498, 2, 2.996], [(0, 'u'), (.5, 'o'), (1, 'u')], 1.05)), .5, 1.), .55, 2.6, 3800, 1.2), 21),
  'erlik_death1': (lambda: hall(mix((0, .9, env(unit(throat(2.8, [(0, 118), (.15, 124), (.6, 62), (1, 34)], [(0, 'e'), (.25, 'a'), (.7, 'o'), (1, 'u')], rough=.8, breath=.1)), .03, 1.1)), (.25, .55, unit(choir(3., 174, [1, 1.189, 1.498], [(0, 'a'), (.6, 'o'), (1, 'u')]))), (1.35, 1, unit(drum(2., 40))), (1.4, .8, unit(crack(2.))), (2., .35, unit(whisper(1.8)))), .5, 3.2, tail=1.8), 12),
  'kormos_rise1': (lambda: hall(mix((0, .8, env(unit(choir(.9, 220, [1, 1.06], [(0, 'u'), (.5, 'a'), (1, 'ı')], 1.12)), .15, .4)), (0, .8, unit(whisper(.9))), (0, .35, unit(crack(.6)))), .4, 1.6, 3800, .6), 18),
  'kormos_rise2': (lambda: hall(mix((0, .8, env(unit(choir(1., 185, [1, 1.12], [(0, 'o'), (.5, 'ı'), (1, 'u')], 1.12)), .15, .4)), (0, .8, unit(whisper(1.))), (0, .35, unit(crack(.6)))), .4, 1.6, 3800, .6), 18),
  'kormos_fade1': (lambda: hall(mix((0, .7, env(unit(choir(.8, 262, [1, .944], [(0, 'a'), (1, 'u')], 1.15)), .03, .6)), (0, .8, env(unit(whisper(.9)), .02, .6))), .45, 1.6, 3800, .6), 19),
}
only = sys.argv[1] if len(sys.argv) > 1 else ''
for name, (make, down) in SFX.items():
    if only not in name: continue
    x = make(); x = hp(np.asarray(x), 28); x[-int(.05 * SR):] *= np.linspace(1, 0, int(.05 * SR)); x = np.tanh(unit(x) * 1.25)
    act = np.abs(x) > .02 * np.max(np.abs(x)); rms = 20 * np.log10(np.sqrt(np.mean(hp(x, 180)[act] ** 2)) * 1.25)   # levelled by what a small speaker plays
    g = min(10 ** ((-down - rms) / 20), .89 / np.max(np.abs(x))); x = x * g
    w = tempfile.mktemp('.wav'); wavfile.write(w, SR, (x * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-ac', '1', '-b:a', '96k', os.path.join(OUT, name + '.mp3')], check=True); os.remove(w)
    print(name, '%.2f s' % (len(x) / SR), 'rms %.1f' % (20 * np.log10(np.sqrt(np.mean(x[act] ** 2)))), 'peak %.1f' % (20 * np.log10(np.max(np.abs(x)))))
