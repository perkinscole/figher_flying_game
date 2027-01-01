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
/* ---- pictures that repeat over the models of buildings and the airship ---- */
const tile = (c) => { const t = texture(c, { repeat: true, aniso: 8 }); t.flipY = false; return t; };
/** Bricks without windows, 4 metres of wall. */
export const bricks = () => tile(canvas(512, 512, (g, w, h) => { const r = rng(9); g.fillStyle = '#4c3a30'; g.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; y += 16, k++) for (let x = -(k % 2) * 16; x < w; x += 32) { const v = r(); g.fillStyle = `hsl(${9 + r() * 9},${32 + r() * 16}%,${24 + v * 15}%)`; g.fillRect(x + 1, y + 1, 30, 14); g.fillStyle = 'rgba(255,220,190,.1)'; g.fillRect(x + 1, y + 1, 30, 2); } grime(g, w, h, 40, r, '18,12,10', 0.35, 90); grime(g, w, h, 20, r, '210,170,130', 0.16, 70); }));
/** Roof sheets or tiles: white to be tinted. */
export const roofing = () => tile(canvas(512, 512, (g, w, h) => { const r = rng(12); g.fillStyle = '#cfc4b6'; g.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; y += 32, k++) for (let x = -(k % 2) * 13; x < w; x += 26) { g.fillStyle = `rgba(${r() < 0.5 ? '40,24,16' : '255,240,220'},${r() * 0.26})`; g.fillRect(x, y, 25, 31); g.fillStyle = 'rgba(30,18,12,.5)'; g.fillRect(x, y + 28, 26, 4); g.fillRect(x + 25, y, 1.5, 32); } grime(g, w, h, 50, r, '40,26,18', 0.3, 80); }));
export const render = () => tile(canvas(256, 256, (g, w, h) => { const r = rng(15); g.fillStyle = '#efe8da'; g.fillRect(0, 0, w, h); grime(g, w, h, 60, r, '90,70,50', 0.2, 50); grime(g, w, h, 20, r, '255,250,235', 0.3, 40); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(60,45,30,${r() * 0.12})`; g.fillRect(r() * w, r() * h, 2, 1); } }));
/** The skin of the airship: riveted sheets, streaked by rain. 24 metres along, a tenth of the way round. */
export const plating = () => tile(canvas(1024, 1024, (g, w, h) => { const r = rng(33); g.fillStyle = '#a89a80'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 128) for (let x = 0; x < w; x += 256) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(40,34,28,${v * 0.26})` : `rgba(240,228,200,${(v - 0.5) * 0.24})`; g.fillRect(x, y, 256, 128); if (r() < 0.06) { g.fillStyle = ['rgba(120,72,46,.34)', 'rgba(74,80,78,.4)'][r() < 0.5 ? 0 : 1]; g.fillRect(x + 20, y + 14, 110 + r() * 90, 70 + r() * 36); } }
  for (let i = 0; i < 150; i++) { const x = r() * w, y = r() * h, l = 50 + r() * 200, k = g.createLinearGradient(0, y, 0, y + l); k.addColorStop(0, `rgba(${r() < 0.4 ? '108,58,30' : '34,26,20'},${0.1 + r() * 0.24})`); k.addColorStop(1, 'rgba(34,26,20,0)'); g.fillStyle = k; g.fillRect(x, y, 2 + r() * 9, l); }
  grime(g, w, h, 70, r, '40,30,22', 0.25, 110); for (let y = 0; y < h; y += 128) { g.fillStyle = 'rgba(24,18,14,.75)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,245,220,.22)'; g.fillRect(0, y + 3, w, 2); for (let x = 6; x < w; x += 12) { g.fillStyle = 'rgba(30,22,16,.5)'; g.fillRect(x, y + 9, 3, 3); g.fillRect(x, y - 9, 3, 3); } } for (let x = 0; x < w; x += 256) { g.fillStyle = 'rgba(24,18,14,.75)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,245,220,.22)'; g.fillRect(x + 3, 0, 2, h); for (let y = 6; y < h; y += 12) { g.fillStyle = 'rgba(30,22,16,.5)'; g.fillRect(x + 9, y, 3, 3); g.fillRect(x - 9, y, 3, 3); } } }));

