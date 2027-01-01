"""Writes the game's music: an original march, played by an orchestra of free samples.

Needs: fluidsynth, ffmpeg, the MuseScore_General soundfont (MIT), and numpy, scipy, soundfile, mido.
    python3 tools/audio/music.py            # writes client/src/audio/music/*.mp3
Every piece is played three times over when it loops, and the middle one is kept, so the echo of the end is
already under the start. `PAD` seconds are added on both sides; client/src/music.js loops inside them.
"""
import os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import mido, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt

FONT = os.environ.get('SOUNDFONT', '/usr/share/sounds/sf2/MuseScore_General_Full.sf2')
OUT = os.path.join(os.path.dirname(__file__), '../../client/src/audio/music')
SR, PAD = 44100, 0.25
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def p(s): return 12 * (int(s[-1]) + 1) + N[s[0]] + s.count('#') - s.count('b')
CHORD = {'Dm': 'D F A', 'Bb': 'Bb D F', 'F': 'F A C', 'C': 'C E G', 'Gm': 'G Bb D', 'A': 'A C# E', 'D': 'D F# A', 'G': 'G B D', 'Bm': 'B D F#'}
def tones(c, lo):
    """The chord's three notes, stacked upward from the first root at or above lo."""
    cls = [p(n + '0') % 12 for n in CHORD[c].split()]; r = lo + (cls[0] - lo) % 12
    return [r, r + (cls[1] - cls[0]) % 12, r + (cls[2] - cls[0]) % 12]
def near(c, lo, hi):
    """Every note of the chord between lo and hi: close harmony that moves little from bar to bar."""
    cls = {p(n + '0') % 12 for n in CHORD[c].split()}; return [n for n in range(lo, hi) if n % 12 in cls]

# instrument: (program, level, pan -1..1)
BAND = {'trumpet': (56, 1.0, .25), 'horn': (60, 1.15, -.35), 'trombone': (57, .8, .4), 'tuba': (58, .8, .3), 'strings': (48, .8, -.15),
        'celli': (42, 2.6, .3), 'basses': (43, 2.6, .4), 'violins': (48, 1.5, -.4), 'choir': (52, 1.0, 0), 'timpani': (47, 1.9, .1), 'taiko': (116, 1.2, -.1), 'kit': (-1, 1.5, .05), 'bells': (14, 1.2, -.3)}

class Piece:
    def __init__(s, bpm, bars): s.bpm, s.bars, s.notes = bpm, bars, {k: [] for k in BAND}; s.metal = []; s.rng = np.random.default_rng(7)
    def add(s, who, beat, dur, note, vel): s.notes[who].append((beat, dur, note, vel))
    def tune(s, who, bar, text, vel=100, up=0, legato=.94):
        """'D4:1.5 E4:.5 -:1' from the start of a bar."""
        b = bar * 4
        for w in text.replace('|', ' ').split():
            n, d = w.split(':'); d = float(d)
            if n != '-': s.add(who, b, d * legato, p(n) + up, vel + (6 if b % 4 == 0 else 0))
            b += d
    def drive(s, bar, c, vel=80, hi=True):
        """The engine of the march: low strings in eighths with a gallop on the last beat."""
        r, t, f = tones(c, p('C2')); 
        for i, n in enumerate([r, r, f, r, r, r, f, None]):
            b = bar * 4 + i / 2; v = vel + (22 if i in (0, 3, 6) else 0)
            if n is None: 
                for k in (0, .25): s.add('celli', b + k, .2, r + 12, v - 4); s.add('basses', b + k, .2, r, v - 8)
                continue
            s.add('celli', b, .32, n + 12, v); s.add('basses', b, .32, n, v - 4)
        if hi:
            for i in range(8): s.add('violins', bar * 4 + i / 2, .28, near(c, p('D4'), p('D5'))[[0, 1, 2, 1, 0, 1, 2, 1][i] % 3], vel - 18 + (14 if i in (0, 3, 6) else 0))
    def pad(s, bar, c, beats=4, vel=70, who=('strings', 'horn'), lo='A3', hi='A4', off=0):
        for w in who:
            for n in near(c, p(lo), p(hi)): s.add(w, bar * 4 + off, beats * .98, n, vel)
    def low(s, bar, c, beats=4, vel=88, off=0):
        r, t, f = tones(c, p('D2') if c not in ('C',) else p('C2')); s.add('tuba', bar * 4 + off, beats * .95, r, vel); s.add('trombone', bar * 4 + off, beats * .95, r + 12, vel); s.add('trombone', bar * 4 + off, beats * .95, f + 12 if f < r + 12 else f, vel - 8)
    def snare(s, bar, vel=70, fill=False):
        hits = [(0, 1), (.5, .55), (.75, .6), (1, .8), (1.5, .55), (2, .95), (2.5, .55), (2.75, .6), (3, .8), (3.25, .5), (3.5, .7), (3.75, .6)] if not fill else [(i / 4, .45 + i / 30) for i in range(16)]
        for b, k in hits: s.add('kit', bar * 4 + b, .1, 38, int(vel * k))
    def boom(s, bar, c='Dm', vel=100, beats=(0, 2.5, 3)):
        r = tones(c, p('F2'))[0]; r = r if r <= p('D3') else r - 12
        for i, b in enumerate(beats): s.add('timpani', bar * 4 + b, .8, r, vel - (0 if b == 0 else 18)); s.add('taiko', bar * 4 + b, .5, 45, vel - 15 - (0 if b == 0 else 14))
        s.add('kit', bar * 4, .5, 36, vel)
    def crash(s, bar, vel=100, off=0): s.add('kit', bar * 4 + off, 3, 57, vel); s.add('kit', bar * 4 + off, 3, 49, vel - 20)
    def roll(s, bar, c, beats=4, a=45, z=110, off=0):
        r = tones(c, p('F2'))[0]; r = r if r <= p('D3') else r - 12; k = int(beats * 6)
        for i in range(k): s.add('timpani', bar * 4 + off + i / 6, .2, r, int(a + (z - a) * i / k))
    def clank(s, bar, beats=(1, 3), vel=.5): s.metal += [(bar * 4 + b, vel) for b in beats]

