import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlane, fly, forward, headingOf } from '../shared/flight.js';
import { BASES, WRECKS, CAMPS, parking, height, placeAt, toWorld } from '../shared/world.js';
import { statsOf, STARTER } from '../shared/parts.js';
import { weatherAt } from '../shared/weather.js';
import { clamp, wrap, flat } from '../shared/math.js';

const dt = 1 / 30;
/** A steady pilot who only uses what a thumb can do: steer, climb, the throttle and brake. */
function trip(s, st, to, clock) {
  const [x, z] = to.kind === 'wreck' ? [to.x, to.z] : toWorld(to, -230, 0); let t = 0, away = false; // beside the runway, clear of the hangars
  while (t < 240) {
    const d = flat(s.p, [x, 0, z]), f = forward(s), ask = { x: 0, y: 0, throttle: 0.64, brake: false, gear: d < 1300 && !away };
    if (s.ground) { if (placeAt(...s.p) === to) { ask.brake = true; ask.throttle = 0; if (s.spd === 0) return t; } else { ask.throttle = 1; ask.y = s.spd > st.stall * 1.1 ? 0.5 : 0; } }
    else {
      if (d < 600 && s.p[1] - to.y > 150) away = true; if (d > 1700) away = false; // too high: go out and come in again
      const err = wrap(Math.atan2(x - s.p[0], -(z - s.p[2])) + (away ? Math.PI : 0) - headingOf(s.q)), low = Math.abs(s.p[1] - to.y) < 30 && d < 330, land = low || (!away && s.p[1] > to.y - 5 && d < 1100 && Math.abs(err) < 0.5 && s.p[1] - to.y < d * 0.28 + 20); ask.x = low ? 0 : clamp(err * 1.6, -1, 1);
      if (d < 260 && Math.abs(err) > 0.9) ask.x = 0; // overshot: fly on, then come round
      let want = to.y + 190; for (const a of [150, 400, 800]) if (a < d - 150 || !land) want = Math.max(want, height(s.p[0] + f[0] * a, s.p[2] + f[2] * a) + 130);
      if (away) want = Math.max(want, Math.min(s.p[1], to.y + 300)); // going round: keep the height until it is clear
      if (land) { const glide = to.y + Math.max(2, (d - 170) * 0.14); let clear = 0; for (const a of [60, 160, 300]) if (a < d - 210) clear = Math.max(clear, height(s.p[0] + f[0] * a, s.p[2] + f[2] * a) + 22); want = Math.max(glide, clear); ask.brake = low || want < s.p[1] + 4; }
      ask.y = clamp((want - s.p[1]) * 0.018 - s.v[1] * 0.035, -0.35, 0.9);
      // A cliff in the way that is too high to climb over from here: circle and gain height first.
      if (!land) { const way = Math.atan2(x - s.p[0], -(z - s.p[2])), peak = (h, far) => Math.max(...[150, 300, 450, 600].filter((a) => a <= far).map((a) => height(s.p[0] + Math.sin(h) * a, s.p[2] - Math.cos(h) * a) - a * 0.2)); if (peak(way, Math.min(600, d)) > s.p[1] - 30) ask.x = peak(headingOf(s.q), 450) > s.p[1] - 40 ? (err > 0 ? -1 : 1) : 0; }
      ask.y *= ask.y > 0 ? 1 - s.warn * 0.85 : 1; if (!ask.brake && f[1] > (s.spd / st.stall - 1.1) * 0.6) ask.y = Math.min(ask.y, 0); ask.throttle = !ask.brake && (s.spd < st.stall * 1.6 || want > s.p[1] + 40) ? 1 : 0.64; // heeds the horn, and keeps some speed
    }
    const e = fly(s, ask, st, weatherAt(...s.p, clock + t), dt); if (e === 'crash') return `crash ${Math.round(d)} m from ${to.name || to.kind}, at ${Math.round(s.p[1] - to.y)} m, ${Math.round(s.spd)} m/s`; t += dt;
  }
  return `lost, ${s.ground ? 'rolling' : 'flying'} at ${s.p.map(Math.round)}, ${Math.round(s.spd)} m/s, ${Math.round(flat(s.p, [x, 0, z]))} m off`;
}
test('a whole run works from every airfield: to a wreck, and home with a heavy hold', () => {
  for (const b of BASES) {
    const a = parking(b), s = newPlane(a.p, a.head), near = [...WRECKS].sort((p, q) => flat([b.x, 0, b.z], [p.x, 0, p.z]) - flat([b.x, 0, b.z], [q.x, 0, q.z]))[0];
    const out = trip(s, statsOf(STARTER), near, b.id * 70); assert.equal(typeof out, 'number', `out from ${b.id}: ${out}`); const back = trip(s, statsOf(STARTER, 6), b, b.id * 70 + out); assert.equal(typeof back, 'number', `back to ${b.id}: ${back}`); assert.ok(out + back < 260, `took ${out + back}`);
  }
});
test('a raid on a pirate camp can be flown, in and out', () => { for (const c of CAMPS) { const b = BASES[2], a = parking(b), s = newPlane(a.p, a.head); for (const to of [c, b]) { const r = trip(s, statsOf(STARTER), to, 20); assert.equal(typeof r, 'number', `${to.name || 'home'}: ${r}`); } } });
