import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlane, fly, forward, headingOf } from '../shared/flight.js';
import { BASES, WRECKS, CAMPS, PORT, parking, ground, height, toWorld, placeAt, toLocal, GEAR } from '../shared/world.js';
import { statsOf, STARTER, PARTS } from '../shared/parts.js';
import { storms, weatherAt } from '../shared/weather.js';

const calm = { wind: [0, 0, 0], rough: 0 }, st = statsOf(STARTER), dt = 1 / 30;
const run = (s, secs, input, stats = st) => { for (let t = 0; t < secs; t += dt) { const e = fly(s, typeof input === 'function' ? input(s) : input, stats, calm, dt); if (e) return e; } return null; };
const up = (base) => { const a = parking(base), s = newPlane(a.p, a.head); assert.equal(run(s, 20, { x: 0, y: 0, throttle: 1 }), 'lift'); return s; };
const climb = (s) => ({ x: 0, y: s.p[1] < 400 ? 0.3 : 0 });

test('the starter plane takes off from every airfield and is clear of the hills', () => {
  for (const b of BASES) { const s = up(b); assert.equal(run(s, 15, climb), null, `base ${b.id}`); assert.ok(s.p[1] > b.y + 60); assert.ok(Number.isFinite(s.spd)); }
});
test('pushing right turns right, and letting go levels out', () => {
  const s = up(BASES[0]); run(s, 12, climb);
  const h = headingOf(s.q); run(s, 1.5, { x: 1, y: 0 });
  let d = headingOf(s.q) - h; if (d < -Math.PI) d += 2 * Math.PI; assert.ok(d > 0.5, `turned ${d}`);
  run(s, 5, { x: 0, y: 0 }); assert.ok(Math.abs(forward(s)[1]) < 0.12);
});
test('a full pull goes over the top', () => {
  const s = up(BASES[0]); run(s, 12, climb); let top = 1, over = false;
  run(s, 9, (q) => { const u = forward(q)[1]; top = Math.min(top, u); if (u < -0.8) over = true; return { x: 0, y: 1, throttle: 1 }; }); assert.ok(over);
});
const aloft = (spd, y = 900) => { const s = newPlane([0, y, 0], 0); s.ground = false; s.gear = 0; s.spd = spd; s.thr = 0.64; s.v = [0, 0, -spd]; return s; };
test('a slow plane that is pulled hard stalls, and comes out of it when the stick is let go', () => {
  const s = aloft(45); let worst = 0, low = 900; run(s, 4, (q) => { worst = Math.max(worst, q.stall); return { x: 0, y: 1 }; }); assert.ok(worst > 0.7, `stall ${worst}`);
  const t = aloft(44); run(t, 1.2, { x: 0, y: 1 }); run(t, 6, (q) => { low = Math.min(low, q.p[1]); return { x: 0, y: 0 }; }); assert.ok(t.stall < 0.05 && t.spd > st.stall * 1.3); assert.ok(low > 820, `fell to ${low}`);
});
test('at cruising speed, a full turn or a full pull does not stall', () => {
  for (const i of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) { const s = aloft(82); run(s, 8, (q) => { assert.ok(q.stall < 0.05); return i; }); }
});
test('the engine winds up and down, with no jump in speed', () => {
  for (const s of [aloft(82), (() => { const a = parking(BASES[0]); return newPlane(a.p, a.head); })()]) { let was = s.spd, pull = 0; for (let t = 0; t < 3; t += dt) { fly(s, { x: 0, y: 0, throttle: t < 1.5 ? 1 : 0.3 }, st, calm, dt); const now = (s.spd - was) / dt; assert.ok(Math.abs(now - pull) < 2.2, `jolt of ${now - pull}`); pull = now; was = s.spd; } }
});
test('the throttle sets the speed in the air, and little of it taxies without taking off', () => {
  const at = (throttle) => { const s = aloft(70, 1000); run(s, 30, { x: 0, y: 0, throttle }); return s.spd; }; assert.ok(at(1) > at(0.64) + 12); assert.ok(at(0.64) > at(0.4) + 8);
  const a = parking(BASES[0]), s = newPlane(a.p, a.head); assert.equal(run(s, 12, { x: 0, y: 0, throttle: 0.3 }), null); assert.ok(s.ground && s.spd > 5 && s.spd < 36, `taxi ${s.spd}`);
});
test('the wheels and the air brake slow the plane, and no wheels means a belly landing', () => {
  const far = (i) => { const s = aloft(82); run(s, 4, { x: 0, y: 0, ...i }); return s.spd; }; assert.ok(far({ gear: true }) < far({}) - 2); assert.ok(far({ brake: true }) < far({}) - 20);
  const b = BASES[2], [x, z] = toWorld(b, 0, 300), s = newPlane([x, b.y + 5, z], b.head); s.ground = false; s.gear = 0; s.spd = 48; s.v = forward(s).map((v) => v * 48);
  assert.equal(run(s, 10, { x: 0, y: -0.05, brake: true, gear: false }), 'belly'); assert.equal(run(s, 8, { x: 0, y: 0 }), null); assert.ok(s.spd === 0 && s.gear === 1);
});
test('holding the brake lands on the runway, and brakes to a stop', () => {
  for (const b of [BASES[2], PORT]) {
    const [x, z] = toWorld(b, 0, b === PORT ? 700 : 1000), s = newPlane([x, b.y + 45, z], b.head);
    s.ground = false; s.spd = 60; s.v = forward(s).map((v) => v * 60);
    const aim = b === PORT ? 130 : 200;
    const e = run(s, 40, (q) => { const d = toLocal(b, q.p[0], q.p[2])[1] - aim, want = b.y + Math.max(1, Math.min(45, d * 0.065)); return { x: 0, y: Math.max(-0.5, Math.min(0.5, (want - q.p[1]) * 0.06 - q.v[1] * 0.03)), brake: true }; });
    assert.equal(e, 'land', b.name || 'base'); assert.equal(run(s, 8, { x: 0, y: 0, brake: true }), null); assert.equal(s.spd, 0); assert.equal(placeAt(...s.p), b);
  }
});
test('every wreck has dry, flat ground beside it', () => {
  assert.equal(WRECKS.length, 12);
  for (const w of [...WRECKS, ...CAMPS]) for (let a = 0; a < 6; a++) assert.ok(Math.abs(height(w.x + Math.cos(a) * 180, w.z + Math.sin(a) * 180) - w.y) < 0.01);
});
test('storms come and go, and sand is thick in the middle', () => {
  const seen = new Set(); let clear = 0;
  for (let t = 0; t < 2000; t += 10) { const l = storms(t); if (!l.length) clear++; for (const s of l) { seen.add(s.type); if (s.power > 0.9 && s.type === 'sand') assert.ok(weatherAt(s.x, 200, s.z, t).sand > 0.8); } }
  assert.deepEqual([...seen].sort(), ['rain', 'sand']); assert.ok(clear > 0);
});
test('every part makes some plane better', () => {
  for (const [id, p] of Object.entries(PARTS)) { if (p.starter) continue; const a = statsOf({ ...STARTER, [p.slot]: id }); assert.ok(['thrust', 'vmax', 'turn', 'roll', 'hp', 'dps', 'cargo', 'steady'].some((k) => a[k] > st[k]), id); }
});