def stem(piece, who, times, tmp):
    prog, level, pan = BAND[who]; notes = piece.notes[who]; total = (piece.bars * 4 * times) * 60 / piece.bpm + 6
    if not notes: return np.zeros((int(total * SR), 2))
    mid = mido.MidiFile(ticks_per_beat=480); tr = mido.MidiTrack(); mid.tracks.append(tr); ch = 9 if prog < 0 else 0
    tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(piece.bpm))); tr.append(mido.Message('program_change', channel=ch, program=48 if prog < 0 else prog)); tr.append(mido.Message('control_change', channel=ch, control=7, value=110))
    ev = []; r = np.random.default_rng(len(who) * 31)
    # People don't play on the grid. Each pass strays the same way, so the seam of a loop can't be heard.
    loose = [(r.normal(0, .008 if who in ('kit', 'timpani', 'taiko') else .016), r.normal(0, 3)) for _ in notes]
    for k in range(times):
        for (b, d, n, v0), (j, dv) in zip(notes, loose):
            v = int(np.clip(v0 + dv, 1, 127)); a = max(0, int((b + k * piece.bars * 4 + j) * 480))
            ev += [(a, 1, n, v), (a + max(20, int(d * 480)), 0, n, 0)]
    ev.sort(key=lambda e: (e[0], e[1])); t = 0
    for a, on, n, v in ev: tr.append(mido.Message('note_on' if on else 'note_off', channel=ch, note=n, velocity=v, time=a - t)); t = a
    f = os.path.join(tmp, who); mid.save(f + '.mid')
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', str(SR), '-F', f + '.wav', FONT, f + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    a, _ = sf.read(f + '.wav', always_2d=True); a = a[:int(total * SR)]; a = np.pad(a, ((0, int(total * SR) - len(a)), (0, 0)))
    return a * level * np.array([np.sqrt(1 - max(0, pan)), np.sqrt(1 + min(0, pan))])

def hall(seconds=2.4, seed=3):
    """The echo of a big hangar."""
    r = np.random.default_rng(seed); n = int(seconds * SR); t = np.arange(n) / SR; ir = r.normal(size=(n, 2)) * np.exp(-t * 6.9 / seconds)[:, None]
    ir = sosfilt(butter(2, [180, 5200], 'band', fs=SR, output='sos'), ir, axis=0); ir[:int(.018 * SR)] = 0
    for d, g in ((.021, 9), (.034, 7), (.047, 5), (.063, 4)): ir[int(d * SR), 0] += g; ir[int((d + .004) * SR), 1] += g
    return ir / np.sqrt((ir ** 2).sum(0))

def anvil(v):
    t = np.arange(int(.5 * SR)) / SR; return v * sum(g * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, g, d in ((1180, .5, 14), (1873, .4, 18), (2990, .3, 26), (4410, .2, 34), (233, .5, 20)))

