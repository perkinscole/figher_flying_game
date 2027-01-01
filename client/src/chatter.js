// Listens to the game and decides what the tower, the crew chief and the pirates have to say about it, and when the band plays.
import { dist, flat, qrot, qinv } from '../../shared/math.js';
import { PORT, WORLD, placeAt } from '../../shared/world.js';
import { statsOf } from '../../shared/parts.js';
import { forward } from '../../shared/flight.js';
import CALLS from './audio/calls.json';
import { Radio, side } from './radio.js';
import { music } from './music.js';
import { deck, renewed, sound } from './sound.js';

const FILES = import.meta.glob('./audio/radio/*.mp3', { query: '?url', import: 'default', eager: true }), tapes = new Map(), KEEP = 24;
const tapeOf = (id) => { let t = tapes.get(id); tapes.delete(id); t ||= fetch(FILES[`./audio/radio/${id}.mp3`]).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => new Promise((ok, no) => { deck().ac.decodeAudioData(b, ok, no); })); tapes.set(id, t); t.catch(() => tapes.delete(id)); if (tapes.size > KEEP) tapes.delete(tapes.keys().next().value); return t; };
const time = () => performance.now() / 1000; let src = null, turn = 0, show = () => {};
function say(key, i, c) {
  const words = c.lines[i], guess = 1 + words.length * 0.062, mine = ++turn; show(c.who, words);
  if (sound.on && deck()?.ac.state === 'running') tapeOf(`${key}-${i}`).then((buf) => {
    if (mine !== turn || !radio.air) return; const { ac, out } = deck(), g = ac.createGain(); src = ac.createBufferSource(); src.buffer = buf; g.gain.value = 1.15; src.connect(g); g.connect(out); src.start(); music.duck(true); radio.air.end = time() + buf.duration; src.onended = () => { g.disconnect(); if (mine === turn) music.duck(false); };
  }).catch(() => {}); // no signal: the words are still on the screen
  return guess;
}
const cut = () => { turn++; try { src?.stop(); } catch { /* it had ended */ } src = null; music.duck(false); };
const radio = new Radio(CALLS, say, cut), call = (k) => radio.call(k, time()), later = (k, s) => setTimeout(() => call(k), s * 1000);
renewed(() => { radio.hush(); tapes.clear(); });
const slug = (n) => 'pirate.' + n.toLowerCase().replace(/ /g, '-');

let S, met = false, up = null, was = {}, bandit = -99, anthem = -1e9, calm = 70, goal = '', goalAt = 0; const taunted = new Map();
/** Somebody is after you: say from where, and let him brag. */
function warn(from, name) { const t = time(); if (t - bandit < 13) return; const l = qrot(qinv(S.me.q), from.map((v, i) => v - S.me.p[i])); if (!call(side(l))) return; bandit = t; const k = name && slug(name); if (k && CALLS[k] && t - (taunted.get(name) ?? -99) > 45) { taunted.set(name, t); later(k, 2.6); } }
const news = {
  hi() { if (met) return; met = true; music.ready('takeoff'); music.play('runway'); later('ready', 1.5); setTimeout(() => { if (music.name === 'runway') music.stop(5); }, 62000); music.drop('title'); },
  put() { up = null; was = {}; },
  dead() { music.stop(1.5); radio.hush(); later('down', 1.2); },
  kill(m) { const k = slug(m.name) + '.down'; if (!CALLS[k]) return call('kill.pilot'); if (Math.random() < 0.55) { call(k); later('kill', 2.4); } else call('kill'); },
  banked(m) { call(m.at === 'port' ? 'port.sold' : 'banked'); },
  job(m) { const k = { wreck: 'scrap', camp: 'camp.rob', raid: 'raid.rob' }[m.at]; if (k) call(k); },
  got(m) { if (m.hold.length >= statsOf(S.prof.planes[S.prof.at].fit).cargo) call('full'); else if (m.items.some((i) => i.k === 'part')) call('part'); },
  raid() { call('raid.alarm'); },
  flak(m) { if (S.me && !S.me.ground && dist(m.to, S.me.p) < 130) call('flak'); },
  ow(m) { if (m.how === 'lightning') call('struck'); else if (!m.how && m.from && !S.me.ground) { const by = S.others.filter((o) => o.bot).sort((a, b) => dist(a.p, m.from) - dist(b.p, m.from))[0]; warn(m.from, by && dist(by.p, m.from) < 120 ? by.name : null); } },
  who(m) { if (m.fresh && !m.bot) call('join'); }, bye() { call('left.sky'); },
};
/** Something that is true from now on. Says it once, until it has been false again. */
const turned = (k, v) => { const b = was[k]; was[k] = v; return v && !b; };
function look(air, stall, braking) {
  const t = time(), me = S.me, p = me.p, here = me.ground ? placeAt(...p) : null, full = S.hp / S.max;
  if (me.ground) {
    if (up && t - up > 20) { if (here === S.home) call('home.down'); else if (here?.kind === 'wreck' && !S.sites[here.id]) call('picked'); } if (up) was = {}; up = null; was.home = here === S.home; goalAt = t; return;
  }
  if (!up) { up = t; if (was.home) { call('takeoff'); if (t - anthem > 240) { anthem = t; music.play('takeoff'); } else if (music.name === 'runway') music.stop(2); } else if (music.name === 'runway') music.stop(2); was = {}; }
  const near = (q, d) => flat(p, [q.x, 0, q.z]) < d;
  if (turned('hurt', full < 0.5) && full >= 0.25) call('hurt'); if (turned('dying', full < 0.25)) call('dying'); if (turned('hot', S.jam)) call('hot');
  if (turned('slow', me.spd < stall * 0.97 && S.alt > 60 && !braking)) call('stall'); if (turned('sea', Math.max(Math.abs(p[0]), Math.abs(p[2])) > WORLD)) call('sea');
  for (const k of ['sand', 'rain']) { const s = S.storms.find((q) => q.type === k && q.power > 0.5), inside = air[k] > 0.45; if (turned(k + 'In', inside)) call(k + '.in'); if (turned(k, !!s && !inside && near(s, s.r + 1300))) call(k); }
  if (turned('back', near(S.home, 1500) && t - up > 40)) call('home.near'); if (turned('port', near(PORT, 1500) && S.course?.kind === 'port')) call('port');
  for (const o of S.others) { if (!o.bot || o.dead || o.veiled || o.ground || o.far > 900) continue; const f = forward(o), c = o.p.reduce((s, v, i) => s + (p[i] - v) * f[i], 0) / o.far; if (c > 0.93) { warn(o.p, o.name); break; } }
  // A new course, once it has settled.
  const c = S.course, g = c && (c.kind === 'wreck' ? `go.${c.id}` : c.kind === 'camp' ? `go.camp.${c.id}` : ''); if (g !== goal) { if (t - goalAt > 7) { goal = g; if (g) call(g); } } else goalAt = t - 5;
  if (radio.air || radio.next || S.others.some((o) => o.bot && o.far < 1600)) calm = Math.max(calm, t + 12); else if (t > Math.max(calm, (radio.quiet || 0) + 45)) { calm = t + 50 + Math.random() * 50; call(Math.random() < 0.6 ? 'idle' : 'idle.chief'); }
}
export const chatter = {
  /** `s` is the state of the game, `caption(who, words)` puts a call on the screen. */
  tune(s, caption) { S = s; show = caption; },
  get on() { return radio.on; }, set(v) { radio.on = v; if (!v) radio.hush(); },
  news(m) { news[m.k]?.(m); }, tick: () => radio.tick(time()), look, radio,
};
