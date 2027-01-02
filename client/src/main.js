import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/600.css'; import '@fontsource/barlow-condensed/700.css'; import '@fontsource/barlow-condensed/800-italic.css';
import * as THREE from 'three';
import { clamp, lerp, dist, flat, qslerp, qrot, rng } from '../../shared/math.js';
import { BASES, CAMPS, WRECKS, PORT, WORLD, parking, ground, placeAt, toWorld } from '../../shared/world.js';
import { newPlane, fly, forward, headingOf } from '../../shared/flight.js';
import { statsOf, PARTS, GOODS, STARTER } from '../../shared/parts.js';
import { storms, weatherAt } from '../../shared/weather.js';
import { makeSky, makeLight, setAir, air, SUN } from './look.js';
import { survey, makeLand, makeSea } from './land.js';
import { makeTracks } from './nature.js';
import { makePlants } from './plants.js';
import { makeClouds, makeSmoke } from './puffs.js';
import { makeVolumes, tellStorms } from './sky.js';
import { makePost } from './post.js';
import { makeDust } from './dust.js';
import { makePlaces, loadScenery } from './places.js';
import { buildPlane, loadPlanes } from './plane.js';
import { setReach } from './models.js';
import { Net, store } from './net.js';
import { input, read, pressed } from './input.js';
import { draw, drawMap, fit as fitHud, veiled } from './hud.js';
import { shop } from './shop.js';
import * as snd from './sound.js';
import * as gunfire from './guns.js';
import { music } from './music.js';
import { chatter } from './chatter.js';

const $ = (s) => document.querySelector(s), ask = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches, weak = touch || ask.has('low');
const quality = weak ? { far: false, trees: 1900, treeFar: 1250, clouds: 38, wall: 90, shadow: 1024, dpr: 1.75, steps: 44, suns: 2, cloudSize: 0.3, mirror: 0.3, grains: 1100, veils: 60, leafy: 150, close: 130, rich: 0.42, grass: 14000, grassTiles: 2 } : { far: true, trees: 5200, treeFar: 1900, clouds: 64, wall: 150, shadow: 2048, dpr: 2, steps: 72, suns: 3, cloudSize: 0.4, mirror: 0.45, grains: 2800, veils: 130, leafy: 300, close: 420, rich: 1, grass: 52000, grassTiles: 3 };
setReach(weak ? 0.65 : 1); const models = Promise.all([loadPlanes(), loadScenery()]); models.catch(() => {});
await Promise.race([Promise.all(['700 20px', '600 20px', 'italic 800 20px'].map((f) => document.fonts.load(f + ' "Barlow Condensed"'))), new Promise((r) => setTimeout(r, 2500))]);

await models;
/* ---- the world ---- */
// ?sky=plain is the light version: painted clouds and no mirror. Slow machines drop to it by themselves, and remember for two days.
let plainSky = ask.get('sky') === 'plain' || Date.now() - store.get('plainSky') < 2 * 864e5;
const gl = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: plainSky, powerPreference: 'high-performance' });
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.enabled = true; let scale = Math.min(devicePixelRatio, quality.dpr);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.8, 22000); scene.fog = new THREE.Fog(0xffffff, 0, 0);
scene.add(makeSky()); const light = makeLight(scene, quality.shadow); setAir(scene, light, { sand: 0, rain: 0 }, 0, 99);
{ const pm = new THREE.PMREMGenerator(gl), s = new THREE.Scene(); s.add(makeSky()); scene.environment = pm.fromScene(s).texture; scene.environmentIntensity = 0.6; pm.dispose(); }
const map = survey(), tracks = makeTracks(map), land = makeLand(scene, quality, tracks), sea = makeSea(scene, map), plants = makePlants(scene, land, quality, tracks), clouds = makeClouds(scene, quality), smoke = makeSmoke(scene, weak ? 520 : 1000), places = makePlaces(scene);
/* The full sky needs a graphics chip that can draw into fine-grained pictures. Nearly all can. */
if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) plainSky = true;
let volumes, post; const size = () => { gl.setPixelRatio(scale); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 68 : 56; cam.updateProjectionMatrix(); post?.fit(); fitHud(); }; addEventListener('resize', size);

/** Bullets you can see, for everybody. */
const SHOTS = 160, tracer = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 11), new THREE.MeshBasicMaterial({ color: '#ffd483', fog: false }), SHOTS), shots = []; tracer.frustumCulled = false; tracer.count = 0;
const front = new THREE.Scene(); front.fog = scene.fog; front.add(tracer, smoke.mesh); // drawn last, over the clouds
const dust = makeDust(front, quality);
if (!plainSky) { volumes = makeVolumes(gl, { steps: quality.steps, suns: quality.suns, size: quality.cloudSize }); post = makePost(gl, scene, front, volumes, sea, quality); } size();

/* ---- who is here ---- */
const S = { me: null, id: 0, prof: null, home: BASES[0], hold: [], hp: 100, max: 100, stall: 36, others: [], crates: [], sites: WRECKS.map(() => 4), camps: CAMPS.map(() => 6), storms: [], course: null, aim: [0, 0, 0], heat: 0, throttle: 0, head: 0, alt: 0, owner: (i) => [...folk.values()].find((f) => f.base === i) };
const folk = new Map(), crates = new Map(); let net, model, st = statsOf(STARTER), clock = 0, clockAt = 0, picked = null, joined = false, job = null, busy = 0, shake = 0, lean = 0, surge = 0, beep = 0, tally = new Map(), cool = 0, raidAt = -1e9, warned = '', spin = 2.5, tilt = 0.25, swing = null, camQ = new THREE.Quaternion(), camP = new THREE.Vector3();
const now = () => clock + (performance.now() - clockAt) / 1000;
const put = (m, p, q) => { m.group.position.set(...p); m.group.quaternion.set(...q); };

