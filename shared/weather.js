// Weather. It is worked out from the room's clock, so everybody flies through the same storm.
import { smooth, rng, lerp } from './math.js';

const SPAN = 210; // how long a storm takes to cross
/** The storms in the air at a time: where they are, how wide, and how strong (0 to 1). */
export function storms(t) {
  const out = [];
  for (const [type, offset, gap] of [['sand', 60, 300], ['rain', 170, 330]]) {
    const at = t + offset, k = Math.floor(at / gap), age = at - k * gap;
    if (age > SPAN) continue;
    const r = rng(k * 77 + (type === 'sand' ? 1 : 2)), f = age / SPAN;
    const from = [lerp(-800, 1200, r()), -5200], to = [lerp(-800, 1200, r()), 5200];
    const mid = type === 'sand' ? 2100 : -2100, way = r() < 0.5 ? 1 : -1, s = way > 0 ? f : 1 - f;
    out.push({ type, x: mid + lerp(from[0], to[0], s), z: lerp(from[1], to[1], s), r: type === 'sand' ? 1650 : 1500, top: type === 'sand' ? 900 : 1000, vz: way * 10400 / SPAN, power: smooth(0, 0.1, f) * smooth(1, 0.9, f), age });
  }
  return out;
}
export function breeze(t) { const a = t / 260; return [Math.cos(a) * 4.5, 0, Math.sin(a * 1.3) * 4.5]; }
/** What the air is like at a point. */
export function weatherAt(x, y, z, t, list = storms(t)) {
  let sand = 0, rain = 0; const wind = breeze(t);
  for (const s of list) {
    const v = smooth(s.r, s.r * 0.62, Math.hypot(x - s.x, z - s.z)) * smooth(s.top * 1.25, s.top * 0.8, y) * s.power;
    if (!v) continue;
    if (s.type === 'sand') { sand = Math.max(sand, v); wind[2] += Math.sign(s.vz) * 15 * v; }
    else { rain = Math.max(rain, v); wind[2] += Math.sign(s.vz) * 9 * v; }
  }
  return { sand, rain, wind, rough: sand * 0.9 + rain * 0.75 };
}
/** In thick weather nobody's radar finds you. */
export const hidden = (w) => w.sand > 0.5 || w.rain > 0.6;
