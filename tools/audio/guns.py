"""Makes the gun sounds from noise and a falling thump: no recordings, nobody else's files.

    python3 tools/audio/guns.py     # writes client/src/audio/guns/*.mp3. Needs numpy, scipy, soundfile, ffmpeg
Each gun has a few shots that differ a little, because one shot over and over sounds like a machine.
"""
import os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

SR, OUT = 44100, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/src/audio/guns')
def cut(a, kind, f, n=2): return sosfilt(butter(n, f, kind, fs=SR, output='sos'), a)
def air(r, n, lo, hi):
    """Noise between two pitches, always equally loud."""
    a = cut(r.normal(size=n), 'band', [lo, hi]); return a / np.sqrt((a ** 2).mean())
def fall(t, tau, at=0): return np.where(t >= at, np.exp(-np.maximum(0, t - at) / tau), 0)
def thump(t, hi, lo, drop, tau): return np.sin(2 * np.pi * np.cumsum(lo + (hi - lo) * np.exp(-t / drop)) / SR) * fall(t, tau) * np.minimum(1, t / .0012)
def ring(r, t, f, tau): return sum(np.sin(2 * np.pi * q * r.uniform(.96, 1.04) * t + r.uniform(0, 6)) * fall(t, tau * r.uniform(.7, 1.2)) for q in f) / len(f)

def shot(r, long, size, drive, bright):
    """size: 1 is a rifle-size gun, 2 a cannon."""
    n = int(long * SR); t = np.arange(n) / SR; j = lambda v, k=.08: v * r.uniform(1 - k, 1 + k)
    crack = air(r, n, 2200, 11000) * fall(t, .005 * size) * .5 * bright
    blast = air(r, n, 700 / size, j(5600)) * fall(t, j(.019) * size) * .62 * bright + air(r, n, 190 / size, 1500) * fall(t, j(.034) * size) * .6
    body = thump(t, j(330 / size), j(84 / size ** .6), .012 * size, j(.046) * size) * .75 + thump(t, j(520 / size), j(190 / size ** .5), .008 * size, j(.026) * size) * .5
    bolt = sum(air(r, n, 1500, 4200) * fall(t, .004, j(at, .12)) * g for at, g in ((.019, .16), (.034, .11))) if size < 1.6 else 0
    roll = air(r, n, 120, 1100) * (fall(t, .1 * size, .02) * .13 + fall(t, .09 * size, j(.085)) * .08 + fall(t, .1 * size, j(.16)) * .05)
    return np.tanh((crack + blast + body + bolt + roll) * drive)
def far(r):
    """The same guns a long way off: the air keeps the top, and only the thud arrives, with its echo."""
    n = int(.7 * SR); t = np.arange(n) / SR; a = thump(t, 210, 92, .02, .05) * 1.1 + air(r, n, 110, 620) * (fall(t, .035) * .45 + fall(t, .12, r.uniform(.07, .1)) * .11 + fall(t, .15, r.uniform(.19, .24)) * .07)
    return np.tanh(cut(a, 'low', 900) * 1.6)
def hit(r):
    """Rounds going into somebody else's plane: torn sheet metal, dull, with no note to it."""
    n = int(.2 * SR); t = np.arange(n) / SR; return np.tanh((air(r, n, 420, 2300) * fall(t, .012) * .75 + thump(t, 300, 130, .01, .024) * .7 + air(r, n, 700, 1900) * fall(t, .016, r.uniform(.022, .035)) * .3) * 1.5)
def hurt(r):
    """Rounds going into your own: a bang on the skin right behind your head, and bits coming loose."""
    n = int(.42 * SR); t = np.arange(n) / SR; a = thump(t, 260, 84, .012, .05) * .8 + air(r, n, 300, 3400) * fall(t, .018) * .8 + cut(ring(r, t, (233, 347, 521, 689), .05), 'low', 1500) * .8
    for at in np.cumsum(r.uniform(.035, .08, 4)): a += air(r, n, 900, 3000) * fall(t, .007, at) * r.uniform(.1, .3)
    return np.tanh(a * 1.4)
KIT = {'light': (4, lambda r: shot(r, .4, 1, 1.5, 1)), 'heavy': (4, lambda r: shot(r, .5, 1.3, 1.9, .9)), 'cannon': (3, lambda r: shot(r, 1.1, 2.2, 2.2, .8)), 'far': (3, far), 'hit': (4, hit), 'hurt': (3, hurt)}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k, (many, make) in KIT.items():
        for i in range(many):
            a = make(np.random.default_rng(100 * len(k) + 7 * ord(k[1]) + i)); m = int(.03 * SR); a[-m:] *= np.linspace(1, 0, m); a = a / np.abs(a).max() * .9
            with tempfile.NamedTemporaryFile(suffix='.wav') as w: sf.write(w.name, a, SR); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w.name, '-ac', '1', '-b:a', '96k', os.path.join(OUT, f'{k}-{i}.mp3')], check=True)