/* ---- words on the screen ---- */
let toastT; function toast(small, big, ms = 2600) { const t = $('#toast'); t.children[0].textContent = small; t.children[1].textContent = big; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function note(tag, text, kind = '') { const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span'); p.className = kind; b.textContent = tag; s.textContent = text; p.append(b, s); const f = $('#feed'); f.append(p); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => { p.style.opacity = 0; setTimeout(() => p.remove(), 500); }, 4300); }
/** A radio call, written out: one at a time. */
function caption(who, words) { $('#feed .radio')?.remove(); note(who, words, 'radio'); }
const nameOf = (i) => (i.k === 'part' ? PARTS[i.id].name : `${i.n} ${GOODS[i.k]}`);
function holdText() { const n = S.hold.length, h = $('#hold'); h.hidden = !n; if (!n) return; const sum = {}, parts = S.hold.filter((i) => i.k === 'part').length; for (const i of S.hold) if (i.k !== 'part') sum[i.k] = (sum[i.k] || 0) + i.n; h.innerHTML = `HOLD ${n}/${st.cargo} · ${[...Object.entries(sum).map(([k, v]) => `${v} ${GOODS[k].toLowerCase()}`), parts ? `<em>${parts} part${parts > 1 ? 's' : ''}</em>` : ''].filter(Boolean).join(', ')}`; }

/* ---- news from the server ---- */
const news = {
  hi(m) {
    joined = true; S.id = m.id; S.prof = m.me; S.home = BASES[m.base]; S.sites = m.sites; S.camps = m.camps; S.code = m.code; S.open = m.open; clock = m.t; clockAt = performance.now();
    for (const f of folk.values()) f.model && drop(f.model); folk.clear(); for (const c of crates.values()) scene.remove(c.mesh); crates.clear();
    for (const w of m.who) news.who(w); for (const c of m.crates) news.crate(c); news.put(m.put); $('#title').hidden = true; document.body.classList.remove('still'); shop.fresh(S.prof);
    toast('YOU HAVE ONE PLANE', 'AND A LONG LIST.'); if (parent !== window && ask.has('arcade')) parent.postMessage({ from: 'coles-arcade-game', say: 'room', code: m.code }, '*');
  },
  full() { joined = false; S.me = null; $('#title').hidden = false; document.body.classList.add('still'); $('#status').textContent = `${room ? `Sky ${room}` : 'That sky'} is full: 8 pilots are already flying. Try again in a bit.`; $('#enter button').textContent = 'TRY AGAIN'; $('#enter button').disabled = false; },
  who(m) {
    if (m.id === S.id) { if (S.me) dress(); return; } let f = folk.get(m.id); const same = f && f.key === JSON.stringify([m.fit, m.paint, m.no]);
    if (!f) folk.set(m.id, f = { snaps: [], hp: 100 }); if (!same) { if (f.model) drop(f.model); f.model = null; } Object.assign(f, m, { key: JSON.stringify([m.fit, m.paint, m.no]) }); if (m.fresh) note('PILOT', `${m.name} is here`);
  },
  bye(m) { const f = folk.get(m.id); if (!f) return; f.model && drop(f.model); folk.delete(m.id); note('PILOT', `${m.name} left`); },
  put(m) { S.me = newPlane(m.p, 0); S.me.q = [...m.q]; S.me.ground = ground(...m.p).h > m.p[1] - 6; input.gear = S.me.ground; input.throttle = S.me.ground ? 0 : 0.65; S.me.gear = +S.me.ground; if (!S.me.ground) { S.me.spd = 80; S.me.v = forward(S.me).map((v) => v * 80); } S.hp = m.hp; S.hold = m.hold; S.dead = false; $('#dead').hidden = true; picked = null; S.heat = 0; S.jam = false; dress(); camP.set(...m.p); camQ.set(...m.q); },
  me(m) { S.prof = m.me; S.hp = m.hp; if (m.hold) { if (m.hold.length < S.hold.length) snd.cash(); S.hold = m.hold; } const built = shop.fresh(S.prof); dress(); if (built) { spanner(); toast(built === 'new' ? 'FRESH OUT OF THE SHOP' : 'BOLTED ON', S.prof.planes[S.prof.at].name.toUpperCase(), 2200); } },
  hp(m) { S.hp = m.hp; },
  t(m) {
    const off = m.t - now(); if (Math.abs(off) > 0.6) { clock = m.t; clockAt = performance.now(); } else { clock = now() + off * 0.08; clockAt = performance.now(); }
    for (const r of m.p) { if (r[0] === S.id) { continue; } const f = folk.get(r[0]); if (!f) continue; f.snaps.push({ t: m.t, p: r.slice(1, 4), q: r.slice(4, 8), v: r.slice(8, 11), thr: r[11], f: r[12] }); if (f.snaps.length > 8) f.snaps.shift(); f.hp = r[13]; f.dead = !!(r[12] & 4); }
    for (const [id, y] of m.c) { const c = crates.get(id); if (c) c.y = y; }
  },
  ow(m) { const hit = S.hp - m.hp; S.hp = m.hp; if (m.how !== 'sand') { $('#hurt').style.opacity = Math.min(0.85, 0.3 + hit / 30); shake = Math.min(1, shake + 0.25 + hit / 40); gunfire.hurt(hit); } else $('#hurt').style.opacity = 0.16; },
  dead(m) { S.prof = m.me; explode(S.me.p, S.me.v); S.dead = true; shop.hide(); $('#dead').hidden = false; $('#dead small').textContent = m.by ? `SHOT DOWN BY ${m.by.toUpperCase()}` : m.how === 'sand' ? 'THE SAND GOT IN' : m.how === 'belly' ? 'NO WHEELS, NO MERCY' : m.how === 'lightning' ? 'STRUCK BY LIGHTNING' : 'YOU HIT SOMETHING HARD'; $('#dead h2').textContent = 'PLANE LOST'; const lost = [m.load ? `${m.load} crate${m.load > 1 ? 's' : ''} of cargo` : '', m.lost ? `your ${PARTS[m.lost].name}` : ''].filter(Boolean); $('#dead p').textContent = lost.length ? `You lost ${lost.join(' and ')}. It’s lying where you fell, for whoever gets there first.` : 'Nothing in the hold, so nothing lost. Your crew has patched up another one.'; },
  kill(m) { S.prof = m.me; note('KILL', `${m.name} destroyed`, 'bad'); note('EARNED', `+${m.scrap} Scrap`); toast('ENEMY DOWN', 'GRAB THE LOOT.', 1900); },
  boom(m) { const f = folk.get(m.id); if (m.id === S.id) return; explode(m.p, f?.snaps.at(-1)?.v || [0, 0, 0]); if (f) { f.dead = true; if (f.bot) { f.model && drop(f.model); folk.delete(m.id); } else if (m.by) note('DOWN', `${m.by} shot down ${m.name}`); } },
  got(m) { S.hold = m.hold; dress(); snd.loot(); for (const i of m.items) note(m.how === 'Stolen' ? 'STOLEN' : 'LOOT', nameOf(i), 'good'); if (m.hold.length >= st.cargo) { const near = S.storms.find((q) => flat(S.me.p, [q.x, 0, q.z]) < 4200); toast('FULL CARGO HOLD', near ? (near.type === 'sand' ? 'SANDSTORM AHEAD.' : 'STORM AHEAD.') : 'GET IT HOME.'); } },
  banked(m) { toast(m.at === 'port' ? 'SOLD AT THE MERIDIAN' : 'SAFE AT HOME', 'LOOT BANKED.', 2200); },
  job(m) { job = m.at ? { at: m.at, need: m.need, t: performance.now() } : null; },
  site(m) { S[m.key][m.i] = m.left; },
  crate(m) { const mesh = places.makeCrate(m.part); mesh.position.set(...m.p); scene.add(mesh); crates.set(m.id, { ...m, y: m.p[1], mesh }); },
  uncrate(m) { const c = crates.get(m.id); if (c) { scene.remove(c.mesh); crates.delete(m.id); } },
  flak(m) { shots.push({ p: [...m.from], v: m.to.map((v, i) => (v - m.from[i]) / 0.8), life: 0.8, big: true }); setTimeout(() => { smoke.add({ p: m.to, s: 3, grow: 9, c: [0.12, 0.11, 0.1], a: 0.8, life: 2.2 }); smoke.add({ p: m.to, s: 3, grow: 12, c: [1, 0.75, 0.4], a: 0.9, life: 0.2, glow: 1 }); const d = S.me ? dist(m.to, S.me.p) : 999; snd.boom(clamp(0.35 - d / 1600, 0, 0.3)); }, 800); },
  bolt() { air.flash = 1; snd.thunder(); },
  raid(m) { raidAt = performance.now(); const f = folk.get(m.id); if (f) f.thief = performance.now(); snd.alarm(); toast(`${m.by.toUpperCase()} IS AT YOUR AIRFIELD`, 'YOU’RE BEING ROBBED!', 3600); note('RAID', `${m.by} is taking your stuff`, 'bad'); },
  say(m) { note(m.name, m.text); }, no(m) { shop.refused(); note('NO', m.why); },
};
const hear = (m) => { news[m.k]?.(m); chatter.news(m); };
function drop(m) { scene.remove(m.group); m.free(); }
function spanner() { snd.wrench(); for (let i = 0; i < 8; i++) smoke.add({ p: S.me.p.map((v, n) => v + (Math.random() - 0.5) * (n === 1 ? 2 : 8)), s: 1, grow: 3, c: [0.75, 0.7, 0.6], a: 0.35, life: 0.9 }); }
/** Puts your plane on the screen. In the workshop that can be one you are only trying out; how it flies always comes from the real one. */
let worn = ''; function dress() { const own = S.prof.planes[S.prof.at], pl = shop.plan || own, k = JSON.stringify([pl.fit, pl.paint, pl.no]); st = statsOf(own.fit, S.hold.length); S.max = st.hp; S.stall = st.stall; if (k !== worn || !model) { if (worn && shop.open) { if (shop.plan) snd.tick(); else spanner(); } worn = k; if (model) drop(model); model = buildPlane(pl.fit, pl.paint, pl.no, true); scene.add(model.group); } holdText(); }

/* ---- things that go bang ---- */
function explode(p, v) { const d = dist(p, cam.position.toArray()); snd.boom(clamp(1 - d / 2200, 0.05, 1)); if (d < 300) shake = 1; for (let i = 0; i < 16; i++) smoke.add({ p: p.map((q) => q + (Math.random() - 0.5) * 7), v: v.map((q) => q * 0.35 + (Math.random() - 0.5) * 34), s: 3 + Math.random() * 4, grow: 9, c: [1, 0.72, 0.3], a: 0.95, life: 0.5 + Math.random() * 0.6, glow: 1, slow: 2.2 }); for (let i = 0; i < 24; i++) smoke.add({ p: p.map((q) => q + (Math.random() - 0.5) * 8), v: v.map((q) => q * 0.3 + (Math.random() - 0.5) * 24), s: 4 + Math.random() * 3, grow: 6, c: [0.1, 0.085, 0.07], a: 0.8, life: 2.5 + Math.random() * 3, slow: 1.4, rise: 3 }); for (let i = 0; i < 26; i++) smoke.add({ p, v: v.map((q, n) => q * 0.4 + (Math.random() - (n === 1 ? 0.3 : 0.5)) * 90), s: 0.5 + Math.random() * 0.5, grow: 0.2, c: [1, 0.78, 0.38], a: 1, life: 0.9 + Math.random() * 1.1, glow: 1, slow: 0.5, rise: -24 }); }
function shoot(dt, who, mine) {
  const muz = who.model?.muzzles || [[0, 0, -4]], m = muz[(who.barrel = ((who.barrel ?? -1) + 1)) % muz.length], from = qrot(who.q, m.map((v) => v * 1.28)).map((v, i) => v + who.p[i]); let dir = qrot(who.q, [0, 0, -1]);
  if (mine && S.lockAt) { const to = S.lockAt.map((v, i) => v - from[i]), l = Math.hypot(...to); dir = dir.map((v, i) => lerp(v, to[i] / l, 0.82)); }
  dir = dir.map((v) => v + (Math.random() - 0.5) * 0.007); const sp = who.big ? 620 : 760; shots.push({ p: from, v: dir.map((v, i) => v * sp + who.v[i]), life: 1.25, mine, big: who.big }); if (shots.length > SHOTS) shots.shift();
  smoke.add({ p: from, v: who.v, s: who.big ? 1.3 : 0.7, grow: 5, c: [1, 0.8, 0.45], a: 0.95, life: 0.07, glow: 1, slow: 0 }); void dt;
}
function bullets(dt) {
  let n = 0; const o = new THREE.Object3D(); for (let i = 0; i < shots.length; i++) { const b = shots[i], a = [...b.p]; b.life -= dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; if (b.life <= 0) continue;
    if (b.mine) { let hit = null; for (const q of S.others) { if (q.dead) continue; const d = b.v.map((v) => v * dt), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = clamp(((q.p[0] - a[0]) * d[0] + (q.p[1] - a[1]) * d[1] + (q.p[2] - a[2]) * d[2]) / l2, 0, 1); if (Math.hypot(q.p[0] - a[0] - d[0] * t, q.p[1] - a[1] - d[1] * t, q.p[2] - a[2] - d[2] * t) < 8.5) { hit = q; break; } }
      if (hit) { tally.set(hit.id, (tally.get(hit.id) || 0) + 1); S.hitAt = performance.now(); gunfire.hit(); smoke.add({ p: hit.p.map((v) => v + (Math.random() - 0.5) * 5), v: hit.v, s: 1, grow: 7, c: [1, 0.7, 0.3], a: 1, life: 0.14, glow: 1, slow: 0 }); continue; } }
    const g = ground(...b.p).h; if (b.p[1] < Math.max(0, g)) { smoke.add({ p: [b.p[0], Math.max(0, g) + 0.5, b.p[2]], v: [0, 6, 0], s: 1, grow: 5, c: g > 0 ? [0.62, 0.5, 0.36] : [0.85, 0.9, 0.9], a: 0.5, life: 0.5 }); continue; }
    shots[n] = b; o.position.set(...b.p); o.lookAt(b.p[0] + b.v[0], b.p[1] + b.v[1], b.p[2] + b.v[2]); o.scale.setScalar(b.big ? 1.9 : 1); o.updateMatrix(); tracer.setMatrixAt(n++, o.matrix); } shots.length = n; tracer.count = n; tracer.instanceMatrix.needsUpdate = true;
}

/* ---- what to do next ---- */
function course() {
  const p = S.me.p, wreck = () => WRECKS.filter((w) => S.sites[w.id]).sort((a, b) => flat(p, [a.x, 0, a.z]) - flat(p, [b.x, 0, b.z]))[0], home = { ...pin(S.home), label: 'HOME' };
  if (picked && flat(p, [picked.x, 0, picked.z]) < (S.me.ground ? picked.r || 200 : 0)) picked = null;
  const full = S.hold.length >= Math.min(4, st.cargo), raided = performance.now() - raidAt < 25000; if (!S.next || !S.sites[S.next.id] || S.me.ground) S.next = wreck(); const w = S.next; // keep to one wreck until it's empty
  S.course = raided ? home : picked || (full ? home : w ? { ...pin(w), label: w.name.toUpperCase() } : home);
  const c = S.course, d = flat(p, [c.x, 0, c.z]), here = S.me.ground ? placeAt(...p) : null, at = S.me.ground && S.me.spd < 4; let a = 'NEXT', b;
  if (here === S.home && S.hold.length) { a = 'HOME'; b = at ? 'Unloading your haul' : 'Stop to unload'; } else if (here === S.home && S.me.spd < 12) { a = 'AT HOME'; b = input.touch ? 'THROTTLE up to take off' : 'Hold E to take off'; } else if (S.me.ground && here === S.home) b = input.invert ? 'Pull down to leave the ground' : 'Push up to leave the ground';
  else if (S.me.ground && job) { a = 'HOLD STILL'; b = 'The crew is loading crates'; } else if (at && here?.kind === 'wreck' && !S.sites[here.id]) b = 'Picked clean. Take off again'; else if (at && (here?.kind === 'base' || here?.kind === 'camp')) b = 'Roll over to the crates by the hangars'; else if (at) b = input.touch ? 'THROTTLE up to take off' : 'Hold E to take off';
  else if (!S.me.ground && S.me.stall < 0.25 && S.me.warn > 0.35 && !input.brake && input.throttle < 0.5) { a = 'TOO SLOW'; b = input.touch ? 'Slide THROTTLE up' : 'Hold E for more throttle'; }
  else if (!S.me.ground && S.me.stall > 0.25) { a = 'STALL'; b = input.invert ? 'Push up to drop the nose' : 'Pull down to drop the nose'; } else if (!S.me.ground && S.me.gear > 0.9 && input.gear && !input.brake && d > 950 && S.alt > 20) { a = 'WHEELS DOWN'; b = input.touch ? 'Tap GEAR to raise them' : 'Press G to raise them'; } else if (!S.me.ground && !input.gear && d < 950 && !raided) { a = 'LANDING'; b = input.touch ? 'Tap GEAR to lower the wheels' : 'Press G to lower the wheels'; }
  else if (S.me.ground) b = input.touch ? 'Hold BRAKE to stop' : 'Hold B to stop'; else if (raided) { a = 'RAID'; b = 'Get home and stop the thief'; } else if (d < 950) { a = 'LANDING'; b = `Hold ${input.touch ? 'BRAKE' : 'B'} and come down at ${c.label === 'HOME' ? 'home' : c.name || c.label}`; } else if (c.label === 'HOME') { a = `HOLD ${S.hold.length}/${st.cargo}`; b = 'Get your loot home'; } else if (c.kind === 'wreck') { a = 'SCRAP RUN'; b = `Follow the gold marker to ${c.name}`; } else if (c.kind === 'camp') { a = 'RAID'; b = `Rob the pirates at ${c.name}`; } else if (c.kind === 'base') { a = 'RAID'; b = `Rob ${c.label} while they’re out`; } else { a = 'COURSE'; b = `Fly to ${c.name || c.label}`; }
  const g = $('#goal').children; if (g[0].textContent !== a) g[0].textContent = a; if (g[1].textContent !== b) g[1].textContent = b;
}
const pin = (s) => ({ kind: s.kind, id: s.id, name: s.name, x: s.x, y: s.y, z: s.z, r: s.r, label: (s.name || '').toUpperCase() });

/* ---- every frame ---- */
let slow = 0, last = performance.now(), sent = 0, frames = 0, slowT = 0, tick = 0; const wasAir = { v: false };
function frame(t) {
  requestAnimationFrame(frame); const real = (t - last) / 1000; last = t; const dt = clamp(real, 0.001, 0.1); tick++;
  const T = joined ? now() : idle.pose?.t ?? t / 1000; S.storms = storms(T);
  if (S.me) play(dt, T, t); else idle(t); chatter.tick();
  const w = S.me && !S.dead ? weatherAt(...S.me.p, T, S.storms) : weatherAt(...cam.position.toArray(), T, S.storms); setAir(scene, light, w, T, dt);
  tellStorms(S.storms, T); dust.update(w, S.me && !S.dead ? S.me.v : [0, 0, 0], dt); dust.devils(smoke, cam.position, T, dt); bullets(dt); if (tick % 2) for (const s of WRECKS) if (S.sites[s.id] && Math.random() < 0.13 && flat(cam.position.toArray(), [s.x, 0, s.z]) < 4200) smoke.add({ p: [s.x, s.y + 2, s.z], v: [0, 9, 0], s: 3, grow: 3.2, c: [0.16, 0.14, 0.13], a: 0.55, life: 9, slow: 0.12, rise: 0.6 });
  smoke.update(dt, w.wind); clouds.mesh.visible = plainSky; if (plainSky) clouds.update(cam, S.storms, T); land.update(cam.position, 3); places.update(cam.position); sea.position.set(cam.position.x, 0, cam.position.z);
  // Real shadows: tight round the plane in the air, wide enough for the trees on the ground. Below that, over from camera to ground.
  const over = cam.position.y - Math.max(0, ground(cam.position.x, cam.position.y, cam.position.z).h), lit = S.me ? V.set(...S.me.p) : cam.position, reach = over < 70 ? 90 : 34; light.follow(lit, reach); plants.update(cam.position, over, lit, reach);
  draw3d(); if (tick === 4) drawn();
  // If the phone can't keep up, draw fewer pixels.
  // A steady 30 a second that two steps didn't change is a phone saving its battery, not a slow one. Leave it be.
  slowT += Math.min(real, 0.12); if (++frames === 50) { const ms = slowT * 20; frames = slowT = 0; slow = ms > 26 && !document.hidden && !idle.pose ? slow + 1 : 0; if (t > 6000 && slow > 1 && !(eased > 1 && ms > 32.3 && ms < 34.5)) { easier(); slow = 0; } }
}
function idle(t) { if (!model) { const a = parking(BASES[5]); model = buildPlane({ ...STARTER, wings: 'crank' }, 'olive', 308, true); scene.add(model.group); put(model, a.p, newPlane(a.p, a.head).q); model.turn(0, true, 9); idle.at = new THREE.Vector3(...a.p); } if (idle.pose) { const q = idle.pose; cam.position.set(...q.cam); cam.lookAt(...q.look); model.group.visible = !!q.plane; if (q.plane) { put(model, q.plane, newPlane(q.plane, q.head || 0).q); model.turn(1, false, 1); } return; } const a = t / 9000 + 2.2, r = cam.aspect < 1 ? 27 : 23; cam.position.set(idle.at.x + Math.sin(a) * r, idle.at.y + 5.5, idle.at.z + Math.cos(a) * r); cam.lookAt(idle.at.x, idle.at.y + (cam.aspect < 1 ? 0.5 : 1.5), idle.at.z); }

function play(dt, T, t) {
  const me = S.me, air1 = weatherAt(...me.p, T, S.storms); read(dt); const use = shop.open || S.dead ? { x: 0, y: 0 } : input; if (me.ground) { input.gear = true; if (me.spd < 0.5 && (use.brake || me.gear < 0.9)) input.throttle = 0; } S.throttle = input.throttle;
  if (!S.dead) { const n = Math.ceil(dt / 0.017); for (let i = 0; i < n; i++) { const e = fly(me, use, st, air1, dt / n); if (e === 'crash') { net.say({ k: 'crash' }); S.dead = true; S.hp = 0; break; } if (e === 'belly') { net.say({ k: 'belly' }); note('CHIEF', 'You forgot the wheels!', 'bad'); snd.clank(); } if (e === 'land' || e === 'belly') { snd.thump(); shake = 0.35; for (let k = 0; k < 10; k++) smoke.add({ p: [me.p[0] + (Math.random() - 0.5) * 6, me.p[1] - 2, me.p[2] + (Math.random() - 0.5) * 6], v: me.v.map((v) => v * 0.3), s: 1.4, grow: 5, c: [0.72, 0.62, 0.48], a: 0.45, life: 1.2 }); } }
    const edge = Math.max(Math.abs(me.p[0]), Math.abs(me.p[2])); if (edge > WORLD) { const k = (edge - WORLD) / 500; for (const i of [0, 2]) me.p[i] -= me.p[i] / edge * k * 120 * dt; if (T - busy > 6) { busy = T; note('SEA', 'Nothing out here. Turn back'); } } }
  S.head = headingOf(me.q); S.alt = me.p[1] - Math.max(0, ground(...me.p).h) - 2.3; S.blind = air1.sand > 0.5 || air1.rain > 0.6; const f = forward(me); S.aim = me.p.map((v, i) => v + f[i] * 620);
  others(dt, T); guns(dt, t);
  put(model, me.p, me.q); model.group.visible = !S.dead; model.turn(me.ground && me.spd < 1 && !(use.throttle > 0.05) ? 0.1 : 0.25 + me.thr * 0.75, me.gear, dt, me.air); trail(me, model, S.hp / S.max, air1, dt, use); if (!me.ground && !S.dead) dust.wake(smoke, me.p, me.v, me.q, dt);
  for (const c of crates.values()) { c.p[1] += (c.y - c.p[1]) * Math.min(1, dt * 6); c.mesh.position.y = c.p[1]; const up = c.p[1] > Math.max(0, ground(...c.p).h) + 2.5; c.mesh.userData.chute.forEach((o) => { o.visible = up; }); c.mesh.rotation.y += dt * 0.3; } S.crates = [...crates.values()];
  const wheels = !me.ground && me.gear < 0.9 && !input.gear && use.brake && S.alt < 110; S.warnings = S.dead || me.ground ? '' : me.stall > 0.25 ? 'STALL' : wheels ? 'GEAR UP' : me.warn > 0.35 ? 'TOO SLOW' : '';
  document.body.classList.toggle('warned', !!S.warnings);
  if (!S.dead) { shake = Math.max(shake, me.warn * 0.07 + me.stall * 0.22); if (S.warnings && t - beep > (me.stall > 0.25 ? 170 : 330)) { beep = t; snd.horn(Math.max(me.warn, me.stall)); } } $('#gear').classList.toggle('down', input.gear); $('#gear').classList.toggle('moving', me.gear > 0 && me.gear < 1);
  camera(dt, me); shake *= Math.exp(-4 * dt); const h = $('#hurt'); if (+h.style.opacity > 0.01) h.style.opacity *= Math.exp(-3 * dt);
  if (tick % 10 === 0 && !S.dead) chatter.look(air1, st.stall, use.brake);
  if (tick % 10 === 0) { course(); const home = me.ground && me.spd < 3 && placeAt(...me.p) === S.home && !S.dead; $('#shopBtn').hidden = !home || shop.open; if (!home && shop.open) shop.hide(); if (!$('#map').hidden) drawMap($('#map canvas'), S, map); const j = $('#job'); j.hidden = !job; if (job) j.firstChild.textContent = { home: 'UNLOADING', port: 'SELLING', wreck: 'SCRAPPING', camp: 'ROBBING PIRATES', raid: 'STEALING' }[job.at];
    const storm = S.storms.find((s) => s.power > 0.5 && flat(me.p, [s.x, 0, s.z]) < s.r + 1300 && !air1[s.type]), k = storm ? storm.type + Math.floor(T / 200) : ''; if (k && k !== warned && !me.ground) { warned = k; toast(storm.type === 'sand' ? 'WEATHER WARNING' : 'DARK CLOUDS', storm.type === 'sand' ? 'SANDSTORM AHEAD.' : 'THUNDERSTORM AHEAD.'); } }
  if (job) $('#job .bar i').style.width = clamp((t - job.t) / job.need / 10, 0, 100) + '%';
  draw(S, cam); snd.hum(S.dead ? 0 : me.ground && !(use.throttle > 0.05) ? 0.1 : me.thr, me.spd, Math.max(air1.sand, air1.rain), !S.dead);
  if (t - sent > 64 && !S.dead) { sent = t; net.say({ k: 's', d: [...me.p.map((v) => +v.toFixed(2)), ...me.q.map((v) => +v.toFixed(4)), ...me.v.map((v) => +v.toFixed(1)), +me.thr.toFixed(2), (me.ground ? 1 : 0) | (S.firing ? 2 : 0) | (me.gear > 0.5 ? 4 : 0) | (me.air > 0.5 ? 8 : 0)] }); for (const [id, n] of tally) net.say({ k: 'hit', id, n }); tally.clear(); }
}
function others(dt, T) {
  const me = S.me, at = T - 0.14; S.others = []; for (const f of folk.values()) {
    const s = f.snaps; if (!s.length) continue; let i = s.length - 1; while (i > 0 && s[i].t > at) i--; const a = s[i], b = s[i + 1]; if (b) { const k = clamp((at - a.t) / (b.t - a.t || 1), 0, 1); f.p = a.p.map((v, n) => lerp(v, b.p[n], k)); f.q = qslerp(a.q, b.q, k); f.v = b.v; } else { const k = clamp(at - a.t, 0, 0.35); f.p = a.p.map((v, n) => v + a.v[n] * k); f.q = a.q; f.v = a.v; }
    f.ground = !!(a.f & 1); f.far = dist(f.p, me.p); f.veiled = f.far > 350 && (veiled(f.p, T, S.storms) || S.blind); if (f.thief && performance.now() - f.thief > 90000) f.thief = 0;
    if (f.far < 3800 && !f.dead) { if (!f.model) { f.model = buildPlane(f.fit, f.paint, f.no); scene.add(f.model.group); } f.model.group.visible = true; put(f.model, f.p, f.q); f.model.turn(f.ground && Math.hypot(...f.v) < 1 ? 0.1 : 0.3 + a.thr * 0.7, f.gear = clamp((f.gear ?? 1) + (f.ground || a.f & 8 ? dt : -dt) / 1.6, 0, 1), dt, f.air = clamp((f.air || 0) + (a.f & 16 ? dt : -dt) * 3, 0, 1)); trail(f, f.model, f.hp / 100, null, dt, {}); if (!f.ground) dust.wake(smoke, f.p, f.v, f.q, dt); } else if (f.model) f.model.group.visible = false;
    if (a.f & 2 && !f.dead) { const g = statsOf(f.fit); f.big = g.big; f.cool = (f.cool || 0) - dt; if (f.cool <= 0) { f.cool = 1.6 / g.rate; shoot(dt, f, false); gunfire.other(gunfire.kindOf(f.fit.guns), f.far, clamp(U.set(...f.p).applyMatrix4(cam.matrixWorldInverse).x / (f.far + 1), -0.8, 0.8)); } }
    f.lead = null; if (!f.dead && !f.ground && f.far < 950) { const k = f.far / (st.big ? 620 : 760); f.lead = f.p.map((v, n) => v + (f.v[n] - me.v[n]) * k); } S.others.push(f);
  }
}
function guns(dt, t) {
  const me = S.me, fw = forward(me); S.locked = null; S.lockAt = null; let best = Math.cos(input.touch ? 0.105 : 0.07);
  for (const q of S.others) { if (!q.lead || q.veiled) continue; const d = q.lead.map((v, i) => v - me.p[i]), l = Math.hypot(...d), c = (d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]) / l; if (c > best) { best = c; S.locked = q.id; S.lockAt = q.lead; } }
  S.firing = input.fire && !me.ground && !S.dead && !S.jam && !shop.open; S.heat = clamp(S.heat + (S.firing ? st.heat : -0.42) * dt, 0, 1); if (S.heat >= 1) S.jam = true; if (S.jam && S.heat < 0.25) S.jam = false;
  const gun = gunfire.kindOf(S.prof.planes[S.prof.at].fit.guns); cool -= dt; while (S.firing && cool <= 0) { const late = clamp(cool + dt, 0, 0.05); cool += 1 / st.rate; shoot(dt, Object.assign(shooter, { p: me.p, q: me.q, v: me.v, model, big: st.big }), true); gunfire.fire(gun, late); shake = Math.min(1, shake + (st.big ? 0.12 : 0.03)); } if (!S.firing && cool < 0) cool = 0;
}
const shooter = {};
function trail(s, m, hp, _, dt, use) {
  const v = s.v, sp = Math.hypot(...v), at = (x, y, z) => qrot(s.q, [x, y, z]).map((q, i) => q + s.p[i]);
  if (hp < 0.55 && Math.random() < dt * 42) smoke.add({ p: at(0, 0, -2), v: v.map((q) => q * 0.25), s: 1.3, grow: 4.5, c: hp < 0.25 ? [0.07, 0.06, 0.05] : [0.3, 0.28, 0.26], a: 0.6 - hp * 0.5, life: 2.4 }); if (hp < 0.25 && Math.random() < dt * 30) smoke.add({ p: at(0, 0.3, -2), v: v.map((q) => q * 0.75), s: 1.5, grow: 3, c: [1, 0.65, 0.25], a: 0.9, life: 0.35, glow: 1 });
  if (s.ground && sp > 9 && Math.random() < dt * 26) { const g = ground(...s.p); smoke.add({ p: at((Math.random() - 0.5) * 5, -2, 1), v: v.map((q) => q * 0.2), s: 0.9, grow: g.road ? 2.5 : 5.5, c: [0.66, 0.54, 0.38], a: g.road ? 0.14 : 0.42, life: 1.6, rise: 0.8 }); }
  if (!s.ground && (Math.abs(s.pr || 0) > 0.75 || use.throttle > 0.9) && Math.random() < dt * 50) for (const q of [-1, 1]) smoke.add({ p: at(q * 8, 0, 1), v: v.map((u) => u * 0.02), s: 0.25, grow: 0.5, c: [0.95, 0.97, 1], a: Math.abs(s.pr || 0) > 0.75 ? 0.28 : 0.1, life: 0.7, slow: 0 }); void m;
  if (use.throttle > 0.9 && Math.random() < dt * 34) smoke.add({ p: at((Math.random() < 0.5 ? -1 : 1) * 0.8, 1.3, -1.6), v: v.map((q) => q * 0.5), s: 0.4, grow: 2.2, c: [0.16, 0.14, 0.12], a: 0.3, life: 0.8, rise: 1.5 }); // soot from the stacks
}
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), U = new THREE.Vector3();
function camera(dt, me) {
  V.set(...me.p); if (S.dead) { cam.position.lerp(U.copy(V).add(new THREE.Vector3(0, 26, 0)).addScaledVector(new THREE.Vector3(...forward(me)), -48), dt * 1.2); cam.lookAt(V); return; }
  if (shop.open) { const tall = cam.aspect < 1, r = tall ? 30 : 21; if (shopDrag) swing = null; else if (swing) { const k = 1 - Math.exp(-4 * dt); spin += Math.atan2(Math.sin(swing[0] - spin), Math.cos(swing[0] - spin)) * k; tilt += (swing[1] - tilt) * k; if (Math.abs(Math.sin((swing[0] - spin) / 2)) < 0.01) swing = null; } else spin += dt * 0.1; cam.position.set(V.x + Math.sin(spin) * Math.cos(tilt) * r, V.y + 1 + Math.sin(tilt) * r, V.z + Math.cos(spin) * Math.cos(tilt) * r); cam.lookAt(V); tall ? cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (shop.look ? 0.13 : 0.25), innerWidth, innerHeight) : cam.setViewOffset(innerWidth, innerHeight, Math.min(200, innerWidth * 0.26), 0, innerWidth, innerHeight); camQ.set(...me.q); return; }
  if (cam.view?.enabled) cam.clearViewOffset();
  Q.set(...me.q); camQ.slerp(Q, 1 - Math.exp(-(me.ground ? 3.5 : 5.2) * dt)); const back = cam.aspect < 1 ? 27 : 21, k = clamp((me.spd - 40) / 90, 0, 1);
  // The camera rolls with the plane, but less, so the horizon stays readable.
  U.set(0, 1, 0).applyQuaternion(camQ).lerp(new THREE.Vector3(0, 1, 0), 0.42).normalize(); const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camQ);
  // Full power lets the plane pull away from the camera. Eased twice, so the move has no jolt at either end.
  lean = lerp(lean, clamp((me.thr - 0.64) / 0.34, 0, 1), 1 - Math.exp(-4 * dt)); surge = lerp(surge, lean, 1 - Math.exp(-4 * dt));
  camP.copy(V).addScaledVector(fw, -(back + k * 3 + surge * 2.4)).addScaledVector(U, me.ground ? 6.2 : 6.4); const low = Math.max(0, ground(camP.x, camP.y, camP.z).h) + 1.6; if (camP.y < low) camP.y = low; cam.position.copy(camP); if (shake > 0.01) cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake * 1.1));
  cam.up.copy(U); cam.lookAt(V.addScaledVector(fw, 60).addScaledVector(U, cam.aspect < 1 ? -4 : innerHeight < 480 ? -6 : 1)); cam.up.set(0, 1, 0); cam.updateMatrixWorld();
}
/** Is there sea in front of the camera? */
const look = new THREE.Vector3(); function seaInView() { const c = cam.position; for (const y of [-0.95, -0.6, -0.25, 0.1, 0.5]) for (const x of [-0.9, 0, 0.9]) { look.set(x, y, 0.5).unproject(cam).sub(c).normalize(); if (look.y > -0.004) continue; const d = -c.y / look.y; if (d > 9000) continue; const px = Math.floor((c.x + look.x * d + WORLD) / WORLD / 2 * map.n), pz = Math.floor((c.z + look.z * d + WORLD) / WORLD / 2 * map.n); if (px < 0 || pz < 0 || px >= map.n || pz >= map.n || map.h[pz * map.n + px] < 1) return true; } return false; }
let wet = false; const buf = new THREE.Vector2();
function draw3d() {
  const u = smoke.mesh.material.uniforms; gl.getDrawingBufferSize(buf); u.uView.value.copy(buf); u.uSoft.value = post ? 1 : 0;
  if (!post) { gl.setRenderTarget(null); gl.render(scene, cam); gl.autoClear = false; gl.render(front, cam); gl.autoClear = true; return; }
  Object.assign(u.tDepth, post.uniforms.tDepth); u.tCol = post.uniforms.tCol; u.tFar = post.uniforms.tFar; const e = cam.projectionMatrix.elements; u.uClip.value.set(e[10], e[14]);
  if (tick % 5 === 0) { cam.updateMatrixWorld(); wet = seaInView() && air.density < 0.003; } post.render(cam, wet, plants.meshes);
}
/** One step lighter: a coarser sky, fewer pixels, no mirror, and in the end the painted sky. */
let eased = 0; function easier() {
  if (eased === 0) { plants.ease(); if (volumes) { volumes.size *= 0.75; volumes.steps = Math.round(quality.steps * 0.72); } } else if (post?.corners) { post.corners = false; plants.ease(); } else if (scale > 1.05) { scale = Math.max(1, scale * 0.84); } else if (post && post.mirrorSize) { post.mirrorSize = 0; } else if (post) { post = volumes = null; plainSky = true; store.set('plainSky', Date.now()); sea.material.uniforms.uMirrorOn.value = 0; } else if (scale > 0.8) { scale = Math.max(0.8, scale * 0.86); } else return; eased++; size();
}

