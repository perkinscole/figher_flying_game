"""Speaks the radio calls in client/src/audio/calls.json and makes them sound like an old radio.

The voices are made by Kokoro (Apache 2.0), not recorded from anybody. Needs ffmpeg, kokoro-onnx, and its two
files from https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 in the folder KOKORO.
    KOKORO=~/kokoro python3 tools/audio/radio.py            # every call that has no file yet
    KOKORO=~/kokoro python3 tools/audio/radio.py kill six   # these calls again
"""
import json, os, subprocess, sys, tempfile, zlib
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__)); AUDIO = os.path.join(HERE, '../../client/src/audio'); SR = 24000
# voice, language, speed, and how much the pitch moves
VOICES = {'TOWER': ('bf_emma', 'en-gb', 1.14, 1), 'CHIEF': ('am_fenrir', 'en-us', 1.1, .95), 'MERIDIAN': ('bm_george', 'en-gb', 1.08, 1), 'MAD HATTIE': ('af_bella', 'en-us', 1.15, 1.09), 'ONE-EYED LOU': ('am_onyx', 'en-us', 1.05, .93),
          'SOOTY PETE': ('bm_fable', 'en-gb', 1.18, 1.05), 'GRIM DOTTIE': ('bf_isabella', 'en-gb', 1.05, .96), 'KNUCKLES': ('am_adam', 'en-us', 1.1, .84), 'THE DENTIST': ('bm_lewis', 'en-gb', 1.0, 1), 'BLACK MARGE': ('af_kore', 'en-us', 1.08, .92), 'UNCLE RUST': ('am_santa', 'en-us', 1.1, .95)}
band = lambda a, lo, hi, n=3: sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), a)

def radio(a, seed, urgent):
    """Small speaker, hard-driven set, static underneath, and the click of the button at each end."""
    r = np.random.default_rng(seed); on = int(.17 * SR); off = int(.17 * SR); a = a / np.abs(a).max(); a = np.concatenate([np.zeros(on), a, np.zeros(off)]); n = len(a); t = np.arange(n) / SR
    a = band(a, 380, 3300); env = np.sqrt(np.convolve(a ** 2, np.ones(600) / 600, 'same')); a = a / (env + .12 * env.max()) # one loudness, like a real set
    a = np.tanh(a * (2.1 if urgent else 1.6)) ; a = a * (1 + .05 * np.sin(2 * np.pi * r.uniform(5, 8) * t))
    hiss = band(r.normal(size=n), 700, 4200, 2); crack = (r.random(n) < 7 / SR) * r.normal(0, 7, n); a = a + hiss * .07 + band(crack, 500, 4000, 2) * .5
    def click(at, length, loud): k = int(length * SR); e = np.exp(-np.arange(k) / SR * (5 / length)); a[at:at + k] += (band(r.normal(size=k), 500, 3800, 2) * e * loud)[:max(0, n - at)]
    click(0, .07, 1.1); click(n - off, .15, 1.5); a = band(a, 340, 3900, 2); f = int(.006 * SR); a[:f] *= np.linspace(0, 1, f); a[-f * 3:] *= np.linspace(1, 0, f * 3)
    return a / np.sqrt((a ** 2).mean()) * .17

def main(only):
    from kokoro_onnx import Kokoro
    d = os.environ.get('KOKORO', '.'); k = Kokoro(os.path.join(d, 'kokoro-v1.0.onnx'), os.path.join(d, 'voices-v1.0.bin')); calls = json.load(open(os.path.join(AUDIO, 'calls.json'))); out = os.path.join(AUDIO, 'radio'); os.makedirs(out, exist_ok=True); total = 0
    want = {f'{key}-{i}.mp3' for key, c in calls.items() for i in range(len(c['lines']))}
    for f in set(os.listdir(out)) - want: os.remove(os.path.join(out, f))
    for key, c in calls.items():
        voice, lang, speed, pitch = VOICES[c['who']]
        for i, text in enumerate(c['lines']):
            f = os.path.join(out, f'{key}-{i}.mp3')
            if os.path.exists(f) and key not in only: continue
            a, sr = k.create(text, voice=voice, lang=lang, speed=speed * (1.06 if c['pri'] == 3 else 1) / pitch); assert sr == SR
            a = resample_poly(a, 100, round(100 * pitch)) if pitch != 1 else a; loud = np.nonzero(np.abs(a) > .012 * np.abs(a).max())[0]; a = radio(a[max(0, loud[0] - 900):loud[-1] + 1], zlib.crc32(f'{key}{i}'.encode()), c['pri'] == 3); a = np.clip(a, -.97, .97); total += len(a) / SR
            with tempfile.NamedTemporaryFile(suffix='.wav') as w: sf.write(w.name, a, SR); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w.name, '-ac', '1', '-ar', '22050', '-b:a', '40k', f], check=True)
    print(f'{len(want)} calls, {total:.0f} s newly spoken')
if __name__ == '__main__': main(sys.argv[1:])
