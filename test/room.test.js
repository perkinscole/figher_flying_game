import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'wing-'));
const { Room } = await import('../server/room.js');
const { BASES, WRECKS, CAMPS, PORT, DEPOT, GEAR, toWorld } = await import('../shared/world.js');
const { STARTER } = await import('../shared/parts.js');

let n = 0; const rooms = [];
function sky(people = 2, quiet = true) {
  const r = new Room('TEST', false); r.close(); rooms.push(r); if (quiet) r.pirates = () => {}; r.t = 1; // a clear sky
  const list = Array.from({ length: people }, (_, i) => { const ws = { readyState: 1, got: [], send(s) { this.got.push(JSON.parse(s)); } }; const p = r.join(ws, 'P' + i, `token-for-a-test-${n++}`); p.heard = (k) => ws.got.filter((m) => m.k === k); return p; });
  return [r, ...list];
}
const run = (r, s) => { for (let t = 0; t < s; t += 1 / 15) { r.step(1 / 15); r.t = Math.min(r.t, 30); } };
const land = (p, place, x = 0, z = 0) => { const [a, b] = toWorld(place, x, z); p.s.p = [a, place.y + GEAR, b]; p.s.ground = true; p.s.spd = 0; };
const face = (p, q, d) => { p.s.p = [0, 900, d]; p.s.q = [0, 0, 0, 1]; p.s.ground = false; q.s.p = [0, 900, 0]; q.s.ground = false; };
after(() => setTimeout(() => process.exit(), 50).unref());

