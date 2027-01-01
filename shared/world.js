// The island: its shape, its airfields and what stands on them. Everything is worked out from numbers here,
// so the server and every phone have the same ground without sending any of it.
import { clamp, lerp, smooth, fbm, ridge, noise, rng } from './math.js';

export const SEATS = 8;
export const WORLD = 6400; // half the width of the map
export const GEAR = 2.34;  // how high a parked plane's middle is

const spot = (kind, x, z, head, r, blend, more) => ({ kind, x, z, head, r, blend, y: 0, ...more });
/** One airfield for each player, in a ring. The runway points at the middle of the island. */
export const BASES = Array.from({ length: SEATS }, (_, i) => {
  const a = (i + 0.5) / SEATS * Math.PI * 2, r = 3150 + (i % 2) * 260;
  return spot('base', Math.sin(a) * r, -Math.cos(a) * r, a + Math.PI, 430, 420, { id: i });
});
/** Pirate camps: always there, guarded, and worth robbing. */
export const CAMPS = [
  spot('camp', 1180, 520, 0.7, 380, 360, { id: 0, name: 'Cinder Flats' }),
  spot('camp', -1050, -900, 2.4, 380, 360, { id: 1, name: 'Gallows Green' }),
];
const NAMES = ['Broken Mule', 'Old Ashford Strip', 'Number Nine', 'The Long Skid', 'Widow’s Field', 'Lost Courier', 'Tin Orchard', 'Dry Dock', 'Hangman’s Turn', 'The Quarry', 'Salt Strip', 'Mad Barber’s'];
/** Wrecks out in the open, with room to land beside them. */
export const WRECKS = (() => {
  const out = [], rand = rng(41), taken = [...BASES, ...CAMPS];
  for (let tries = 0; out.length < 12 && tries < 4000; tries++) {
    const a = rand() * Math.PI * 2, r = 500 + rand() * 3300, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 620)) continue;
    const w = spot('wreck', x, z, rand() * 6.28, 210, 300, { id: out.length, name: NAMES[out.length] });
    out.push(w); taken.push(w);
  }
  return out;
})();
/** The free port: a giant airship with a flight deck. */
export const PORT = { kind: 'port', name: 'The Meridian', x: -150, z: 1500, y: 520, head: 0.9, w: 34, l: 165 };
const SPOTS = [...BASES, ...CAMPS, ...WRECKS];

/** 1 in the desert (east), 0 in the green (west). */
export const desert = (x, z) => smooth(-500, 900, x + z * 0.25 + noise(x / 900, z / 900) * 650);

function raw(x, z) {
  const r = Math.hypot(x, z), coast = smooth(5300, 4100, r + noise(x / 1100 + 7, z / 1100) * 620 + noise(x / 380, z / 380) * 150);
  if (coast <= 0) return -60;
  const d = desert(x, z), hills = fbm(x / 900, z / 900, 4);
  const where = smooth(0.02, 0.5, noise(x / 1500 + 31, z / 1500 + 3) + 0.25 * noise(x / 500, z / 500));
  const peaks = ridge(x / 1250 + 4, z / 1250, 5) * where * 560;
  let green = 42 + hills * 95 + peaks;
  // Desert: flat ground with steps up to tables of rock.
  let m = fbm(x / 1000 + 50, z / 1000, 4) * 2.1 + where * 0.55;
  const step = 0.34, k = Math.floor(m / step), f = smooth(0.28, 0.62, m / step - k);
  let sand = 34 + Math.max(0, (k + f) * 92) + fbm(x / 160, z / 160, 2) * 9;
  return lerp(-60, lerp(green, sand, d), Math.pow(coast, 0.8));
}
for (const s of SPOTS) {
  let sum = 0; for (let i = 0; i < 8; i++) sum += raw(s.x + Math.cos(i) * s.r * 0.6, s.z + Math.sin(i) * s.r * 0.6);
  s.y = Math.round(clamp(sum / 8, 16, 260));
}
export function height(x, z) {
  let h = raw(x, z);
  for (const s of SPOTS) {
    const dx = x - s.x, dz = z - s.z, far = s.r + s.blend, d2 = dx * dx + dz * dz;
    if (d2 < far * far) h = lerp(s.y, h, smooth(s.r, far, Math.sqrt(d2)));
  }
  return h;
}
/** From the map to a place's own measure: x to the right of its runway, z back along it. */
export function toLocal(s, x, z) { const c = Math.cos(s.head), n = Math.sin(s.head), dx = x - s.x, dz = z - s.z; return [dx * c + dz * n, -dx * n + dz * c]; }
export function toWorld(s, lx, lz) { const c = Math.cos(s.head), n = Math.sin(s.head); return [s.x + lx * c - lz * n, s.z + lx * n + lz * c]; }

export const RUNWAY = { w: 22, l: 330 };
export const DEPOT = [78, 0];
/** What can be flown into at an airfield: middle x, z, half width, half depth, height. */
export const BLOCKS = [[112, -62, 24, 20, 17], [112, 52, 24, 20, 17], [98, -2, 9, 9, 7], [70, 128, 6, 6, 27]];

/** The surface under a plane. `road` is true on a runway or a deck. */
export function ground(x, y, z) {
  const [px, pz] = toLocal(PORT, x, z);
  if (Math.abs(px) < PORT.w && Math.abs(pz) < PORT.l && y > PORT.y - 7) return { h: PORT.y, road: true, deck: true };
  for (const s of SPOTS) {
    if (s.kind === 'wreck' || Math.abs(x - s.x) > s.r || Math.abs(z - s.z) > s.r) continue;
    const [lx, lz] = toLocal(s, x, z);
    if (lx > -RUNWAY.w - 4 && lx < 135 && Math.abs(lz) < (lx < RUNWAY.w + 4 ? RUNWAY.l + 20 : 110)) return { h: s.y, road: true };
  }
  return { h: height(x, z), road: false };
}
/** True when a plane there has flown into something solid. */
export function solid(x, y, z) {
  const [px, pz] = toLocal(PORT, x, z), e = y - PORT.y;
  if (Math.abs(pz) < 250 && Math.abs(px) < 125) {
    const k = Math.sqrt(Math.max(0, 1 - (pz / 235) ** 2));
    if (Math.hypot(Math.abs(px) - 78, e + 14) < 40 * k) return true;
    if (Math.abs(px) < PORT.w + 8 && Math.abs(pz) < PORT.l && e > -16 && e < -7) return true;
    if (Math.abs(px) < 12 && Math.abs(pz) < 46 && e > -29 && e < -7) return true; // the rooms under the deck
  }
  for (const s of SPOTS) {
    if (s.kind === 'wreck' || Math.abs(x - s.x) > 180 || Math.abs(z - s.z) > 180 || y - s.y > 30) continue;
    const [lx, lz] = toLocal(s, x, z);
    for (const b of BLOCKS) if (Math.abs(lx - b[0]) < b[2] && Math.abs(lz - b[1]) < b[3] && y - s.y < b[4]) return true;
  }
  return false;
}
/** Where a plane waits at its own airfield. */
export function parking(base) { const [x, z] = toWorld(base, 0, 270); return { p: [x, base.y + GEAR, z], head: base.head }; }
/** Which place a plane on the ground is at. */
export function placeAt(x, y, z) {
  const [px, pz] = toLocal(PORT, x, z);
  if (Math.abs(px) < PORT.w && Math.abs(pz) < PORT.l && Math.abs(y - PORT.y) < 12) return PORT;
  return SPOTS.find((s) => Math.hypot(s.x - x, s.z - z) < s.r) || null;
}