/* ---- plane paint ---- */
const COAT = {
  olive: ['#5f5a3c', '#3f3e2b', '#c98d2b', '#6d7269', '#e6d8b4'], navy: ['#333d47', '#232a31', '#b9ad8e', '#5f6a70', '#e2d8bd'], rust: ['#803523', '#562118', '#cdbf9b', '#70655a', '#ead9b4'],
  sand: ['#a38455', '#75572f', '#a23a22', '#8a8f86', '#2c231b'], bone: ['#bdb294', '#98896a', '#b5432a', '#9a9a8a', '#2b333a'], forest: ['#42523a', '#4a3a28', '#c29a42', '#6c7a72', '#e6d8b4'], pirate: ['#2e2a2c', '#4a1d18', '#b0301f', '#3b3637', '#e2d2b4'],
};
const made = new Map();
/** Where a place along the plane (z, nose is minus) falls in the body picture, 0 to 1. The models use the same rule. */
const along = (z) => (z + 4.1) / 9.4;
/**
 * The body and wing pictures for a paint and a number. `fine` doubles the size, for the plane you fly.
 * Body: nose at the left, tail at the right. The back is the middle, the belly is both edges.
 * Wings: three strips. Upper side, under side (front edge at the top of each), then the fins (left half) and the flat tail (right half).
 * Each comes with a second picture that says how rough (green) and how metallic (blue) the paint is.
 */