def play(piece, name, loop, tail=0, rate=112):
    times = 3 if loop else 1
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(4) as ex: stems = list(ex.map(lambda w: stem(piece, w, times, tmp), BAND))
    mix = sum(stems); spb = 60 / piece.bpm
    for k in range(times):
        for b, v in piece.metal: i = int((b + k * piece.bars * 4) * spb * SR); a = anvil(v)[:, None] * [.05, .07]; mix[i:i + len(a)] += a[:len(mix) - i]
    wet = np.stack([fftconvolve(mix[:, c], hall()[:, c])[:len(mix)] for c in (0, 1)], 1); mix = mix + wet * .2
    mix = sosfilt(butter(2, 32, 'high', fs=SR, output='sos'), mix, axis=0)
    mix = mix + .3 * sosfilt(butter(1, 2600, 'high', fs=SR, output='sos'), mix, axis=0) # air, for small speakers
    # Level: loud parts pushed down gently, so the quiet start is heard on a phone.
    env = np.sqrt(np.maximum(1e-9, fftconvolve((mix ** 2).mean(1), np.hanning(int(.3 * SR)) / np.hanning(int(.3 * SR)).sum(), 'same'))); ref = np.percentile(env, 70); mix = mix * (np.maximum(env, ref * .05) / ref)[:, None] ** -.3
    n = piece.bars * 4 * spb
    if loop:
        # The end melts into what came before the start, so the jump back lands on the same wave.
        i, j, q, x = round(n * SR), round(2 * n * SR), round(PAD * SR), round(.08 * SR); w = np.linspace(0, 1, x)[:, None]; mix[j - x:j] = mix[j - x:j] * (1 - w) + mix[i - x:i] * w; mix[j:j + q] = mix[i:i + q]; a = mix[i - q:j + q]
    else: a = mix[:int((n + tail) * SR)].copy(); k = int(min(3, tail + 1) * SR); a[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None] ** 2
    a = np.tanh(a / np.percentile(np.abs(a), 99.7) * .9) * .82; os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav') as w: sf.write(w.name, a, SR); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w.name, '-b:a', f'{rate}k', os.path.join(OUT, name + '.mp3')], check=True)
    print(name, f'{len(a) / SR:.2f}s, loop {n:.4f}s' if loop else f'{len(a) / SR:.2f}s', 'peak %.2f rms %.3f' % (np.abs(a).max(), np.sqrt((a ** 2).mean())))

THEME = 'D4:1.5 E4:.5 F4:1 A4:1 | Bb4:1.5 A4:.5 F4:2 | A4:1.5 G4:.5 F4:1 C5:1 | G4:3 E4:.5 F4:.5 | D4:1.5 E4:.5 F4:1 A4:1 | D5:2.5 C5:.5 Bb4:1 | Bb4:1.5 A4:.5 G4:1 Bb4:1 | A4:3 A4:.5 A4:.5'
RISE = 'D5:1.5 A4:.5 D5:1 E5:1 | F5:2.5 E5:.5 D5:1 | C5:1.5 F5:.5 A5:2 | G5:3 F5:.5 E5:.5 | D5:1.5 G5:.5 Bb5:1 A5:1 | F5:2 D5:1 F5:1 | G5:1.5 F5:.5 E5:1 G5:1 | F#5:4'
def title():
    s = Piece(104, 28)
    for b in range(4): s.drive(b, 'Dm', 62 + b * 6, b > 1); s.snare(b, 38 + b * 9, b == 3); s.boom(b, 'Dm', 74 + b * 7); s.clank(b, vel=.5)
    s.pad(2, 'Dm', 4, 52, ('horn',), 'D3', 'B3'); s.pad(3, 'A', 4, 66, ('horn',), 'E3', 'B3'); s.roll(3, 'A', 2, off=2)
    for i, c in enumerate('Dm Bb F C Dm Bb Gm A'.split()): b = 4 + i; s.drive(b, c, 70); s.low(b, c, vel=70 + i); s.pad(b, c, vel=54, who=('strings',)); s.snare(b, 56 + i, i == 7); s.boom(b, c, 88, (0, 3) if i < 7 else (0, 1, 2, 3)); s.clank(b, vel=.4)
    s.tune('horn', 4, THEME, 108); s.tune('trombone', 4, THEME, 74, -12); s.crash(4, 82); s.roll(11, 'A', 2, 60, 118, 2)
    for i, c in enumerate('Dm Bb F C Gm Bb C D'.split()): b = 12 + i; s.drive(b, c, 84); s.low(b, c, vel=92); s.pad(b, c, vel=72, who=('strings', 'choir'), hi='D5'); s.pad(b, c, vel=66, who=('horn',), lo='D3', hi='D4'); s.snare(b, 74, i in (3, 7)); s.boom(b, c, 104); s.clank(b, vel=.6)
    s.tune('trumpet', 12, RISE, 104); s.tune('violins', 12, RISE, 92, 0, 1); s.tune('horn', 12, RISE, 96, -12); s.tune('bells', 12, 'D5:4 | F5:4 | A5:4 | G5:4 | Bb5:4 | F5:4 | G5:4 | F#5:4', 70); s.crash(12, 108); s.crash(16, 98); s.crash(19, 104)
    for i, c in enumerate('Bb C Dm Dm Bb C Dm A'.split()): b = 20 + i; q = i > 3; s.drive(b, c, 74 - i * 3); s.low(b, c, vel=84 - i * 4); s.pad(b, c, vel=66 - i * 3, who=('strings', 'choir')); s.snare(b, 62 - i * 3); s.boom(b, c, 92 - i * 3, (0, 3)); s.clank(b, vel=.45)
    s.tune('trumpet', 20, 'F5:1.5 D5:.5 Bb4:1 F5:1 | E5:1.5 C5:.5 G4:1 E5:1 | D5:4', 92); s.tune('horn', 20, 'F4:1.5 D4:.5 Bb3:1 F4:1 | E4:1.5 C4:.5 G3:1 E4:1 | F4:4 | -:4 | D4:1.5 E4:.5 F4:2 | E4:1.5 F4:.5 G4:2 | A4:4 | E4:4', 94)
    return s