test('scrap a wreck, carry it home, and it is banked', () => {
  const [r, a] = sky(1); land(a, WRECKS[0], 20); run(r, 6); assert.ok(a.hold.length >= 2, 'loaded crates'); assert.ok(a.heard('job').length);
  const before = { ...a.me.stock }, parts = Object.values(a.me.parts).reduce((x, y) => x + y, 0); land(a, BASES[a.base], 0, 200); run(r, 4); assert.equal(a.hold.length, 0);
  const gain = ['scrap', 'alloy', 'coil'].reduce((s, k) => s + a.me.stock[k] - before[k], 0) + Object.values(a.me.parts).reduce((x, y) => x + y, 0) - parts; assert.ok(gain > 0); assert.equal(a.heard('banked').length, 1);
});
test('a wreck runs out, and fills again', () => { const [r, a] = sky(1); a.st.cargo = 99; r.refit = () => {}; land(a, WRECKS[3], 20); run(r, 16); assert.equal(a.hold.length, 4); assert.equal(r.sites[3].left, 0); r.sites[3].back = 0; r.step(0.06); assert.equal(r.sites[3].left, 4); });
test('the free port buys for a fifth less', () => { const [r, a] = sky(1); a.hold.push({ k: 'scrap', n: 20 }); const s = a.me.stock.scrap; land(a, PORT); run(r, 2); assert.equal(a.me.stock.scrap, s + 16); });
test('you can rob an airfield while its owner is out, and not while they are home', () => {
  const [r, thief, owner] = sky(2); owner.me.stock.scrap = 200; land(thief, BASES[owner.base], DEPOT[0] - 40, 0); run(r, 5); assert.equal(thief.hold.length, 0); assert.ok(thief.heard('no').length);
  owner.s.p = [0, 800, 0]; owner.s.ground = false; run(r, 5); assert.ok(thief.hold.length); assert.ok(owner.me.stock.scrap < 200 || owner.me.stock.alloy < 5); assert.equal(owner.heard('raid').length, 1);
});
test('shooting works in front and in range only, at the speed the guns allow', () => {
  const [r, a, b] = sky(2); face(a, b, 400); r.hear(a, { k: 'hit', id: b.id, n: 4 }); assert.ok(b.hp < b.st.hp); const hp = b.hp;
  for (let i = 0; i < 50; i++) r.hear(a, { k: 'hit', id: b.id, n: 12 }); assert.ok(b.hp > hp - 60 && !b.dead, 'no flood of hits');
  a.heat = 50; const h = b.hp; face(a, b, -400); r.hear(a, { k: 'hit', id: b.id, n: 3 }); assert.equal(b.hp, h, 'not from behind'); face(a, b, 2000); r.hear(a, { k: 'hit', id: b.id, n: 3 }); assert.equal(b.hp, h, 'not from afar');
});
test('a plane shot down drops its cargo and one good part, and comes back', () => {
  const [r, a, b] = sky(2); b.me.planes[0].fit.wings = 'crank'; b.hold.push({ k: 'scrap', n: 9 }); face(a, b, 300); r.hurt(b, 999, a); assert.ok(b.dead); assert.equal(b.me.planes[0].fit.wings, STARTER.wings); assert.equal(a.me.kills, 1);
  const items = [...r.crates.values()].flatMap((c) => c.items); assert.deepEqual(items.map((i) => i.k).sort(), ['part', 'scrap']); const c = [...r.crates.values()][0]; a.s.p = [...c.p]; r.step(1 / 15); assert.equal(a.hold.length, 2);
  r.hear(b, { k: 'again' }); assert.ok(!b.dead); assert.equal(b.hp, b.st.hp);
});
test('nobody is hurt while parked at home', () => { const [r, a, b] = sky(2); a.s.p = [b.s.p[0], b.s.p[1] + 60, b.s.p[2]]; a.s.ground = false; r.hear(a, { k: 'hit', id: b.id, n: 5 }); r.hurt(b, 50, a); assert.equal(b.hp, b.st.hp); });
test('the workshop checks what you have', () => {
  const [r, a] = sky(1); r.hear(a, { k: 'fit', slot: 'wings', id: 'crank' }); assert.equal(a.me.planes[0].fit.wings, 'plank'); r.hear(a, { k: 'make', id: 'crank' }); assert.ok(!a.me.parts.crank); a.me.stock = { scrap: 400, alloy: 200, coil: 20 };
  r.hear(a, { k: 'make', id: 'crank' }); r.hear(a, { k: 'fit', slot: 'wings', id: 'crank' }); assert.equal(a.me.planes[0].fit.wings, 'crank'); assert.equal(a.me.parts.crank, 0); r.hear(a, { k: 'fit', slot: 'wings', id: 'plank' }); assert.equal(a.me.parts.crank, 1); r.hear(a, { k: 'fit', slot: 'guns', id: 'crank' }); r.hear(a, { k: 'fit', slot: '__proto__', id: 'crank' }); r.hear(a, { k: 'make', id: 'constructor' }); assert.deepEqual(a.me.planes[0].fit, STARTER);
  r.hear(a, { k: 'plane' }); assert.equal(a.me.planes.length, 2); assert.equal(a.me.at, 1); a.s.p = [0, 900, 0]; a.s.ground = false; r.hear(a, { k: 'use', at: 0 }); assert.equal(a.me.at, 1, 'only at home');
});
test('a plane that jumps across the map is put back', () => { const [r, a] = sky(1); r.t = 2; const p = [...a.s.p]; r.hear(a, { k: 's', d: [0, 500, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0] }); assert.deepEqual(a.s.p, p); assert.equal(a.heard('put').length, 1); });
test('the sand hurts, and a sealed hull helps', () => {
  const [r, a, b] = sky(2); r.step = Room.prototype.step; r.t = 90; r.step(0.01); const s = r.sky.find((q) => q.type === 'sand'); b.st.sealed = true; for (const p of [a, b]) { p.s.p = [s.x, 300, s.z]; p.s.ground = false; } for (let i = 0; i < 45; i++) r.step(1 / 15); assert.ok(a.hp < a.st.hp - 2); assert.ok(b.hp > a.hp);
});
test('pirates fly for minutes without piling into the hills, and do fight', () => {
  const [r, a] = sky(1, false); a.st.hp = a.hp = 1e9; let crashed = 0; const down = r.down; r.down = function (q, ...x) { if (q.bot) crashed++; return down.call(this, q, ...x); }; let seen = 0;
  for (let i = 0; i < 15 * 240; i++) { a.s.p = [1100 + Math.sin(i / 90) * 400, 420, 400 + Math.cos(i / 90) * 400]; a.s.ground = false; r.step(1 / 15); seen = Math.max(seen, r.bots.size); } assert.ok(seen >= 3); assert.ok(crashed <= 2, `${crashed} crashed`); assert.ok(a.hp < 1e9);
});
test('progress is kept', async () => { const s = await import('../server/store.js'), t = 'another-long-token-x', p = s.load(t); p.stock.scrap = 777; s.touch(t); s.saveAll(); const { readdirSync, readFileSync } = await import('node:fs'); const all = readdirSync(process.env.DATA_DIR).filter((f) => f.endsWith('.json')).map((f) => readFileSync(join(process.env.DATA_DIR, f), 'utf8')); assert.ok(all.some((x) => x.includes('"scrap":777'))); });
test('the workshop builds what was tried on, all at once or not at all', () => {
  const [r, a] = sky(1), want = { ...STARTER, wings: 'crank', engine: 'kestrel' }, say = (m) => r.hear(a, { k: 'build', fit: want, paint: 'navy', ...m }), rich = () => ({ scrap: 400, alloy: 200, coil: 50 });
  say(); assert.deepEqual(a.me.planes[0].fit, STARTER, 'too poor'); assert.equal(a.me.planes[0].paint, 'olive'); assert.equal(a.heard('no').length, 1);
  a.me.stock = rich(); a.me.parts.crank = 1; say(); assert.deepEqual(a.me.planes[0].fit, want); assert.equal(a.me.planes[0].paint, 'navy'); assert.equal(a.me.parts.crank, 0); assert.deepEqual(a.me.stock, { scrap: 310, alloy: 180, coil: 50 }, 'only the engine is paid for');
  say({ fit: STARTER }); assert.equal(a.me.parts.crank, 1); assert.equal(a.me.parts.kestrel, 1); assert.equal(a.me.stock.scrap, 310);
  a.me.stock = rich(); say({ fresh: true, no: 321 }); assert.equal(a.me.planes.length, 2); assert.equal(a.me.at, 1); assert.deepEqual(a.me.planes[1].fit, want); assert.equal(a.me.planes[1].no, 321); assert.deepEqual(a.me.planes[0].fit, STARTER); assert.equal(a.me.stock.scrap, 280); assert.equal(a.me.parts.crank, 0);
  say({ fresh: true }); a.me.stock = rich(); say({ fresh: true }); assert.equal(a.me.planes.length, 3); assert.deepEqual(a.me.stock.scrap, 110); a.me.stock = rich(); say({ fresh: true }); assert.equal(a.me.planes.length, 3, 'the hangar is full'); assert.deepEqual(a.me.stock, rich());
  const before = JSON.stringify(a.me); for (const m of [{ fit: null }, { fit: {} }, { fit: { ...want, tail: 'crank' } }, { fit: { ...want, tail: 'toString' } }, { paint: 'pirate' }]) say(m); assert.equal(JSON.stringify(a.me), before);
});
test('a belly landing costs hull, at home too, and only once', () => { const [r, p] = sky(1), full = p.hp; r.hear(p, { k: 'belly' }); r.hear(p, { k: 'belly' }); assert.equal(Math.round(p.hp), Math.round(full * 0.7)); });
