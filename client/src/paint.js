// Pictures made in code: ground noise, concrete, brick, and the paint on the planes.
import * as THREE from 'three';
import { rng } from '../../shared/math.js';

export const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
export function texture(c, { repeat, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
/** Noise that tiles: r coarse, g fine, b speckle. */
export const noiseTex = (() => { let t; return () => {
  if (t) return t; const n = 256, data = new Uint8Array(n * n * 4), r = rng(5);
  const layer = (cells) => { const g = Array.from({ length: cells * cells }, r); return (x, y) => { const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), at = (p, q) => g[(q % cells) * cells + (p % cells)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const l = [4, 8, 16, 32, 64, 128].map(layer);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = l.map((f) => f(x, y)), o = (y * n + x) * 4; data[o] = (v[0] * 0.45 + v[1] * 0.28 + v[2] * 0.17 + v[3] * 0.1) * 255; data[o + 1] = (v[2] * 0.3 + v[3] * 0.35 + v[4] * 0.35) * 255; data[o + 2] = (v[4] * 0.4 + v[5] * 0.6) * 255; data[o + 3] = 255; }
  t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; })();

const grime = (g, w, h, n, r, tone = '0,0,0', a = 0.06, size = 60) => { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s = (0.2 + r()) * size, k = g.createRadialGradient(x, y, 0, x, y, s); k.addColorStop(0, `rgba(${tone},${a * r()})`); k.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2); } };
export const FONT = '"Barlow Condensed", sans-serif';

/** Old concrete slabs. `marks` draws what is painted on them. */
export function concrete(w, h, slab, marks, tone = [176, 160, 136]) {
  return canvas(w, h, (g) => {
    const r = rng(w + h); g.fillStyle = `rgb(${tone})`; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += slab) for (let x = 0; x < w; x += slab) { const k = (r() - 0.5) * 34; g.fillStyle = k > 0 ? `rgba(235,220,190,${k / 110})` : `rgba(70,50,35,${-k / 90})`; g.fillRect(x, y, slab, slab); }
    marks?.(g, w, h);
    grime(g, w, h, 90, r, '60,42,30', 0.16, w / 7); grime(g, w, h, 50, r, '230,215,185', 0.1, w / 9);
    g.strokeStyle = 'rgba(52,38,28,.75)'; g.lineWidth = Math.max(1, slab / 50); for (let x = 0; x <= w; x += slab) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += slab) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 1; g.strokeStyle = 'rgba(50,36,28,.5)'; for (let i = 0; i < w * h / 9000; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * slab * 0.5; y += (r() - 0.5) * slab * 0.5; g.lineTo(x, y); } g.stroke(); }
  });
}
export function brick(w, h, base = '#7d4030') {
  return canvas(w, h, (g) => { const r = rng(9); g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; y += 8, k++) for (let x = -(k % 2) * 10; x < w; x += 20) { g.fillStyle = `rgba(${r() < 0.5 ? '30,14,10' : '205,130,95'},${r() * 0.3})`; g.fillRect(x + 1, y + 1, 18, 6); } grime(g, w, h, 30, r, '20,14,12', 0.3, 50);
    for (let x = w / 8; x < w; x += w / 4) { g.fillStyle = '#d8c6a2'; g.fillRect(x - w / 16 - 4, h * 0.28 - 4, w / 8 + 8, h * 0.42 + 8); g.fillStyle = '#26333a'; g.fillRect(x - w / 16, h * 0.28, w / 8, h * 0.42); g.fillStyle = 'rgba(150,190,200,.5)'; g.fillRect(x - w / 16, h * 0.28, w / 16, h * 0.16); g.strokeStyle = '#4b3a2c'; g.lineWidth = 3; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x - w / 16, h * (0.28 + 0.105 * k)); g.lineTo(x + w / 16, h * (0.28 + 0.105 * k)); g.stroke(); } g.beginPath(); g.moveTo(x, h * 0.28); g.lineTo(x, h * 0.7); g.stroke(); }
  });
}
export function ribbed(w, h, base, ribs, dark = '40,30,24') {
  return canvas(w, h, (g) => { const r = rng(21); g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < ribs; i++) { const x = i * w / ribs; g.fillStyle = `rgba(${dark},${0.25 + r() * 0.2})`; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,240,215,.22)'; g.fillRect(x + 2, 0, 2, h); g.fillStyle = `rgba(${dark},${r() * 0.14})`; g.fillRect(x, 0, w / ribs, h); } for (let y = 0; y < h; y += h / 8) { g.fillStyle = `rgba(${dark},.25)`; g.fillRect(0, y, w, 2); } grime(g, w, h, 60, r, '70,40,22', 0.25, w / 9); for (let i = 0; i < 90; i++) { const k = g.createLinearGradient(0, 0, 0, h / 4); const x = r() * w, y = r() * h * 0.8; g.fillStyle = `rgba(66,38,22,${r() * 0.16})`; g.fillRect(x, y, 1 + r() * 4, r() * h * 0.3); void k; } });
}

/* ---- plane paint ---- */
const COAT = {
  olive: ['#77744a', '#4f5235', '#dba648', '#96a09b', '#efe5c8'], navy: ['#42505e', '#2c3743', '#c9c1a8', '#7d8a92', '#ece4cf'], rust: ['#a0442c', '#70291d', '#d9cfb4', '#8b7f72', '#f0e6cc'],
  sand: ['#bb9c6a', '#8f6c44', '#b8462c', '#a9b3ae', '#3a2f26'], bone: ['#d9d0b6', '#bdb196', '#cb4a2b', '#c2c2b4', '#2f3d48'], forest: ['#55683f', '#5f4a33', '#d6b75c', '#8c9891', '#efe5c8'], pirate: ['#39353a', '#5a211c', '#c33a26', '#4b4547', '#e9dcc4'],
};
const made = new Map();
/** The body and wing pictures for a paint and a number. u runs nose to tail on the body, tip to tip on the wings. */
export function coat(id, no) {
  const key = id + no; if (made.has(key)) return made.get(key);
  const [base, blot, band, under, ink] = COAT[id] || COAT.olive, r = rng(no * 7 + id.length);
  const W = 1024, H = 512, bumps = { f: [], w: [] };
  const camo = (g, x0, y0, w, h, n) => { g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = blot; g.globalAlpha = 0.92; for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, s = 30 + r() * 80; g.beginPath(); for (let a = 0; a <= 9; a++) { const k = a / 9 * 6.283, d = s * (0.55 + 0.45 * Math.sin(k * 2 + i) * r() + r() * 0.25); g[a ? 'lineTo' : 'moveTo'](x + Math.cos(k) * d * 1.5, y + Math.sin(k) * d * 0.8); } g.fill(); } g.restore(); };
  const line = (g, list, x1, y1, x2, y2) => { g.strokeStyle = 'rgba(22,18,14,.62)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.strokeStyle = 'rgba(255,245,215,.17)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1 + 1.5, y1 + 1.5); g.lineTo(x2 + 1.5, y2 + 1.5); g.stroke(); list.push([x1, y1, x2, y2]);
    g.fillStyle = 'rgba(25,20,15,.5)'; const l = Math.hypot(x2 - x1, y2 - y1); for (let d = 5; d < l; d += 8) g.fillRect(x1 + (x2 - x1) * d / l + 3, y1 + (y2 - y1) * d / l + 3, 1.4, 1.4); };
  const chips = (g, x, y, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.7 ? `rgba(206,203,190,${0.3 + r() * 0.6})` : 'rgba(92,48,28,.6)'; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, 1 + r() * 4.5, 0.6 + r() * 2, r() * 3, 0, 6.3); g.fill(); } };
  const badge = (g, x, y, s) => { g.save(); g.translate(x, y); g.fillStyle = ink; g.beginPath(); g.arc(0, 0, s, 0, 6.3); g.fill(); g.fillStyle = '#22303a'; g.beginPath(); g.arc(0, 0, s * 0.84, 0, 6.3); g.fill(); g.fillStyle = '#e0602f'; g.beginPath(); g.moveTo(0, -s * 0.66); g.lineTo(s * 0.62, s * 0.42); g.lineTo(0, s * 0.14); g.lineTo(-s * 0.62, s * 0.42); g.fill(); g.restore(); };
  const label = (g, text, x, y, size, turn = 0, font = 700) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${font} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.globalAlpha = 0.9; g.fillText(text, 0, 0); g.restore(); };
  // Body: the top of the plane is the middle of the picture, the belly is both edges.
  const body = canvas(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H); camo(g, 0, 0, W, H, 17);
    for (const y of [0, H - 74]) { g.fillStyle = under; g.fillRect(0, y, W, 74); }
    g.fillStyle = band; g.fillRect(W * 0.735, 0, 34, H); g.fillStyle = ink; g.globalAlpha = 0.75; g.fillRect(W * 0.735 - 7, 0, 5, H); g.fillRect(W * 0.735 + 36, 0, 5, H); g.globalAlpha = 1;
    for (const x of [0.1, 0.2, 0.31, 0.43, 0.56, 0.69, 0.82, 0.92]) line(g, bumps.f, x * W, 0, x * W, H); for (const y of [74, 150, 205, 307, 362, 438]) line(g, bumps.f, 0, y, W, y);
    for (const [y, t] of [[H * 0.73, 0], [H * 0.27, Math.PI]]) { label(g, `${'ABKR'[no % 4]}-${no}`, W * 0.64, y, 54, t); badge(g, W * 0.52, y, 25); label(g, 'LIL BRO MOTOR WORKS', W * 0.26, y + (t ? -2 : 2), 17, t, 600); g.strokeStyle = 'rgba(24,18,14,.6)'; g.lineWidth = 1.5; g.strokeRect(W * 0.35, y - 22, 46, 40); g.fillStyle = '#b3402a'; g.fillRect(W * 0.455, y - 4, 20, 9); }
    for (const y of [H * 0.66, H * 0.34]) { for (let i = 0; i < 26; i++) { const x = W * (0.08 + i * 0.017), s = 12 + i * 0.9, k = g.createRadialGradient(x, y, 0, x, y, s); k.addColorStop(0, `rgba(16,12,10,${0.3 - i * 0.011})`); k.addColorStop(1, 'rgba(16,12,10,0)'); g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2); } }
    grime(g, W, H, 60, r, '28,20,12', 0.3, 70); grime(g, W, H, 24, r, '240,225,190', 0.16, 60); chips(g, 0, 0, W * 0.2, H, 90); chips(g, W * 0.3, 0, W * 0.5, H, 90);
  });
  // Wings: upper side in the top half of the picture, under side in the bottom half. The front edge is at the top of each.
  const wing = canvas(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H / 2); camo(g, 0, 0, W, H / 2, 15); g.fillStyle = under; g.fillRect(0, H / 2, W, H / 2);
    for (const x of [0.2, 0.74]) for (const y of [0, H / 2]) { g.fillStyle = band; g.fillRect(W * x, y, W * 0.06, H / 2); g.fillStyle = ink; g.globalAlpha = 0.8; g.fillRect(W * x - 7, y, 5, H / 2); g.fillRect(W * (x + 0.06) + 2, y, 5, H / 2); g.globalAlpha = 1; }
    for (const y of [0, H / 2]) { for (let x = 0.045; x < 1; x += 0.0655) line(g, bumps.w, x * W, y, x * W, y + H / 2); for (const k of [0.17, 0.42, 0.74]) line(g, bumps.w, 0, y + k * H / 2, W, y + k * H / 2); }
    label(g, String(no), W * 0.655, 104, 88); badge(g, W * 0.33, 104, 36); label(g, String(no), W * 0.33, H / 2 + 104, 84, Math.PI); badge(g, W * 0.68, H / 2 + 104, 34);
    g.fillStyle = '#b3402a'; for (let i = 0; i < 6; i++) g.fillRect(W * (0.08 + r() * 0.84), 40 + r() * 170, 13, 9); g.fillStyle = 'rgba(190,190,175,.5)'; for (let i = 0; i < 7; i++) g.fillRect(W * (0.06 + r() * 0.86), 30 + r() * 180, 22, 16);
    for (const x of [0.42, 0.58]) { const k = g.createLinearGradient(0, 0, 0, H / 2); k.addColorStop(0, 'rgba(16,12,10,.1)'); k.addColorStop(1, 'rgba(16,12,10,.6)'); g.fillStyle = k; g.fillRect(W * x - 24, 30, 48, H / 2 - 30); }
    grime(g, W, H, 80, r, '28,20,12', 0.28, 60); grime(g, W, H, 30, r, '240,225,190', 0.15, 50); chips(g, 0, 0, W, 16, 190); chips(g, 0, H / 2, W, 14, 90); chips(g, W * 0.38, 0, W * 0.24, H / 2, 90);
  });
  const bump = (list) => texture(canvas(W / 2, H / 2, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.scale(0.5, 0.5); g.strokeStyle = '#202020'; g.lineWidth = 3; for (const [a, b, c, d] of list) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } }), { srgb: false });
  const mat = (c, b) => new THREE.MeshStandardMaterial({ map: texture(c, { aniso: 8 }), bumpMap: bump(b), bumpScale: 1.4, roughness: 0.56, metalness: 0.28 });
  const out = { body: mat(body, bumps.f), wing: mat(wing, bumps.w), swatch: [base, blot, band] }; made.set(key, out); return out;
}
export const swatch = (id) => COAT[id];