def runway():
    s = Piece(126, 8)
    for b, c in enumerate('Dm Dm Bb C Dm Dm Bb A'.split()): s.drive(b, c, 72, b > 3); s.snare(b, 54 + b * 2, b == 7); s.boom(b, c, 88, (0, 2.5, 3)); s.clank(b, vel=.5); s.low(b, c, .8, 84); s.low(b, c, .8, 78, 1.5); s.low(b, c, .8, 82, 3)
    s.tune('horn', 4, 'D4:3 A3:1 | F4:3 E4:1 | D4:2 F4:2 | E4:4', 84)
    for b, c in enumerate('Dm Dm Bb A'.split()): s.pad(4 + b, c, vel=50, who=('strings',))
    return s
def takeoff():
    s = Piece(126, 17); chords = 'Dm Bb F C Gm Bb C A D G Bm A Bb C D D D'.split()
    for b, c in enumerate(chords[:14]): s.drive(b, c, 88); s.low(b, c, vel=98); s.pad(b, c, vel=76, who=('strings', 'choir'), hi='D5'); s.pad(b, c, vel=70, who=('horn',), lo='D3', hi='D4'); s.snare(b, 78, b in (3, 7, 13)); s.boom(b, c, 108); s.clank(b, vel=.5)
    top = RISE.rsplit('|', 1)[0] + '| A5:2 E5:1 C#5:1 | A4:1.5 D5:.5 F#5:2 | G5:1.5 F#5:.5 D5:2 | D5:1.5 F#5:.5 B5:2 | A5:2 E5:1 C#5:1 | D5:1.5 F5:.5 Bb5:2 | E5:1.5 G5:.5 C6:1 G5:1 | F#5:1.5 F#5:.5 A5:2'
    s.tune('trumpet', 0, top, 108); s.tune('violins', 0, top, 98, 0, 1); s.tune('horn', 0, top, 102, -12)
    for b in (0, 4, 8, 12, 14): s.crash(b, 110)
    s.roll(7, 'A', 2, 60, 122, 2); s.roll(13, 'C', 2, 60, 122, 2); s.snare(14, 84); s.boom(14, 'D', 116); s.drive(14, 'D', 90)
    for b, d, v in ((15, 1, 118), (15.5, 1, 112), (16, 4, 120)): # two hits and home
        o = (b % 1) * 4; k = int(b); s.low(k, 'D', d, v, o); s.pad(k, 'D', d, v - 8, ('strings', 'horn', 'choir', 'trumpet'), 'F#4', 'B5', o); s.add('timpani', b * 4, 1, p('D3'), v); s.add('kit', b * 4, 1, 36, v); s.crash(k, v - 8, o); s.add('basses', b * 4, d, p('D2'), v); s.add('celli', b * 4, d, p('D3'), v)
    return s
ALL = {'title': lambda: play(title(), 'title', True), 'runway': lambda: play(runway(), 'runway', True), 'takeoff': lambda: play(takeoff(), 'takeoff', False, 2.5)}
if __name__ == '__main__':
    for k in sys.argv[1:] or ALL: ALL[k]()
