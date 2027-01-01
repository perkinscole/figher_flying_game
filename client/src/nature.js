// What the ground is made of: fine earth, leaves, farm fields and the dirt tracks between airfields.
import * as THREE from 'three';
import { WORLD, BASES, CAMPS, WRECKS } from '../../shared/world.js';
import { rng, clamp, noise } from '../../shared/math.js';
import { noiseTex, canvas } from './paint.js';

/** Earth seen up close. Tiles. r lumps, g clods, b grit, a pebbles. */
export const earthTex = (() => { let t; return () => {
  if (t) return t; const n = 256, r = rng(17), px = new Uint8Array(n * n * 4), stone = new Float32Array(n * n);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r), s = cells / n; return (x, y) => { const u = x * s, v = y * s, i = Math.floor(u), j = Math.floor(v), e = (k) => k * k * (3 - 2 * k), a = e(u - i), b = e(v - j), at = (p, q) => g[(q % cells) * cells + (p % cells)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const [a, b, c, d, e, f, g] = [5, 9, 18, 36, 64, 128, 256].map(layer);
  for (let k = 0; k < 380; k++) { const x = r() * n, y = r() * n, s = 1.6 + r() ** 2 * 6, tall = 0.5 + r() * 0.5, turn = r() * 3.14, C = Math.cos(turn), N = Math.sin(turn); for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const q = ((Math.floor(y) + j + n) % n) * n + (Math.floor(x) + i + n) % n, l = Math.hypot(i * C + j * N, (j * C - i * N) * 1.45) / s; stone[q] = Math.max(stone[q], tall * Math.sqrt(Math.max(0, 1 - l * l))); } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; px[o] = 255 * (a(x, y) * 0.38 + b(x, y) * 0.3 + c(x, y) * 0.2 + d(x, y) * 0.12); px[o + 1] = 255 * (c(x, y) * 0.34 + d(x, y) * 0.34 + e(x, y) * 0.32); px[o + 2] = 255 * (e(x, y) * 0.28 + f(x, y) * 0.36 + g(x, y) * 0.36); px[o + 3] = 255 * stone[y * n + x]; }
  t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; })();

/** One sheet for every plant. Upper left: a spray of leaves. Upper right: fir twigs. Lower left: dry scrub. Lower right: bark. Nearly grey, each plant brings its colour. */
export function leafSheet() {
  const n = 512, h = n / 2, r = rng(23), c = canvas(n, n, (g) => {
    const box = (x, y, draw) => { g.save(); g.beginPath(); g.rect(x + 3, y + 3, h - 6, h - 6); g.clip(); g.translate(x + h / 2, y + h / 2); draw(); g.restore(); };
    const leaf = (x, y, l, w, a, tone) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.strokeStyle = 'rgba(255,255,225,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); };
    const tone = (lo, hi, warm) => { const v = lo + r() * (hi - lo), q = r() * warm; return `rgb(${v * (1 + q * 0.3)},${v},${v * (1 - q)})`; };
    box(0, 0, () => { g.strokeStyle = '#4a4438'; for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = 60 + r() * 45; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); g.stroke(); } for (let i = 0; i < 300; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 104 * (0.8 + 0.2 * Math.sin(a * 5 + 1)), k = i / 300; leaf(Math.cos(a) * d, Math.sin(a) * d, 9 + r() * 7, 6 + r() * 4, a + (r() - 0.5) * 2.2, tone(80 + k * 75, 130 + k * 110, 0.3)); } });
    box(h, 0, () => { for (let i = 0; i < 26; i++) { const y = -112 + i * 8.8, w = 22 + i * 3.3; for (const s of [-1, 1]) for (let k = 0; k < 15; k++) { const q = k / 15 * w, x = s * q, yy = y + q * 0.42; g.strokeStyle = tone(70 + i * 2, 190 + i * 2, 0.15); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * 8, yy + 10 + r() * 6); g.stroke(); g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * 9, yy - 5); g.stroke(); } } });
    box(0, h, () => { for (let i = 0; i < 34; i++) { let x = 0, y = 90, a = -1.57 + (r() - 0.5) * 2.6; g.strokeStyle = tone(60, 120, 0.4); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); const at = []; for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 27; y += Math.sin(a) * 27; g.lineTo(x, y); at.push([x, y, a]); } g.stroke(); for (const [u, v, b] of at) for (let k = 0; k < 6; k++) leaf(u + (r() - 0.5) * 22, v + (r() - 0.5) * 22, 4 + r() * 6, 3 + r() * 3, b + (r() - 0.5) * 2, tone(110, 235, 0.5)); } });
    g.fillStyle = '#9a9488'; g.fillRect(h, h, h, h); for (let i = 0; i < 700; i++) { const v = r() < 0.55 ? 40 : 205; g.fillStyle = `rgba(${v},${v * 0.95},${v * 0.88},${0.1 + r() * 0.35})`; g.fillRect(h + r() * h, h + r() * h, 1 + r() * 5, 8 + r() * 46); }
  });
  // Clear pixels get a leaf's colour, or every leaf would have a black rim from far away.
  const im = c.getContext('2d').getImageData(0, 0, n, n), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 200) { const k = d[i + 3] / 200; for (const [q, v] of [[0, 150], [1, 148], [2, 122]]) d[i + q] = d[i + q] * k + v * (1 - k); }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---- farm fields: the same rule as in the ground's shader, so that hedges and crops stand where they are painted ---- */
