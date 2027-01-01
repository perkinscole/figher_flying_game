// Every noise is made here: no recordings. music.js and chatter.js play through the same way out.
let ac, out, engine, wind, hiss, ran = false, dead = false, asked = 0, built = 0; const fresh = []; export const sound = { on: true };
/** Runs `fn` when the way out had to be made again: whatever was playing on the old one is gone. */
export const renewed = (fn) => fresh.push(fn);
/** Start the sound, or get it back. `tap` is true inside a tap or a key press, the only time a phone lets a new way out make sound. */
export function wake(tap = false) {
  if (!ac) return build(); if (document.hidden) return;
  if (dead && tap && performance.now() - built > 2000) { const old = ac; ac = null; dead = false; build(); old.close().catch(() => {}); for (const fn of fresh) fn(); ac?.resume().catch(() => {}); return check(true); }
  if (ac.state !== 'running') { ac.resume().catch(() => {}); check(tap); }
}
/** Did that help? After a phone call or another app, an iPhone can refuse to go on, or say "running" while its clock stands still. */
function check(tap) { if (asked && !tap) return; clearTimeout(asked); const was = ac, t = ac.currentTime; asked = setTimeout(() => { asked = 0; if (ac !== was || document.hidden) return; if (ac.state === 'running' && ac.currentTime > t) { ran = true; dead = false; } else if (ac.state === 'running' || (tap && ran)) dead = true; }, 600); }
/** Once a second: is the clock moving? It can stop with no word from the phone. First a nudge, and if that doesn't help, a new way out at the next tap. */
let seen = null, stuck = 0;
setInterval(() => {
  const at = performance.now(); if (!ac || document.hidden || ac.state !== 'running') { seen = null; return; } if (seen?.ac === ac && at - seen.at < 700) return;
  if (seen?.ac !== ac) stuck = 0; else if (ac.currentTime > seen.t) { stuck = 0; dead = false; } else if (++stuck === 1) { const was = ac; was.suspend().catch(() => {}).then(() => { if (was === ac && !document.hidden) was.resume().catch(() => {}); }); } else dead = true;
  seen = ac && { ac, at, t: ac.currentTime };
}, 1000);
/** Back from another app or tab. Asks even if it says it is running: it may still be on its way to sleep. */
function back() { if (!ac || document.hidden) return; ac.resume().catch(() => {}); check(false); }
function build() {
  built = performance.now();
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); ac.onstatechange = (e) => { if (e.target.state === 'running') ran = true; }; out = ac.createGain(); out.gain.value = sound.on ? 0.5 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
  const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss = n;
  const g = ac.createGain(), f = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator(), chop = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain(); a.type = b.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0; lfo.type = 'triangle'; depth.gain.value = 0.42; chop.gain.value = 0.6; lfo.connect(depth); depth.connect(chop.gain); a.connect(f); b.connect(f); f.connect(chop); chop.connect(g); g.connect(out); for (const o of [a, b, lfo]) o.start(); engine = { g, f, a, b, lfo };
  const w = ac.createBufferSource(), wf = ac.createBiquadFilter(), wg = ac.createGain(); w.buffer = n; w.loop = true; wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.5; wg.gain.value = 0; w.connect(wf); wf.connect(wg); wg.connect(out); w.start(); wind = { g: wg, f: wf };
}
/** The way out to the speaker, once there is one. */
export const deck = () => ac && { ac, out };
document.addEventListener('visibilitychange', () => { if (document.hidden) ac?.suspend().catch(() => {}); else back(); }); addEventListener('pageshow', back); addEventListener('focus', back);
/** Noises made while the sound is asleep would all go off together when it wakes. */
const awake = () => ac && sound.on && ac.state === 'running';
export function setOn(v) { sound.on = v; if (out) out.gain.setTargetAtTime(v ? 0.5 : 0, ac.currentTime, 0.05); }
export function hum(thr, spd, storm, alive) { if (!ac) return; const t = ac.currentTime, hz = 34 + thr * 34 + spd * 0.16; engine.a.frequency.setTargetAtTime(hz, t, 0.12); engine.b.frequency.setTargetAtTime(hz * 1.507, t, 0.12); engine.lfo.frequency.setTargetAtTime(hz / 2.6, t, 0.12); engine.f.frequency.setTargetAtTime(260 + thr * 620, t, 0.12); engine.g.gain.setTargetAtTime(alive ? 0.05 + thr * 0.1 : 0, t, 0.15); wind.g.gain.setTargetAtTime(Math.min(0.3, spd / 900 + storm * 0.22), t, 0.3); wind.f.frequency.setTargetAtTime(330 + spd * 4 - storm * 160, t, 0.3); }
function burst(len, freq, vol, type = 'lowpass', end = 80) { if (!awake() || vol < 0.01) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = hiss; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(end, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len); }
function tone(a, b, len, vol, type = 'square') { if (!awake()) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(out); o.start(); o.stop(t + len); }
export const gun = (big, v = 1) => { burst(big ? 0.32 : 0.09, big ? 1500 : 3200, (big ? 0.6 : 0.3) * v, 'lowpass', 180); if (big) tone(130, 40, 0.18, 0.3 * v); };
export const boom = (v) => { burst(1.7, 900, 0.95 * v, 'lowpass', 40); tone(90, 28, 0.9, 0.5 * v, 'sine'); };
export const clank = () => { burst(0.07, 2600, 0.35, 'bandpass', 900); tone(310, 120, 0.08, 0.14); }; export const tick = () => tone(1300, 1000, 0.035, 0.12);
export const loot = () => { tone(440, 445, 0.09, 0.14, 'triangle'); setTimeout(() => tone(660, 668, 0.16, 0.16, 'triangle'), 80); }; export const cash = () => tone(880, 1180, 0.08, 0.1, 'triangle');
/** The stall and wheels-up horn: one beep. */
export const horn = (v) => tone(430, 424, 0.11, 0.05 + v * 0.09);
export const alarm = () => { for (let i = 0; i < 3; i++) setTimeout(() => tone(520, 760, 0.3, 0.16, 'sawtooth'), i * 380); }; export const thunder = () => { burst(3, 500, 0.8, 'lowpass', 35); }; export const thump = () => { burst(0.3, 300, 0.5); }; export const wrench = () => { for (let i = 0; i < 4; i++) setTimeout(() => burst(0.04, 3000, 0.2, 'bandpass', 2000), i * 55); };
