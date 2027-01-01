// The band: one piece at a time, faded in and out, and turned down while somebody is on the radio.
import title from './audio/music/title.mp3'; import runway from './audio/music/runway.mp3'; import takeoff from './audio/music/takeoff.mp3';
import { deck, renewed } from './sound.js';
/** `loop` is the length in seconds of the part that goes round (see tools/audio/music.py). */
const SCORE = { title: { url: title, loop: 112 * 60 / 104, vol: 1 }, runway: { url: runway, loop: 32 * 60 / 126, vol: 0.6 }, takeoff: { url: takeoff, vol: 0.85 } };
const IN = 0.31; // far enough inside the file for the silence that some browsers leave at the start of an mp3
const tapes = new Map(); let want = null, on = true, now = null, low = false, bus;
/** The piece, ready to play. Kept only while it may be needed: a minute of music is large once unpacked. */
function tape(name) { if (!tapes.has(name)) { const t = fetch(SCORE[name].url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => new Promise((ok, no) => { deck().ac.decodeAudioData(b, ok, no); })); t.catch(() => tapes.delete(name)); tapes.set(name, t); } return tapes.get(name); }
function fade(len) { if (!now) return; const { ac } = deck(), t = ac.currentTime, { g, s } = now; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, len / 4); s.stop(t + len * 1.5); now = null; }
async function start() {
  const name = want; if (!deck() || !name || !on || now?.name === name) return;
  let buf; try { buf = await tape(name); } catch { return; } if (want !== name || !on || now?.name === name) return; // something else was asked for meanwhile
  fade(name === 'takeoff' ? 0.5 : 1.6); const { ac, out } = deck(), p = SCORE[name], s = ac.createBufferSource(), g = ac.createGain();
  if (!bus) { bus = ac.createGain(); bus.gain.value = low ? 0.42 : 1; bus.connect(out); }
  s.buffer = buf; g.gain.value = p.vol; if (p.loop) { s.loop = true; s.loopStart = IN; s.loopEnd = IN + p.loop; } s.connect(g); g.connect(bus); s.start(ac.currentTime, p.loop ? IN : 0);
  const me = now = { name, s, g }; s.onended = () => { g.disconnect(); if (now === me) { now = null; if (!p.loop && want === name) want = null; } };
}
// A new way out: play what should be playing. The march belongs to the moment of taking off, so it is not begun again.
renewed(() => { now = null; bus = null; low = false; tapes.clear(); if (want === 'takeoff') want = null; start(); });
export const music = {
  get on() { return on; }, get name() { return now?.name || null; },
  set(v) { on = v; if (v) start(); else if (deck()) fade(0.4); },
  play(name) { want = name; start(); },
  stop(len = 2) { want = null; if (deck()) fade(len); },
  ready(name) { if (deck() && on) tape(name).catch(() => {}); }, drop(name) { tapes.delete(name); },
  /** Somebody is talking. */
  duck(v) { low = v; if (bus) bus.gain.setTargetAtTime(v ? 0.42 : 1, deck().ac.currentTime, v ? 0.06 : 0.35); },
};