const grain = (u, v, ch) => { const { data, width: n } = noiseTex().image, x = (u - Math.floor(u)) * n - 0.5, y = (v - Math.floor(v)) * n - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, at = (p, q) => data[(((q + n) % n) * n + (p + n) % n) * 4 + ch]; return ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h) / 255; };
const C = 0.94, N = 0.34, FX = 210, FZ = 150;
/** Null, or the crop here (0 to 1) and the way to the nearest edge of its field: [x, z] and how far. */
export function field(x, z) {
  if (grain(x / 1300, z / 1300, 1) < 0.545) return null; const u = (C * x + N * z) / FX, v = (-N * x + C * z) / FZ, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const s = Math.sin(i * 12.99 + j * 78.23) * 43758.5, du = (f < 0.5 ? -f : 1 - f) * FX, dv = (g < 0.5 ? -g : 1 - g) * FZ, k = C * C + N * N, side = Math.abs(du) < Math.abs(dv), a = side ? du : 0, b = side ? 0 : dv;
  return { crop: s - Math.floor(s), edge: Math.min(Math.abs(du), Math.abs(dv)), to: [(C * a - N * b) / k, (N * a + C * b) / k], along: side ? [-N, C] : [C, N] };
}
export const FIELD = `mat2(${C},-${N},${N},${C}) * vW.xz / vec2(${FX}.0, ${FZ}.0)`;

/* ---- dirt tracks ---- */
export const WIDE = 48; // metres covered by the picture of distances
/** Tracks from airfield to airfield, to the camps and to the wrecks, going round the steep places. Gives a picture of how far the nearest one is. */
export function makeTracks(map) {
  const n = 88, step = WORLD * 2 / n, at = (x, z) => map.h[clamp(Math.floor((z + WORLD) / WORLD / 2 * map.n), 0, map.n - 1) * map.n + clamp(Math.floor((x + WORLD) / WORLD / 2 * map.n), 0, map.n - 1)], H = Float32Array.from({ length: n * n }, (_, i) => at((i % n + 0.5) * step - WORLD, (Math.floor(i / n) + 0.5) * step - WORLD));
  const cellOf = (s) => clamp(Math.floor((s.z + WORLD) / step), 0, n - 1) * n + clamp(Math.floor((s.x + WORLD) / step), 0, n - 1), lines = [], used = new Uint8Array(n * n);
  const go = (from, to) => { // the cheapest way, where climbing is dear and a track that is there already is cheap
    const A = cellOf(from), B = cellOf(to), cost = new Float32Array(n * n).fill(1e9), back = new Int32Array(n * n).fill(-1), heap = [[0, A]]; cost[A] = 0;
    const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
    while (heap.length) { const [d, i] = pop(); if (i === B) break; if (d > cost[i]) continue; const x = i % n, y = (i - x) / n; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b || x + a < 0 || y + b < 0 || x + a >= n || y + b >= n) continue; const k = i + b * n + a, l = Math.hypot(a, b), up = Math.abs(H[k] - H[i]) / step / l, c = d + l * (used[k] ? 0.45 : 1) * (1 + up * 14 + up * up * 60) + (H[k] < 12 ? 60 : 0) + 0.25 * (noise(x * 0.7, y * 0.7) + 1); if (c < cost[k]) { cost[k] = c; back[k] = i; push([c, k]); } } }
    const cells = []; for (let i = B; i >= 0; i = back[i]) { cells.push(i); used[i] = 1; } let p = cells.reverse().map((i) => [(i % n + 0.5) * step - WORLD + noise(i * 0.77, 3) * 45, (Math.floor(i / n) + 0.5) * step - WORLD + noise(i * 0.77, 9) * 45]); const reach = (s, e, q) => p.filter((v, i) => i === (q ? p.length - 1 : 0) || Math.hypot(v[0] - s.x, v[1] - s.z) > e); p = reach(from, 120, false); p = reach(to, 120, true); p[0] = [from.x, from.z]; p[p.length - 1] = [to.x, to.z];
    for (let k = 0; k < 3; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)]; lines.push(p);
  };
  for (let i = 0; i < BASES.length; i++) go(BASES[i], BASES[(i + 1) % BASES.length]); for (const c of CAMPS) for (const b of [...BASES].sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)).slice(0, 2)) go(b, c); for (const w of WRECKS) go([...BASES, ...CAMPS].sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))[0], w);
  const m = 1536, px = new Uint8Array(m * m).fill(255), s = WORLD * 2 / m, R = Math.ceil(WIDE / s);
  for (const p of lines) for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l2 = dx * dx + dz * dz || 1, x0 = (Math.min(ax, p[i][0]) + WORLD) / s - R, x1 = (Math.max(ax, p[i][0]) + WORLD) / s + R, z0 = (Math.min(az, p[i][1]) + WORLD) / s - R, z1 = (Math.max(az, p[i][1]) + WORLD) / s + R; for (let b = Math.max(0, Math.floor(z0)); b <= Math.min(m - 1, z1); b++) for (let a = Math.max(0, Math.floor(x0)); a <= Math.min(m - 1, x1); a++) { const x = (a + 0.5) * s - WORLD - ax, z = (b + 0.5) * s - WORLD - az, t = clamp((x * dx + z * dz) / l2, 0, 1), d = Math.hypot(x - dx * t, z - dz * t) / WIDE * 255, k = b * m + a; if (d < px[k]) px[k] = d; } }
  const tex = new THREE.DataTexture(px, m, m, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, lines, /** Metres to the nearest track, up to WIDE. */ away(x, z) { const i = Math.floor((x + WORLD) / s), j = Math.floor((z + WORLD) / s); return i < 0 || j < 0 || i >= m || j >= m ? WIDE : px[j * m + i] / 255 * WIDE; } };
}