export function coat(id, no, fine = false) {
  const key = id + no + fine; if (made.has(key)) return made.get(key);
  const [base, blot, band, under, ink] = COAT[id] || COAT.olive, r = rng(no * 7 + id.length), K = fine ? 2 : 1, W = 1024, code = `${'ABKR'[no % 4]}-${no}`;
  const sheet = (H, draw) => {
    const c = canvas(W * K, H * K, (g) => g.scale(K, K)), f = canvas(W * K / 2, H * K / 2, (g) => { g.scale(K / 2, K / 2); g.fillStyle = 'rgb(0,148,46)'; g.fillRect(0, 0, W, H); }), b = canvas(W * K / 2, H * K / 2, (g) => { g.scale(K / 2, K / 2); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); });
    const g = c.getContext('2d'), fin = f.getContext('2d'), bump = b.getContext('2d');
    const line = (x1, y1, x2, y2, rivets = true) => {
      const l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l, ny = (x2 - x1) / l; g.lineWidth = 1.1; g.strokeStyle = 'rgba(14,11,8,.78)'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,246,220,.2)'; g.beginPath(); g.moveTo(x1 + 1, y1 + 1); g.lineTo(x2 + 1, y2 + 1); g.stroke();
      bump.strokeStyle = '#181818'; bump.lineWidth = 2; bump.beginPath(); bump.moveTo(x1, y1); bump.lineTo(x2, y2); bump.stroke();
      if (rivets) for (const q of [-4, 4]) for (let d = 3; d < l; d += 5.5) { const x = x1 + (x2 - x1) * d / l + nx * q, y = y1 + (y2 - y1) * d / l + ny * q; g.fillStyle = 'rgba(18,14,10,.42)'; g.fillRect(x - 0.5, y - 0.5, 1.2, 1.2); g.fillStyle = 'rgba(255,246,220,.16)'; g.fillRect(x - 0.7, y - 0.8, 0.7, 0.7); bump.fillStyle = '#d8d8d8'; bump.fillRect(x - 0.9, y - 0.9, 1.9, 1.9); }
    };
    /** Each sheet of metal has aged its own way. */
    const panels = (xs, ys, a = 0.16) => { for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) { const k = r(), x = xs[i], y = ys[j], w = xs[i + 1] - x, h = ys[j + 1] - y; g.fillStyle = k < 0.5 ? `rgba(20,16,10,${k * a * 2})` : `rgba(240,226,180,${(k - 0.5) * a * 1.5})`; g.fillRect(x, y, w, h); const e = g.createLinearGradient(0, y, 0, y + h); e.addColorStop(0, 'rgba(18,13,8,.2)'); e.addColorStop(0.22, 'rgba(18,13,8,0)'); e.addColorStop(0.8, 'rgba(18,13,8,0)'); e.addColorStop(1, 'rgba(18,13,8,.24)'); g.fillStyle = e; g.fillRect(x, y, w, h); } };
    const camo = (x0, y0, w, h, n) => { g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = blot; for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, s = 26 + r() * 62, p = r() * 9; g.beginPath(); for (let a = 0; a <= 24; a++) { const k = a / 24 * 6.283, d = s * (0.72 + 0.2 * Math.sin(k * 2 + p) + 0.14 * Math.sin(k * 3 + p * 2) + 0.07 * Math.sin(k * 7 + p)); g[a ? 'lineTo' : 'moveTo'](x + Math.cos(k) * d * 1.5, y + Math.sin(k) * d * 0.85); } g.globalAlpha = 0.9; g.fill(); } g.restore(); };
    /** Paint knocked off: bright metal, with a dark rim of primer. */
    const chips = (x, y, w, h, n, big = 1) => { let cx = 0, cy = 0; n *= 2; for (let i = 0; i < n; i++) { if (i % 7 === 0) { cx = x + r() * w; cy = y + r() * h; } const a = Math.min(x + w, Math.max(x, cx + (r() - 0.5) * 34)), b = Math.min(y + h, Math.max(y, cy + (r() - 0.5) * 16)), s = (0.5 + r() ** 4 * 3.6) * big, t = s * (0.35 + r() * 0.5), q = r() * 0.8 - 0.4, rust = r() < 0.2; const blob = (c, k) => { c.beginPath(); for (let m = 0; m < 7; m++) { const e = m / 7 * 6.283, v = 0.6 + ((m * 37 + i * 13) % 10) / 16; c.lineTo(a + Math.cos(e + q) * s * v * k, b + Math.sin(e) * t * v * k); } c.fill(); }; g.fillStyle = 'rgba(40,26,16,.55)'; blob(g, 1.35); g.fillStyle = rust ? 'rgba(112,62,34,.85)' : `rgba(196,190,174,${0.65 + r() * 0.35})`; blob(g, 1); fin.fillStyle = rust ? 'rgb(0,200,60)' : 'rgb(0,92,225)'; blob(fin, 1); } };
    const streak = (x, y, dx, dy, w, a, tone = '20,14,9') => { const k = g.createLinearGradient(x, y, x + dx, y + dy); k.addColorStop(0, `rgba(${tone},${a})`); k.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = k; if (dx) g.fillRect(Math.min(x, x + dx), y - w / 2, Math.abs(dx), w); else g.fillRect(x - w / 2, Math.min(y, y + dy), w, Math.abs(dy)); };
    const soot = (x, y, l, s, a, down) => { for (let i = 0; i < 24; i++) { const t = i / 24, p = down ? [x + (r() - 0.5) * s * 0.3, y + t * l] : [x + t * l, y + (r() - 0.5) * s * 0.3], q = s * (0.5 + t * 0.7); for (const [c, v] of [[g, '12,9,7'], [fin, '0,235,0']]) { const k = c.createRadialGradient(...p, 0, ...p, q); k.addColorStop(0, `rgba(${v},${a * (1 - t) ** 1.3})`); k.addColorStop(1, `rgba(${v},0)`); c.fillStyle = k; c.fillRect(p[0] - q, p[1] - q, q * 2, q * 2); } } };
    const text = (t, x, y, size, turn = 0, weight = 700, a = 0.92, col = ink) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.globalAlpha = a; g.fillText(t, 0, 0); g.restore(); };
    /** Our own mark: a wrench with wings. */
    const badge = (x, y, s, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = ink; g.beginPath(); g.arc(0, 0, s, 0, 6.3); g.fill(); g.fillStyle = '#8f2d20'; g.beginPath(); g.arc(0, 0, s * 0.86, 0, 6.3); g.fill(); g.fillStyle = ink; g.fillRect(-s * 0.1, -s * 0.5, s * 0.2, s * 1.1); g.beginPath(); g.arc(0, -s * 0.5, s * 0.24, 0, 6.3); g.fill(); g.fillStyle = '#8f2d20'; g.fillRect(-s * 0.08, -s * 0.8, s * 0.16, s * 0.3); g.fillStyle = ink; for (const q of [-1, 1]) for (let i = 0; i < 3; i++) g.fillRect(q > 0 ? s * 0.18 : -s * (0.72 - i * 0.12), -s * 0.18 + i * s * 0.16, s * (0.54 - i * 0.12), s * 0.09); g.restore(); };
    /** A sheet that never got painted: brushed iron, blued by heat here and there. */
    const bare = (x, y, w, h, hot = 0) => { const k = g.createLinearGradient(x, y, x + w, y + h), t = ['#77736a', '#938e82', '#625e57']; t.forEach((c, i) => k.addColorStop(i / 2, c)); g.fillStyle = k; g.fillRect(x, y, w, h); for (let i = 0; i < w * 0.9; i++) { g.fillStyle = r() < 0.5 ? 'rgba(30,26,22,.14)' : 'rgba(255,248,230,.12)'; g.fillRect(x + r() * w, y, 0.8, h); } if (hot) { const q = g.createLinearGradient(x, y, x + w, y); q.addColorStop(0, 'rgba(70,52,92,.45)'); q.addColorStop(0.4, 'rgba(150,92,40,.4)'); q.addColorStop(1, 'rgba(150,92,40,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); } fin.fillStyle = 'rgb(0,98,215)'; fin.fillRect(x, y, w, h); };
    /** Black and yellow slants: keep your hands off. */
    const hazard = (x, y, w, h) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#c98d1f'; g.fillRect(x, y, w, h); g.fillStyle = '#1b1815'; const s = Math.min(w, h); for (let k = -h; k < w + h; k += s * 1.5) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + s * 0.75, y + h); g.lineTo(x + k + s * 0.75 + h, y); g.lineTo(x + k + h, y); g.fill(); } g.restore(); };
    /** Rays from a corner, like a sunrise over a picture house door. */
    const rays = (x, y, w, h, cx, cy, n, a0, a1, c) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = c; const l = w + h; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a + (a1 - a0) / n * 0.5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.lineTo(cx + Math.cos(b) * l, cy + Math.sin(b) * l); g.fill(); } g.restore(); };
    const skull = (x, y, s, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = ink; g.beginPath(); g.arc(0, -s * 0.15, s * 0.6, 0, 6.3); g.fill(); g.fillRect(-s * 0.34, s * 0.2, s * 0.68, s * 0.42); for (const q of [0.8, -0.8]) { g.save(); g.rotate(q); g.fillRect(-s * 1.1, s * 0.34, s * 2.2, s * 0.15); g.restore(); } g.fillStyle = '#1a1614'; for (const q of [-1, 1]) { g.beginPath(); g.ellipse(q * s * 0.24, -s * 0.1, s * 0.17, s * 0.2, q * 0.3, 0, 6.3); g.fill(); } for (let i = -2; i <= 2; i++) g.fillRect(i * s * 0.13 - 1, s * 0.32, 2, s * 0.3); g.restore(); };
    const stripe = (x, y, w, h, c = band) => { g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = ink; if (w < h) { g.fillRect(x - 5, y, 2.6, h); g.fillRect(x + w + 2.4, y, 2.6, h); } else { g.fillRect(x, y - 5, w, 2.6); g.fillRect(x, y + h + 2.4, w, 2.6); } };
    const hatch = (x, y, w, h, c) => { if (c) { g.fillStyle = c; g.fillRect(x, y, w, h); } g.strokeStyle = 'rgba(14,11,8,.7)'; g.lineWidth = 1; g.strokeRect(x, y, w, h); bump.strokeStyle = '#202020'; bump.lineWidth = 1.6; bump.strokeRect(x, y, w, h); for (const [a, b] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) { g.fillStyle = 'rgba(190,184,168,.8)'; g.fillRect(x + a, y + b, 1.3, 1.3); } };
    const age = (n) => { grime(g, W, H, n, r, '34,24,14', 0.36, 70); grime(g, W, H, n * 0.7, r, '226,206,160', 0.2, 60); for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.6 ? 'rgba(20,14,8,.1)' : 'rgba(250,240,210,.08)'; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r()); } };
    draw({ g, fin, H, bare, hazard, rays, skull, line, panels, camo, chips, streak, soot, text, badge, stripe, hatch, age });
    const t = texture(c, { aniso: 8 }), q = texture(f, { srgb: false }), u = texture(b, { srgb: false, aniso: 4 }); for (const o of [t, q, u]) { o.flipY = false; o.wrapT = THREE.RepeatWrapping; }
    return new THREE.MeshStandardMaterial({ map: t, roughnessMap: q, metalnessMap: q, bumpMap: u, bumpScale: fine ? 2.2 : 1.6, roughness: 1, metalness: 1, vertexColors: true });
  };
  const PI = Math.PI, pirate = id === 'pirate', body = sheet(512, (p) => {
    const { g, H } = p, x = (z) => along(z) * W, xs = [-4.1, -3.45, -2.1, -1.68, -1, -0.3, 0.4, 1.1, 1.8, 2.45, 3.1, 3.75, 4.4, 5.3].map(x), ys = [0, 66, 118, 176, 256, 336, 394, 446, 512];
    g.fillStyle = base; g.fillRect(0, 0, W, H); p.camo(0, 0, W, H, 16);
    for (const q of [0, 1]) { g.fillStyle = under; g.beginPath(); g.moveTo(0, q * H); for (let i = 0; i <= 40; i++) g.lineTo(i * W / 40, q ? H - 84 - Math.sin(i * 0.9) * 5 : 84 + Math.sin(i * 0.9) * 5); g.lineTo(W, q * H); g.fill(); }
    p.panels(xs, ys);
    for (let i = 0; i < xs.length - 1; i++) for (let j = 1; j < ys.length - 2; j++) if (r() < (pirate ? 0.34 : i < 3 ? 0.3 : 0.1)) p.bare(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j], i < 4);
    // One wide band and two thin ones, then three speed lines down each side
    p.stripe(x(2.62), 0, 36, H); for (const k of [3.14, 3.28]) { g.fillStyle = band; g.fillRect(x(k), 0, 7, H); }
    if (!pirate) for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const y = H / 2 + s * (H * 0.24 + 25 + i * 9); g.fillStyle = i === 1 ? ink : band; g.beginPath(); g.moveTo(x(-2.1 + i * 0.5), y); g.lineTo(x(2.5), y); g.lineTo(x(2.5), y + 4); g.lineTo(x(-2.3 + i * 0.5), y + 4); g.fill(); }
    else for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = x(-3.9) + i * 21, y = H / 2 + s * 122; g.fillStyle = ink; g.beginPath(); g.moveTo(a, y); g.lineTo(a + 20, y); g.lineTo(a + 10, y + s * 30); g.fill(); g.beginPath(); g.moveTo(a + 10, y + s * 52); g.lineTo(a + 30, y + s * 52); g.lineTo(a + 20, y + s * 26); g.fill(); }
    for (const y of [H * 0.5 - 62, H * 0.5 + 50]) p.hazard(x(1.86), y, 15, 12 + 0 * y); p.hazard(x(-1.72), 120, 10, 272);
    for (const [y, t] of [[H * 0.74, 0], [H * 0.26, PI]]) { const s = t ? -1 : 1; p.text(code, x(1.48), y - s * 2, 48, t); (pirate ? p.skull : p.badge)(x(0.58), y, pirate ? 26 : 22, t); p.text(pirate ? 'FINDERS KEEPERS' : 'LIL BRO MOTOR WORKS', x(-0.95), y - s * 28, 14, t, 600, 0.75); p.hatch(x(0.1), y - s * 30 - 13, 34, 26, ''); p.hatch(x(-1.5), y + s * 22 - 10, 26, 18, '#8f2d20'); p.text('FUEL 80', x(-1.38), y + s * 22, 9, t, 600, 0.9); p.text('NO STEP', x(3.7), y - s * 44, 9, t, 600, 0.7); p.text('LIFT HERE', x(3.5), y + s * 34, 9, t, 600, 0.7); p.hatch(x(3.2), y - 12, 22, 24, ''); }
    for (const a of xs.slice(1, -1)) p.line(a, 0, a, H); for (const y of ys.slice(1, -1)) p.line(0, y, W, y, y !== 256);
    p.hatch(x(-0.6), 128, 40, 30, blot); p.hatch(x(-0.1), 360, 52, 24, 'rgba(110,46,32,.9)'); p.hatch(x(2.0), 420, 30, 20, 'rgba(160,158,140,.7)');
    p.age(70); for (const y of [H * 0.655, H * 0.345]) p.soot(x(-2.2), y, 330, 26, 0.3);
    for (let i = 0; i < 70; i++) { const k = xs[1 + Math.floor(r() * (xs.length - 2))], up = r() < 0.5; p.streak(k + r() * 30, up ? 160 - r() * 60 : 350 + r() * 60, 0, up ? -40 - r() * 50 : 40 + r() * 50, 1 + r() * 3, 0.1 + r() * 0.16, r() < 0.3 ? '92,48,24' : undefined); }
    for (const a of xs.slice(1, -1)) p.chips(a - 5, 0, 10, H, 26, 0.7); p.chips(x(-4), 0, x(-1.7) - x(-4), H, 110, 0.9); p.chips(x(-1), 150, x(0.9) - x(-1), 212, 110); p.chips(0, 0, W, 60, 60); p.chips(0, H - 60, W, 60, 60);
  });
  const wing = sheet(768, (p) => {
    const { g } = p, F = 256, xs = Array.from({ length: 17 }, (_, i) => i * W / 16);
    g.fillStyle = base; g.fillRect(0, 0, W, F); p.camo(0, 0, W, F, 14); g.fillStyle = under; g.fillRect(0, F, W, F); g.fillStyle = base; g.fillRect(0, F * 2, W, F); p.camo(0, F * 2, W, F, 12);
    for (const y of [0, F]) { p.panels(xs, [y, y + 42, y + 108, y + 187, y + F], 0.2); for (let i = 1; i < 15; i++) for (const [a, h] of [[42, 66], [108, 79]]) if (r() < (pirate ? 0.34 : 0.12)) p.bare(xs[i], y + a, W / 16, h);
      if (!pirate && !y) { g.globalAlpha = 0.2; p.rays(0, 0, W * 0.4, F, W * 0.4, F, 7, PI, PI * 1.5, band); p.rays(W * 0.6, 0, W * 0.4, F, W * 0.6, F, 7, PI * 1.5, PI * 2, band); g.globalAlpha = 1; }
      for (const [x, o] of [[0.13, -1], [0.81, 1]]) { p.stripe(W * x, y, W * 0.06, F); for (const k of [1, 2]) { g.fillStyle = band; g.fillRect(W * (x + 0.027 + o * (0.04 + k * 0.014)), y, W * 0.006, F); } } for (const x of [0.405, 0.568]) p.hazard(W * x, y + 176, W * 0.027, 11); }
    p.panels(Array.from({ length: 13 }, (_, i) => i * W / 12), [512, 600, 680, 768]);
    p.text(String(no), W * 0.71, 92, 84, 0); (pirate ? p.skull : p.badge)(W * 0.285, 96, pirate ? 46 : 36); p.text(String(no), W * 0.285, F + 96, 80, PI); p.badge(W * 0.71, F + 92, 32, PI);
    for (const y of [0, F]) { for (const x of xs.slice(1, -1)) p.line(x, y, x, y + F); for (const k of [42, 108]) p.line(0, y + k, W, y + k); for (const x of [0.345, 0.655]) p.line(W * x, y + 187, W * x, y + F, false); }
    for (let i = 0; i < 9; i++) p.hatch(W * (0.06 + r() * 0.86), 20 + r() * 150, 16 + r() * 22, 12 + r() * 10, ['#8f2d20', 'rgba(150,152,128,.55)', blot, ''][i % 4]);
    for (const x of [0.395, 0.58]) { g.strokeStyle = ink; g.globalAlpha = 0.5; g.setLineDash([6, 5]); g.lineWidth = 1.4; g.strokeRect(W * x, 30, 26, 150); g.setLineDash([]); g.globalAlpha = 1; } p.text('NO STEP', W * 0.9, 214, 11, 0, 600, 0.7); p.text('NO STEP', W * 0.1, 214, 11, 0, 600, 0.7);
    // Fins: outer and inner face side by side, tip at the top. Then the flat tail
    for (const x of [0.03, 0.28]) { g.fillStyle = band; g.fillRect(W * x - 24, 512, W * 0.22 + 28, 74); g.fillStyle = ink; g.fillRect(W * x - 24, 588, W * 0.22 + 28, 3); if (!pirate) { g.globalAlpha = 0.35; p.rays(W * x - 24, 592, W * 0.22 + 28, 176, W * (x + (x < 0.1 ? 0 : 0)) - 24, 768, 6, PI * 1.5, PI * 2, blot); g.globalAlpha = 1; } for (const y of [650, 712]) p.line(W * x - 24, y, W * (x + 0.22), y); for (let i = 0; i < 5; i++) p.line(W * (x + i * 0.05), 512, W * (x + i * 0.05), 768, i !== 2); }
    p.text(String(no), W * 0.13, 634, 56); g.save(); g.translate(W * 0.38, 634); g.scale(-1, 1); p.text(String(no), 0, 0, 56); g.restore();
    for (const y of [512, 640]) { for (let i = 1; i < 10; i++) p.line(W * (0.5 + i * 0.05), y, W * (0.5 + i * 0.05), y + 128); p.line(W / 2, y + 40, W, y + 40); } for (const x of [0.53, 0.94]) { g.fillStyle = band; g.fillRect(W * x, 512, 24, 128); }
    p.age(80); for (const x of [0.43, 0.57]) p.soot(W * x, 20, 230, 24, 0.42, true); for (const x of [0.3, 0.33, 0.67, 0.7]) p.soot(W * x, 4, 90, 9, 0.35, true);
    for (let i = 0; i < 120; i++) { const y = [42, 108, 187][i % 3] + (i % 2) * F; p.streak(r() * W, y, 0, 20 + r() * 50, 1 + r() * 3, 0.1 + r() * 0.2, r() < 0.3 ? '96,50,26' : undefined); }
    for (const y of [0, F]) { p.chips(0, y, W, 11, 420, 1.2); p.chips(0, y + F - 7, W, 7, 110, 0.8); p.chips(0, y + 183, W, 8, 90, 0.7); } p.chips(W * 0.34, 20, W * 0.32, 170, 260, 1.15); p.chips(0, 0, W, 768, 130, 0.8); p.chips(0, 512, W / 2, 20, 50); p.chips(W / 2, 512, W / 2, 9, 60); p.chips(W / 2, 640, W / 2, 9, 40);
  });
  const out = { body, wing, swatch: [base, blot, band] }; made.set(key, out); return out;
}
export const swatch = (id) => COAT[id];