/* ---- buttons ---- */
const close = (e) => { e.hidden = true; }; $('#dead .go').onclick = () => { net.say({ k: 'again' }); };
$('#shopBtn').onclick = () => { spin = -S.head + 2.5; tilt = 0.3; swing = null; shop.show(S.prof, (m) => net.say(m), { shut: dress, tried: dress, face(slot) { const v = VIEWS[slot]; swing = v && [v[0] - S.head, v[1]]; } }); $('#shopBtn').hidden = true; };
/** The side each part is best seen from: round from the tail, and how high up. */
const VIEWS = { engine: [2.5, 0.2], guns: [2.75, 0.16], wings: [2.35, 0.62], tail: [0.75, 0.3], hull: [1.75, 0.2] }; let shopDrag = null; $('#pads').addEventListener('pointerdown', (e) => { snd.wake(); if (shop.open) shopDrag = [e.clientX, e.clientY]; }); $('#pads').addEventListener('pointermove', (e) => { if (!shopDrag) return; spin -= (e.clientX - shopDrag[0]) * 0.009; tilt = clamp(tilt + (e.clientY - shopDrag[1]) * 0.006, 0.03, 1.3); shopDrag = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { shopDrag = null; }); addEventListener('pointercancel', () => { shopDrag = null; });
const openMap = () => { const m = $('#map'); m.hidden = !m.hidden; if (!m.hidden) drawMap($('#map canvas'), S, map); }; $('#mapBtn').onclick = openMap; $('#map .x').onclick = () => close($('#map'));
$('#map canvas').onclick = (e) => { const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 * WORLD - WORLD, z = (e.clientY - r.top) / r.height * 2 * WORLD - WORLD, list = [...WRECKS, ...CAMPS, PORT, ...BASES.filter((b) => b === S.home || S.owner(b.id))].map((q) => [Math.hypot(q.x - x, q.z - z), q]).sort((a, b) => a[0] - b[0]), q = list[0]; if (q[0] > 800) return; picked = pin(q[1]); if (q[1].kind === 'base') picked.label = q[1] === S.home ? 'HOME' : S.owner(q[1].id).name.toUpperCase(); course(); drawMap(e.target, S, map); setTimeout(() => close($('#map')), 350); };
input.invert = store.get('invert') !== '0'; // like a real stick: pull back to climb
snd.setOn(store.get('sound') !== '0'); music.set(store.get('music') !== '0'); chatter.set(store.get('radio') !== '0'); chatter.tune(S, caption);
const words = () => { $('#invert').textContent = `Stick up: ${input.invert ? 'nose down' : 'nose up'}`; $('#sound').textContent = `Sound: ${snd.sound.on ? 'on' : 'off'}`; $('#music').textContent = $('#tune').textContent = `Music: ${music.on ? 'on' : 'off'}`; $('#radio').textContent = `Radio calls: ${chatter.on ? 'on' : 'off'}`; $('#room').textContent = `SKY ${S.code}`; $('#crew').replaceChildren(...[{ name: 'You', kills: S.prof?.kills }, ...[...folk.values()].filter((f) => !f.bot)].map((f) => { const p = document.createElement('span'); p.textContent = f.kills === undefined ? f.name : `${f.name}: ${f.kills} shot down, ${S.prof.runs} hauls home`; return p; })); };
$('#menuBtn').onclick = () => { words(); $('#invite').textContent = 'Copy invite link'; $('#menu').hidden = false; }; $('#menu .x').onclick = () => close($('#menu')); $('#invert').onclick = () => { input.invert = !input.invert; store.set('invert', input.invert ? '1' : '0'); words(); }; $('#sound').onclick = () => { snd.setOn(!snd.sound.on); store.set('sound', snd.sound.on ? '1' : '0'); words(); };
$('#music').onclick = $('#tune').onclick = () => { music.set(!music.on); store.set('music', music.on ? '1' : '0'); words(); }; $('#radio').onclick = () => { chatter.set(!chatter.on); store.set('radio', chatter.on ? '1' : '0'); words(); };
$('#invite').onclick = async () => { const url = `${location.origin}${location.pathname}?room=${S.code}`; try { await navigator.clipboard.writeText(url); $('#invite').textContent = 'Copied. Send it to a friend'; } catch { $('#invite').textContent = url; } };
pressed((c) => { if (!S.me) return; snd.wake(); if (c === 'KeyM') openMap(); if (c === 'Escape') for (const q of ['#map', '#menu']) close($(q)); if (c === 'Enter' && S.dead && !$('#dead').hidden) net.say({ k: 'again' }); });

/* ---- coming in ---- */
document.body.classList.add('still'); if (ask.has('arcade')) { document.body.classList.add('arcade'); $('#invite').hidden = true; } $('#hold').hidden = true; const room = /^[A-Z]{4}$/.test((ask.get('room') || '').toUpperCase()) ? ask.get('room').toUpperCase() : ''; $('#name').value = (ask.get('name') || store.get('name') || '').slice(0, 14); if (room) $('#status').textContent = `Joining sky ${room}`;
let drawn; const warm = new Promise((ok) => { drawn = ok; }); if (document.hidden) drawn(); setTimeout(() => drawn(), 20000); document.addEventListener('visibilitychange', () => { if (document.hidden) drawn(); });
function enter() { const name = $('#name').value.trim() || 'Pilot'; store.set('name', name); $('#enter button').disabled = true; if (model) { drop(model); model = null; worn = ''; } // The first pictures can hold a slow phone up for many seconds, so the call waits until they are drawn.
  $('#status').textContent = 'Getting your plane ready…'; warm.then(() => { $('#status').textContent = 'Calling the tower…'; net = new Net(name, room, hear, (why, final) => { if (joined) note('RADIO', why, 'bad'); else $('#status').textContent = final ? why : 'Still calling the tower…'; }); }); }
$('#enter').onsubmit = (e) => { e.preventDefault(); snd.wake(); enter(); }; // Phones keep quiet until a tap, and not all of them count the same part of it.
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => snd.wake(true), { capture: true });
snd.wake(); gunfire.load(); music.play('title'); words();
// Opened from the arcade, which has asked for the name already.
if (ask.has('arcade') && ask.get('name')) enter();
requestAnimationFrame(frame); document.documentElement.dataset.ready = '1';
if (ask.has('debug')) window.game = { chatter, music, deck: snd.deck, plants, land, tracks, /** Look from a chosen spot before joining, for pictures: { t, cam, look, plane, head } */ pose(q) { idle.pose = q; }, S, cam, scene, post: () => post, volumes: () => volumes, easier, setClock(t) { clock = t; clockAt = performance.now(); }, folk, crates, net: () => net, quality, gl, toWorld, SUN, now };
