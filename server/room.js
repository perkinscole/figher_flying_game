// One sky: up to eight players, the pirates, and everything that can be taken. The server decides hits, loot and owners.
// Each browser flies its own plane and reports where it is; the server checks that the report is possible.
import { clamp, dist, flat, qrot, qinv, lerp } from '../shared/math.js';
import { SEATS, WORLD, BASES, CAMPS, WRECKS, PORT, parking, ground, height, placeAt, toWorld, toLocal, DEPOT } from '../shared/world.js';
import { PARTS, SLOTS, STARTER, FINDS, PAINTS, NEW_PLANE, HANGAR, FLAK, PLANE_NAMES, isPart, statsOf, canPay, pay, bill } from '../shared/parts.js';
import { storms, weatherAt } from '../shared/weather.js';
import { newPlane, fly, forward } from '../shared/flight.js';
import * as store from './store.js';

const TICK = 1 / 15, RANGE = 950;
const rand = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];
const PIRATES = ['Mad Hattie', 'One-Eyed Lou', 'Sooty Pete', 'Grim Dottie', 'Knuckles', 'The Dentist', 'Black Marge', 'Uncle Rust'];
let ids = 1;

export class Room {
  constructor(code, open) {
    this.code = code; this.open = open; this.t = rand(0, 60); this.people = new Map(); this.bots = new Map(); this.crates = new Map();
    this.sites = WRECKS.map(() => ({ left: 4, back: 0 })); this.camps = CAMPS.map(() => ({ left: 6, back: 0 }));
    this.empty = 0; this.wait = 4;
    this.timer = setInterval(() => { try { this.step(TICK); } catch (e) { console.error(e); } }, TICK * 1000);
  }
  close() { clearInterval(this.timer); }
  get full() { return this.people.size >= SEATS; }
  all(m, but) { const s = JSON.stringify(m); for (const p of this.people.values()) if (p !== but && p.ws.readyState === 1) p.ws.send(s); }
  tell(p, m) { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(m)); }

  join(ws, name, token) {
    const taken = new Set([...this.people.values()].map((p) => p.base)), base = BASES.findIndex((_, i) => !taken.has(i));
    const p = { id: ids++, ws, name, token, base, me: store.load(token), hold: [], last: 0, fire: false, heat: 20, job: null, alarm: -99 };
    this.people.set(p.id, p); this.park(p);
    this.tell(p, { k: 'hi', id: p.id, code: this.code, open: this.open, t: this.t, base, me: p.me, who: [...this.people.values(), ...this.bots.values()].map((q) => this.card(q)), sites: this.sites.map((s) => s.left), camps: this.camps.map((s) => s.left), crates: [...this.crates.values()].map(crateCard), put: this.put(p) });
    this.all({ k: 'who', ...this.card(p), fresh: true }, p);
    return p;
  }
  leave(p) { if (!this.people.delete(p.id)) return; store.touch(p.token); store.release(p.token); this.all({ k: 'bye', id: p.id, name: p.name }); }
  card(p) { const pl = p.bot ? p : p.me.planes[p.me.at]; return { id: p.id, name: p.name, bot: !!p.bot, base: p.base ?? -1, fit: pl.fit, paint: pl.paint, no: pl.no, max: p.st.hp }; }
  put(p) { return { p: p.s.p, q: p.s.q, hp: p.hp, hold: p.hold }; }

  /** Back home, mended, on the runway. */
  park(p) {
    const a = parking(BASES[p.base]); p.s = newPlane(a.p, a.head); p.dead = false; p.hold = []; p.job = null;
    p.st = statsOf(p.me.planes[p.me.at].fit); p.hp = p.st.hp; p.last = this.t;
  }
  load(p) { return p.hold.length; }
  refit(p) { p.st = statsOf(p.me.planes[p.me.at].fit, p.hold.length); p.hp = Math.min(p.hp, p.st.hp); }
  home(p) { const s = p.s; return !p.dead && s.ground && s.spd < 3 && placeAt(...s.p) === BASES[p.base]; }

  /* ---- what players send ---- */
  hear(p, m) {
    if (m.k === 's') return this.moved(p, m);
    if (m.k === 'hit') return this.claimed(p, m);
    if (m.k === 'crash') { if (!p.dead) this.down(p, null); return; }
    if (m.k === 'belly') { if (!p.dead && this.t - (p.belly ?? -9) > 5) { p.belly = this.t; this.hurt(p, p.st.hp * 0.3, null, 'belly'); } return; }
    if (m.k === 'again') { if (p.dead) { this.park(p); this.tell(p, { k: 'put', ...this.put(p) }); this.all({ k: 'who', ...this.card(p) }); } return; }
    if (m.k === 'say') { const text = String(m.text || '').slice(0, 80).trim(); if (text && this.t - (p.said || 0) > 1) { p.said = this.t; this.all({ k: 'say', id: p.id, name: p.name, text }); } return; }
    if (this.home(p)) this.shop(p, m);
  }
  moved(p, m) {
    if (p.dead || !Array.isArray(m.d) || m.d.length !== 12 || !m.d.every(Number.isFinite)) return;
    const d = m.d, s = p.s, gap = clamp(this.t - p.last, TICK, 3), to = [d[0], d[1], d[2]];
    // No plane goes faster than this. A report that says so is refused, and the plane is put back.
    if (dist(s.p, to) > 260 * gap + 45 || Math.abs(to[0]) > WORLD + 800 || Math.abs(to[2]) > WORLD + 800) { if (this.t - (p.back || -9) > 1) { p.back = this.t; this.tell(p, { k: 'put', ...this.put(p) }); } return; }
    const ql = Math.hypot(d[3], d[4], d[5], d[6]); if (ql < 0.5) return;
    p.last = this.t; s.p = to; s.q = [d[3] / ql, d[4] / ql, d[5] / ql, d[6] / ql]; s.v = [clamp(d[7], -260, 260), clamp(d[8], -260, 260), clamp(d[9], -260, 260)]; s.spd = Math.hypot(...s.v);
    const f = d[11] | 0, g = ground(...to);
    s.ground = !!(f & 1) && to[1] - g.h < 7; p.fire = !!(f & 2) && !s.ground; s.thr = clamp(d[10], 0, 1); p.gear = !!(f & 4); p.air = !!(f & 8);
  }
  claimed(p, m) {
    const q = this.people.get(m.id) || this.bots.get(m.id); if (!q || q === p || q.dead || p.dead || p.s.ground || this.safe(q)) return;
    const n = clamp(m.n | 0, 1, 12), per = p.st.dps / p.st.rate, cost = n * per;
    if (p.heat < cost) return; // more hits than these guns could make
    const d = dist(p.s.p, q.s.p); if (d > RANGE + 120) return;
    const l = qrot(qinv(p.s.q), [q.s.p[0] - p.s.p[0], q.s.p[1] - p.s.p[1], q.s.p[2] - p.s.p[2]]);
    if (-l[2] < d * 0.9 && d > 90) return;
    p.heat -= cost; this.hurt(q, cost, p);
  }
  /** Parked at home, nobody can hurt you. */
  safe(p) { return !p.bot && p.s.ground && placeAt(...p.s.p) === BASES[p.base]; }
  hurt(q, n, by, how) {
    if (q.dead || (how !== 'belly' && this.safe(q))) return;
    q.hp -= n; if (by) { q.by = by; q.byAt = this.t; }
    if (!q.bot) this.tell(q, { k: 'ow', hp: q.hp, from: by?.s?.p || null, how });
    if (q.hp <= 0) this.down(q, by || (this.t - (q.byAt ?? -99) < 9 ? q.by : null), how);
  }
  down(q, by, how) {
    q.dead = true; q.hp = 0; q.fire = false; q.job = null;
    const at = [...q.s.p], drops = q.bot ? q.carry : q.hold.splice(0); let lost = null;
    if (!q.bot) {
      // The wreck keeps the cargo and one of the good parts.
      const plane = q.me.planes[q.me.at], good = Object.keys(SLOTS).filter((s) => plane.fit[s] !== STARTER[s]);
      if (good.length && this.people.size + this.bots.size > 1) { const s = pick(good); lost = plane.fit[s]; plane.fit[s] = STARTER[s]; drops.push({ k: 'part', id: lost }); }
      store.touch(q.token); this.tell(q, { k: 'dead', by: by ? by.name : null, how, lost, load: drops.length - (lost ? 1 : 0), me: q.me });
    }
    this.scatter(at, drops, by);
    if (by && !by.bot && by !== q) { by.me.kills++; by.me.stock.scrap += 15; store.touch(by.token); this.tell(by, { k: 'kill', name: q.name, scrap: 15, me: by.me }); }
    this.all({ k: 'boom', id: q.id, name: q.name, by: by?.name || null, p: at });
    if (q.bot) this.bots.delete(q.id);
  }
  scatter(at, items) {
    for (let i = 0; i < items.length; i += 2) {
      const x = at[0] + rand(-60, 60), z = at[2] + rand(-60, 60);
      this.crate([x, Math.max(at[1] - 5, Math.max(0, height(x, z)) + 4), z], items.slice(i, i + 2), 240);
    }
  }
  crate(p, items, life) { const c = { id: ids++, p, items, end: this.t + life }; this.crates.set(c.id, c); this.all({ k: 'crate', ...crateCard(c) }); }

  /* ---- at home ---- */
  airframe(me, paint, no) { me.planes.push({ name: pick(PLANE_NAMES.filter((n) => !me.planes.some((q) => q.name === n))), fit: { ...STARTER }, paint, no: Number.isInteger(no) && no >= 100 && no <= 998 ? no : 100 + Math.floor(Math.random() * 899) }); me.at = me.planes.length - 1; }
  shop(p, m) {
    const me = p.me, plane = me.planes[me.at], no = (why) => this.tell(p, { k: 'no', why });
    if (m.k === 'fit') {
      if (!isPart(m.slot, m.id)) return; const old = plane.fit[m.slot]; if (old === m.id) return;
      if (!PARTS[m.id].starter) { if (!me.parts[m.id]) return no('You don’t have that part'); me.parts[m.id]--; }
      if (!PARTS[old].starter) me.parts[old] = (me.parts[old] || 0) + 1;
      plane.fit[m.slot] = m.id;
    } else if (m.k === 'make') {
      const part = Object.hasOwn(PARTS, m.id) && PARTS[m.id]; if (!part || part.starter) return;
      if (!canPay(me.stock, part.cost)) return no('Not enough in the depot'); pay(me.stock, part.cost); me.parts[m.id] = (me.parts[m.id] || 0) + 1;
    } else if (m.k === 'build') { // everything tried on in the workshop, all at once or not at all
      const want = m.fit, fresh = !!m.fresh; if (!want || Object.keys(SLOTS).some((s) => !isPart(s, want[s])) || !PAINTS.includes(m.paint)) return;
      if (fresh && me.planes.length >= HANGAR) return no('The hangar is full'); const { cost, build, swap } = bill(me, want, fresh); if (!canPay(me.stock, cost)) return no('Not enough in the depot'); pay(me.stock, cost);
      if (fresh) { this.airframe(me, m.paint, m.no); } const q = me.planes[me.at];
      for (const s of swap) { const old = q.fit[s], id = want[s]; if (!PARTS[id].starter && !build.includes(id)) me.parts[id]--; if (!PARTS[old].starter) me.parts[old] = (me.parts[old] || 0) + 1; q.fit[s] = id; } q.paint = m.paint;
    } else if (m.k === 'paint') { if (!PAINTS.includes(m.id)) return; plane.paint = m.id; }
    else if (m.k === 'plane') {
      if (me.planes.length >= HANGAR) return no('The hangar is full'); if (!canPay(me.stock, NEW_PLANE)) return no('Not enough in the depot');
      pay(me.stock, NEW_PLANE); this.airframe(me, PAINTS[me.planes.length % PAINTS.length]);
    } else if (m.k === 'use') { if (!me.planes[m.at | 0]) return; me.at = m.at | 0; }
    else if (m.k === 'flak') { const c = FLAK[me.flak]; if (!c) return; if (!canPay(me.stock, c)) return no('Not enough in the depot'); pay(me.stock, c); me.flak++; }
    else return;
    this.refit(p); p.hp = p.st.hp; store.touch(p.token);
    this.tell(p, { k: 'me', me, hp: p.hp }); this.all({ k: 'who', ...this.card(p) });
  }

  /* ---- the clock ---- */
  step(dt) {
    if (!this.people.size) { this.empty += dt; return; } this.empty = 0;
    this.t += dt; this.sky = storms(this.t);
    for (const p of this.people.values()) this.tend(p, dt);
    this.pirates(dt); this.flak(dt);
    for (const c of this.crates.values()) {
      const g = Math.max(0.5, ground(...c.p).h + 1.2); if (c.p[1] > g) c.p[1] = Math.max(g, c.p[1] - 7 * dt);
      if (this.t > c.end) { this.crates.delete(c.id); this.all({ k: 'uncrate', id: c.id }); continue; }
      for (const p of this.people.values()) {
        if (p.dead || dist(p.s.p, c.p) > (p.s.ground ? 60 : 38)) continue;
        const room = p.st.cargo - p.hold.length; if (room < 1) { if (this.t - (p.fullAt || -9) > 4) { p.fullAt = this.t; this.tell(p, { k: 'no', why: 'Hold full' }); } continue; }
        this.take(p, c.items.splice(0, room), 'Picked up'); if (!c.items.length) { this.crates.delete(c.id); this.all({ k: 'uncrate', id: c.id }); } break;
      }
    }
    for (const [list, key, n] of [[this.sites, 'sites', 4], [this.camps, 'camps', 6]]) list.forEach((s, i) => { if (s.left < n && this.t > s.back) { s.left = n; this.all({ k: 'site', key, i, left: n }); } });
    const row = (p) => [p.id, ...p.s.p.map((v) => +v.toFixed(2)), ...p.s.q.map((v) => +v.toFixed(4)), ...p.s.v.map((v) => +v.toFixed(1)), +p.s.thr.toFixed(2), (p.s.ground ? 1 : 0) | (p.fire ? 2 : 0) | (p.dead ? 4 : 0) | (p.gear ? 8 : 0) | (p.air ? 16 : 0), Math.round(Math.max(0, p.hp) / p.st.hp * 100)];
    this.all({ k: 't', t: +this.t.toFixed(3), p: [...this.people.values(), ...this.bots.values()].map(row), c: [...this.crates.values()].map((c) => [c.id, +c.p[1].toFixed(1)]) });
  }
  take(p, items, how) { p.hold.push(...items); this.refit(p); this.tell(p, { k: 'got', items, how, hold: p.hold }); }

  tend(p, dt) {
    p.heat = Math.min(p.st.dps * 1.6, p.heat + p.st.dps * 1.25 * dt);
    if (p.dead) return;
    const s = p.s, air = weatherAt(...s.p, this.t, this.sky);
    if (!s.ground && air.sand > 0.35) this.hurt(p, air.sand * (p.st.sealed ? 0.35 : 1.5) * dt, null, 'sand');
    if (!s.ground && air.rain > 0.7 && Math.random() < dt / 40) { this.all({ k: 'bolt', p: s.p }); this.hurt(p, 16 * (1 - p.st.steady * 0.5), null, 'lightning'); }
    if (p.dead) return;
    const still = s.ground && s.spd < 3, place = still ? placeAt(...s.p) : null;
    let job = null;
    if (place === BASES[p.base]) {
      if (p.hp < p.st.hp) { p.hp = Math.min(p.st.hp, p.hp + 30 * dt); if ((p.mend = (p.mend || 0) + dt) > 0.3) { p.mend = 0; this.tell(p, { k: 'hp', hp: p.hp }); } }
      if (p.hold.length) job = { at: 'home', need: 0.35 };
    } else if (place === PORT) { if (p.hold.length) job = { at: 'port', need: 0.6 }; else if (p.hp < p.st.hp) { p.hp = Math.min(p.st.hp, p.hp + 12 * dt); if ((p.mend = (p.mend || 0) + dt) > 0.3) { p.mend = 0; this.tell(p, { k: 'hp', hp: p.hp }); } } }
    else if (place?.kind === 'wreck') { if (this.sites[place.id].left && p.hold.length < p.st.cargo) job = { at: 'wreck', i: place.id, need: 2.6 }; }
    else if (place?.kind === 'camp' || place?.kind === 'base') {
      const [lx, lz] = toLocal(place, s.p[0], s.p[2]), near = Math.hypot(lx - DEPOT[0], lz - DEPOT[1]) < 125;
      if (near && place.kind === 'camp' && this.camps[place.id].left && p.hold.length < p.st.cargo) job = { at: 'camp', i: place.id, need: 3 };
      if (near && place.kind === 'base') {
        const q = [...this.people.values()].find((o) => o.base === place.id);
        if (q && !this.home(q) && p.hold.length < p.st.cargo && (q.me.stock.scrap >= 10 || q.me.stock.alloy >= 4)) job = { at: 'raid', i: place.id, need: 3.4 };
        else if (q && this.home(q) && this.t - (p.shut || -9) > 6) { p.shut = this.t; this.tell(p, { k: 'no', why: `${q.name} is home. The gate is shut` }); }
      }
    }
    if (!job) { if (p.job) { p.job = null; this.tell(p, { k: 'job', at: null }); } return; }
    if (!p.job || p.job.at !== job.at || p.job.i !== job.i) { p.job = { ...job, done: 0 }; this.tell(p, { k: 'job', at: job.at, need: job.need }); }
    if ((p.job.done += dt) < p.job.need) return;
    p.job.done = 0; this.finish(p, job); if (p.job) this.tell(p, { k: 'job', at: job.at, need: job.need });
  }
  finish(p, job) {
    if (job.at === 'home' || job.at === 'port') {
      const it = p.hold.shift(); this.refit(p);
      if (it.k === 'part') p.me.parts[it.id] = (p.me.parts[it.id] || 0) + 1;
      else p.me.stock[it.k] += job.at === 'port' ? Math.ceil(it.n * 0.8) : it.n; // the port keeps a fifth
      if (!p.hold.length) { p.me.runs++; this.tell(p, { k: 'banked', at: job.at }); }
      store.touch(p.token); this.tell(p, { k: 'me', me: p.me, hp: p.hp, hold: p.hold });
    } else if (job.at === 'raid') {
      const q = [...this.people.values()].find((o) => o.base === job.i), st = q.me.stock;
      const k = st.scrap >= 10 && (st.alloy < 4 || Math.random() < 0.65) ? 'scrap' : 'alloy', n = Math.min(k === 'scrap' ? 24 : 9, Math.ceil(st[k] * 0.2));
      st[k] -= n; store.touch(q.token); this.take(p, [{ k, n }], 'Stolen'); this.tell(q, { k: 'me', me: q.me, hp: q.hp });
      if (this.t - q.alarm > 12) { q.alarm = this.t; this.tell(q, { k: 'raid', by: p.name, id: p.id }); }
    } else {
      const s = job.at === 'camp' ? this.camps[job.i] : this.sites[job.i]; s.left--; s.back = this.t + (job.at === 'camp' ? 260 : 190);
      this.take(p, [find(job.at === 'camp' ? 0.3 : 0.1)], job.at === 'camp' ? 'Stolen' : 'Scrapped'); this.all({ k: 'site', key: job.at === 'camp' ? 'camps' : 'sites', i: job.i, left: s.left });
    }
  }

  /* ---- pirates ---- */
  pirates(dt) {
    const want = clamp(2 + this.people.size, 3, 6);
    if (this.bots.size < want && (this.wait -= dt) < 0) {
      this.wait = 14; const c = pick(CAMPS), a = rand(0, 6.28), x = c.x + Math.cos(a) * 500, z = c.z + Math.sin(a) * 500, hard = Math.random() < 0.3;
      const fit = { ...STARTER, wings: pick(['plank', 'crank', 'scythe']), tail: pick(['rudder', 'fork', 'vee']), engine: hard ? 'kestrel' : 'pigeon', guns: hard ? 'quad50' : 'twin30' };
      const b = { id: ids++, bot: true, name: pick(PIRATES.filter((n) => ![...this.bots.values()].some((q) => q.name === n))), fit, paint: 'pirate', no: Math.floor(rand(10, 99)), camp: c, carry: [find(0.12), find(0.35)], fire: false, st: statsOf(fit), think: 0, skill: hard ? 0.34 : 0.2 };
      b.st.turn *= 0.72; b.st.vmax *= 0.94; b.st.hp = hard ? 90 : 60; b.hp = b.st.hp; b.s = newPlane([x, Math.max(0, height(x, z)) + 260, z], rand(0, 6)); b.s.ground = false; b.s.gear = 0; b.s.spd = 70; b.s.v = forward(b.s).map((v) => v * 70);
      this.bots.set(b.id, b); this.all({ k: 'who', ...this.card(b) });
    }
    for (const b of [...this.bots.values()]) {
      if ((b.think -= dt) < 0) { b.think = rand(0.8, 1.6); b.prey = this.prey(b); if (!b.prey) { const a = rand(0, 6.28), r = rand(300, 1500); b.goal = [b.camp.x + Math.cos(a) * r, 0, b.camp.z + Math.sin(a) * r]; b.goal[1] = Math.max(0, height(b.goal[0], b.goal[2])) + rand(150, 330); b.think = rand(6, 12); } }
      const q = b.prey && !b.prey.dead && this.people.has(b.prey.id) ? b.prey : null; if (!q) b.prey = null;
      let to = b.goal || [b.camp.x, b.camp.y + 250, b.camp.z]; const s = b.s; let d = 0;
      if (q) { d = dist(s.p, q.s.p); const lead = d / 700; to = q.s.p.map((v, i) => v + (q.s.v[i] - s.v[i] * 0.3) * lead); if (b.off > this.t) to = [s.p[0] + Math.cos(b.id) * 600, s.p[1] + 120, s.p[2] + Math.sin(b.id) * 600]; else if (d < 90) b.off = this.t + 3; }
      const l = qrot(qinv(s.q), [to[0] - s.p[0], to[1] - s.p[1], to[2] - s.p[2]]), yaw = Math.atan2(l[0], -l[2]), el = Math.atan2(l[1], Math.hypot(l[0], l[2]));
      const input = { x: clamp(yaw * 2.2, -1, 1), y: clamp(el * 2.6, -1, 1), throttle: q && d > 350 ? 0.85 : 0.64, brake: false, gear: false };
      if (Math.abs(yaw) < 0.25) input.x *= 0.6;
      const f = forward(s); let low = 0; for (const a of [60, 180, 340]) low = Math.max(low, Math.max(0, height(s.p[0] + f[0] * a, s.p[2] + f[2] * a)) + 70 - s.p[1] - f[1] * a * 0.5); if (low > 0) { input.y = 1; input.x *= 0.15; input.throttle = 1; }
      if (s.warn > 0.3 && input.y > 0) input.y *= 1 - s.warn * 0.85; // a good pilot feels the shake and eases off
      const air = weatherAt(...s.p, this.t, this.sky); let end = null;
      for (let i = 0; i < 2 && !end; i++) end = fly(s, input, b.st, air, dt / 2);
      if (end) { this.down(b, this.t - (b.byAt ?? -99) < 9 ? b.by : null); continue; }
      b.fire = false;
      if (q && d < 620 && Math.abs(yaw) < 0.13 && Math.abs(el) < 0.15 && !(b.off > this.t)) { b.fire = true; const see = weatherAt(...q.s.p, this.t, this.sky); this.hurt(q, b.st.dps * dt * b.skill * lerp(1, 0.35, d / 620) * (1 - Math.max(see.sand, see.rain) * 0.7), b); }
    }
  }
  prey(b) {
    let best = null, score = 1700;
    for (const p of this.people.values()) {
      if (p.dead || p.s.ground || flat(p.s.p, [BASES[p.base].x, 0, BASES[p.base].z]) < 900) continue;
      const w = weatherAt(...p.s.p, this.t, this.sky), n = [...this.bots.values()].filter((o) => o !== b && o.prey === p).length; if (n > 1) continue;
      const d = dist(b.s.p, p.s.p) * (1 + Math.max(w.sand, w.rain)) - p.hold.length * 40 + n * 300; if (d < score) { score = d; best = p; }
    }
    return best;
  }
  /** Guns on the ground: always at camps, and at airfields whose owner has bought them. */
  flak(dt) {
    if ((this.flakAt = (this.flakAt || 0) - dt) > 0) return; this.flakAt = 0.5;
    const shoot = (place, level, own) => {
      const o = toWorld(place, -60, 0), from = [o[0], place.y + 5, o[1]];
      let best = null, near = 850; for (const q of [...this.people.values(), ...(own ? this.bots.values() : [])]) { if (q === own || q.dead || (q.s.ground && !own)) continue; const d = dist(q.s.p, from); if (d < near) { near = d; best = q; } }
      if (!best) return; const w = weatherAt(...best.s.p, this.t, this.sky), hit = Math.random() < (best.s.ground ? 0.35 : 0.32) * (1.15 - near / 850) * (1 - Math.max(w.sand, w.rain) * 0.7);
      this.all({ k: 'flak', from, to: best.s.p.map((v, i) => +(v + best.s.v[i] * 0.3 + (hit ? 0 : rand(-22, 22))).toFixed(1)) }); if (hit) this.hurt(best, 5 + level * 3, own || { name: `${place.name} flak`, bot: true, s: { p: from } }, 'flak');
    };
    for (const c of CAMPS) shoot(c, 1, null);
    for (const p of this.people.values()) if (p.me.flak) shoot(BASES[p.base], p.me.flak, p);
  }
}
const crateCard = (c) => ({ id: c.id, p: c.p, part: c.items.some((i) => i.k === 'part') });
/** Something worth carrying. `luck` is the chance of a whole part. */
export function find(luck) {
  if (Math.random() < luck) return { k: 'part', id: pick(FINDS) };
  const r = Math.random(); if (r < 0.62) return { k: 'scrap', n: Math.round(rand(9, 20)) }; if (r < 0.92) return { k: 'alloy', n: Math.round(rand(4, 9)) }; return { k: 'coil', n: Math.round(rand(1, 3)) };
}
