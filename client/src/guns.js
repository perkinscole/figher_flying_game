// Gunfire, near and far, and what bullets do when they land. The shots themselves come from tools/audio/guns.py.
import { deck, sound } from './sound.js';
const FILES = import.meta.glob('./audio/guns/*.mp3', { query: '?url', import: 'default', eager: true }), kit = {}; let busy = 0, hitAt = 0, loading = false;
/** Fetch and unpack every shot, so that the first one fired is on time. */
export function load() {
  const d = deck(); if (!d || loading) return; loading = true;
  for (const [path, url] of Object.entries(FILES)) { const kind = path.match(/(\w+)-\d+\.mp3$/)[1]; fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => new Promise((ok, no) => { (deck() || d).ac.decodeAudioData(b, ok, no); })).then((buf) => { const a = buf.getChannelData(0); let i = 0; while (i < a.length && Math.abs(a[i]) < 0.02) i++; (kit[kind] ||= { n: 0, shots: [] }).shots.push({ buf, from: i / buf.sampleRate }); }).catch(() => { loading = false; }); } // `from` skips the silence an mp3 starts with
}
function play(kind, vol, { pan = 0, dull = 0, late = 0 } = {}) {
  const d = deck(), k = kit[kind]; if (!d || !k || !sound.on || d.ac.state !== 'running' || vol < 0.01 || busy > 30) return; const { ac, out } = d, s = ac.createBufferSource(), g = ac.createGain(); let end = g;
  const { buf, from } = k.shots[k.n++ % k.shots.length]; s.buffer = buf; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = vol * (0.88 + Math.random() * 0.24); s.connect(g);
  if (dull) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; end.connect(f); end = f; } if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; end.connect(p); end = p; }
  end.connect(out); busy++; s.onended = () => { busy--; end.disconnect(); }; s.start(ac.currentTime + late, from);
}
const LOUD = { light: 0.42, heavy: 0.44, cannon: 0.75 };
/** Your own guns. `kind` is light, heavy or cannon. `late` keeps the beat even when frames are not. */
export const fire = (kind, late) => play(kind, LOUD[kind], { late });
/** Somebody else's, `far` metres away. The air takes the sharp edge off first, and a long way off only the thud is left, a little late. */
export function other(kind, far, pan) { const near = Math.max(0, 1 - far / 900), away = Math.min(1, far / 450) * Math.max(0, 1 - far / 2600); play(kind, LOUD[kind] * 0.8 * near * near, { pan, dull: 700 + 11000 * near * near }); play('far', (kind === 'cannon' ? 0.6 : 0.38) * away, { pan: pan * 0.7, late: Math.min(1, far / 900) }); }
/** Your rounds going into them. Several can land in one frame: one thud is enough. */
export function hit() { const t = performance.now(); if (t - hitAt < 55) return; hitAt = t; play('hit', 0.42); }
/** Theirs going into you. */
export const hurt = (hard) => play('hurt', 0.45 + Math.min(0.4, hard / 30));
/** Which gun a plane carries. */
export const kindOf = (guns) => ({ twin30: 'light', quad50: 'heavy', cannon: 'cannon' })[guns] || 'light';
