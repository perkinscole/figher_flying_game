// Builds a plane out of its five parts. The nose points along -z. Every part has its own shape, so a swap shows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coat } from './paint.js';

const M = {
  metal: new THREE.MeshStandardMaterial({ color: '#8d8a80', roughness: 0.38, metalness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: '#26231f', roughness: 0.6, metalness: 0.5 }),
  brass: new THREE.MeshStandardMaterial({ color: '#8a4a26', roughness: 0.42, metalness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: '#31454c', roughness: 0.08, metalness: 0.9, transparent: true, opacity: 0.82 }),
  tip: new THREE.MeshStandardMaterial({ color: '#d9a02f', roughness: 0.6 }),
  blur: new THREE.MeshBasicMaterial({ color: '#2b2722', transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false }),
  red: new THREE.MeshBasicMaterial({ color: '#ff5a35' }), green: new THREE.MeshBasicMaterial({ color: '#7dffb0' }),
};
export const MATERIALS = M;

const clean = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };
function kit() {
  const bins = {};
  const add = (bin, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); (bins[bin] ||= []).push(clean(g)); };
  return { bins, add,
    box: (b, w, h, d, ...at) => add(b, new THREE.BoxGeometry(w, h, d), ...at),
    rod: (b, r1, r2, l, ...at) => { const g = new THREE.CylinderGeometry(r1, r2, l, 10); g.rotateX(Math.PI / 2); add(b, g, ...at); },
    bar: (b, a, c, r) => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...c), g = new THREE.CylinderGeometry(r, r, u.distanceTo(v), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().sub(u).normalize())); g.translate((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2); (bins[b] ||= []).push(clean(g)); } };
}
const spline = (pts, n) => { const out = [], k = pts[0].length, at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) { const t = j / n; out.push(Array.from({ length: k }, (_, c) => { const a = at(i - 1)[c], b = at(i)[c], d = at(i + 1)[c], e = at(i + 2)[c]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); })); } out.push(pts.at(-1)); return out; };
const grid = (rows, cols, at, uv) => { const p = [], t = [], ix = []; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { p.push(...at(i, j)); t.push(...uv(i, j)); if (i && j) { const a = (i - 1) * cols + j - 1, b = a + 1, c = a + cols, d = c + 1; ix.push(a, c, b, b, c, d); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
/** A body through rings of [z, half width, half height, y, squareness]. */
function hull(rings, smoothness = 4) {
  const r = spline(rings, smoothness), n = 25, z0 = r[0][0], z1 = r.at(-1)[0];
  const g = grid(r.length, n, (i, j) => { const [z, w, h, y, q] = r[i], a = j / (n - 1) * Math.PI * 2, s = -Math.sin(a), c = -Math.cos(a), e = 2 / q; return [Math.sign(s) * Math.abs(s) ** e * w, y + Math.sign(c) * Math.abs(c) ** e * h, z]; }, (i, j) => [(r[i][0] - z0) / (z1 - z0), j / (n - 1)]);
  const nrm = g.attributes.normal; for (let i = 0; i < r.length; i++) { const a = i * n, b = a + n - 1, v = new THREE.Vector3(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b)).normalize(); nrm.setXYZ(a, v.x, v.y, v.z); nrm.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
const FOIL = [[1, 0], [0.7, 0.045], [0.4, 0.075], [0.18, 0.07], [0.05, 0.04], [0, 0], [0.05, -0.022], [0.18, -0.035], [0.4, -0.035], [0.7, -0.018], [1, 0]];
/** Half a wing through stations of [x, y, front edge z, chord, thickness]. side -1 is the left. `full` is the half span the picture covers. */
function wing(st, side, full, upright) {
  const n = FOIL.length; const g = grid(st.length, n, (i, j) => { const [x, y, z, c, t] = st[i], [f, h] = FOIL[j]; return upright ? [y + h * c * t, x, z + f * c] : [side * x, y + h * c * t, z + f * c]; }, (i, j) => { const f = FOIL[j][0]; if (upright) return [0.83 + st[i][0] * 0.06, 1 - f * 0.45]; const u = 0.5 + side * st[i][0] / full * 0.5; return [u, j <= 5 ? 1 - f * 0.5 : 0.5 - f * 0.5]; });
  if (side < 0 !== !!upright) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } g.computeVertexNormals(); }
  return g;
}
const tipped = (st) => { const [x, y, z, c, t] = st.at(-1); return [...st, [x + c * 0.16, y, z + c * 0.13, c * 0.7, t * 0.7], [x + c * 0.25, y, z + c * 0.36, c * 0.24, t * 0.3]]; };

const HULLS = {
  courier: { w: 0.66, h: 0.8, sq: 2.1, top: 0 }, mule: { w: 0.95, h: 1.08, sq: 2.7, top: 0.08 }, anvil: { w: 0.84, h: 0.94, sq: 3.1, top: 0.02 },
};
const WINGS = {
  plank: [[0.4, -0.35, -1.5, 2.5, 1], [2.2, -0.24, -1.42, 2.25, 1], [5.9, 0.06, -1.1, 1.45, 0.9]],
  crank: [[0.4, -0.25, -1.6, 2.7, 1.05], [1.9, -0.95, -1.6, 2.6, 1.05], [2.5, -0.98, -1.55, 2.5, 1], [6.3, 0.02, -0.95, 1.5, 0.85]],
  decker: [[0.4, -0.55, -1.5, 1.75, 1], [5.5, -0.42, -1.4, 1.6, 0.95]],
  scythe: [[0.4, -0.2, -1.9, 3.1, 0.85], [2.2, -0.2, -0.9, 2.3, 0.8], [6.1, -0.1, 1.15, 0.9, 0.7]],
};

export function buildPlane(fit, paint, no) {
  const k = kit(), { bins, add, box, rod, bar } = k, skin = coat(paint, no), group = new THREE.Group(), body = HULLS[fit.hull], props = [];
  const { w, h, sq } = body, fork = fit.tail === 'fork', nose = { pigeon: -2.75, kestrel: -3.9, furnace: -3.3 }[fit.engine], rad = { pigeon: 0.84, kestrel: 0.5, furnace: 0.96 }[fit.engine];
  // Body
  const end = fork ? 1.9 : 5.3;
  add('body', hull([[nose, rad * 0.94, rad * 0.94, 0, 2], [nose + 0.5, Math.max(rad, w * 0.8), Math.max(rad, h * 0.8), 0, 2], [-1.6, w, h, 0, sq], [0, w, h * 1.02, 0.02, sq], [fork ? 1 : 1.9, w * 0.8, h * 0.8, 0.1, sq], ...(fork ? [] : [[3.8, w * 0.42, h * 0.48, 0.22, 2.2]]), [end, fork ? w * 0.3 : 0.1, fork ? h * 0.35 : 0.2, 0.28, 2]]));
  // Cockpit: glass with a frame over it
  const roof = h * 0.86; add('glass', new THREE.SphereGeometry(1, 16, 10, 0, 6.3, 0, 1.6).scale(0.44, 0.62, 1.12), 0, roof, -0.15);
  for (const z of [-0.85, -0.42, 0.05, 0.5]) { const s = Math.sqrt(Math.max(0.05, 1 - ((z + 0.15) / 1.12) ** 2)), t = new THREE.TorusGeometry(1, 0.045, 5, 14, Math.PI); t.scale(0.455 * s, 0.64 * s, 0.8); add('dark', t, 0, roof, z); }
  box('dark', 0.04, 0.05, 2, 0, roof + 0.6, -0.15); add('body', hull([[0.6, 0.3, 0.5, roof, 2], [1.5, 0.3, 0.28, roof, 2], [2.7, 0.08, 0.08, roof - 0.18, 2]], 3));
  add('dark', new THREE.SphereGeometry(0.2, 10, 8), 0, roof + 0.24, 0.05); // the pilot
  if (fit.hull === 'mule') { add('body', hull([[-1.7, 0.2, 0.15, -h * 0.8, 2.4], [-1, 0.72, 0.5, -h * 0.9, 2.8], [1.4, 0.72, 0.5, -h * 0.86, 2.8], [2.5, 0.2, 0.15, -h * 0.5, 2.4]], 3)); for (const z of [-0.8, 0.2, 1.2]) box('dark', 1.5, 0.05, 0.07, 0, -h * 0.9 - 0.49, z); }
  if (fit.hull === 'anvil') { for (const s of [-1, 1]) { for (const z of [-1.35, -0.35, 0.65]) box('metal', 0.07, 0.74, 0.9, s * (w + 0.02), -0.1, z); for (const z of [-1.7, -0.95, -0.7, 0.05, 0.3, 1.05]) for (const y of [-0.4, 0.2]) add('dark', new THREE.SphereGeometry(0.035, 5, 4), s * (w + 0.065), y, z); } box('metal', 0.9, 0.5, 1.5, 0, -h - 0.12, -0.9); box('dark', 0.74, 0.36, 0.06, 0, -h - 0.12, -1.67); }
  // Engine
  const disc = (r, z, blades, way) => { const g = new THREE.Group(), p = kit(); for (let i = 0; i < blades; i++) { const a = i / blades * 6.283, b = new THREE.BoxGeometry(0.24, r * 0.84, 0.05); const pos = b.attributes.position; for (let v = 0; v < pos.count; v++) { const t = pos.getY(v) / r + 0.42, x = pos.getX(v), s = 1.25 - t * 0.55; pos.setXYZ(v, x * s, pos.getY(v), pos.getZ(v) + x * (0.9 - t * 0.6)); } b.translate(0, r * 0.5, 0); p.add('dark', b, 0, 0, 0, 0, 0, a); const tip = new THREE.BoxGeometry(0.2, r * 0.1, 0.055); tip.translate(0, r * 0.96, 0); p.add('tip', tip, 0, 0, 0, 0, 0, a); } const still = solid(p.bins, {}); const blur = new THREE.Mesh(new THREE.CircleGeometry(r, 32), M.blur); blur.visible = false; g.add(still, blur); g.position.z = z; props.push({ g, still, blur, way }); group.add(g); };
  const stack = (x, y, z, s) => rod('brass', 0.07, 0.085, 0.42, s * x, y, z, 0, s * 0.95, 0);
  if (fit.engine === 'pigeon') {
    add('metal', new THREE.TorusGeometry(0.76, 0.13, 8, 24), 0, 0, nose - 0.02); add('dark', new THREE.CircleGeometry(0.76, 24), 0, 0, nose + 0.16, 0, Math.PI);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; rod('metal', 0.1, 0.13, 0.5, Math.sin(a) * 0.46, Math.cos(a) * 0.46, nose + 0.08, Math.PI / 2, 0, 0); }
    add('metal', new THREE.SphereGeometry(0.26, 14, 10), 0, 0, nose - 0.16); for (const s of [-1, 1]) for (const y of [-0.5, -0.3]) stack(0.82, y, nose + 0.95, s); disc(1.75, nose - 0.3, 3, 1);
  } else if (fit.engine === 'kestrel') {
    add('metal', new THREE.ConeGeometry(0.46, 1.05, 20).rotateX(-Math.PI / 2), 0, 0, nose - 0.5); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) stack(0.56 + i * 0.028, 0.2, nose + 0.55 + i * 0.27, s);
    box('dark', 0.5, 0.3, 1.1, 0, -0.68, nose + 1.1); disc(1.85, nose - 0.2, 4, 1);
  } else {
    add('metal', new THREE.TorusGeometry(0.88, 0.15, 8, 26), 0, 0, nose); add('dark', new THREE.CircleGeometry(0.88, 24), 0, 0, nose + 0.2, 0, Math.PI); add('metal', new THREE.ConeGeometry(0.42, 0.95, 18).rotateX(-Math.PI / 2), 0, 0, nose - 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { rod('metal', 0.14, 0.17, 0.4, s * (0.72 + i * 0.01), 0.62, nose + 0.55 + i * 0.34, Math.PI / 2, 0, -s * 0.7); stack(0.98, 0.12, nose + 0.6 + i * 0.34, s); } disc(1.9, nose - 0.18, 3, 1); disc(1.9, nose - 0.58, 3, -1);
  }
  // Wings
  const shape = tipped(WINGS[fit.wings]), full = shape.at(-1)[0]; for (const s of [-1, 1]) add('wing', wing(shape, s, full), 0, 0, 0);
  if (fit.wings === 'decker') { for (const s of [-1, 1]) { const top = shape.map(([x, y, z, c, t]) => [x === 0.4 ? 0 : x * 1.06, y + 1.95, z - 0.45, c, t]); add('wing', wing(top, s, full * 1.06)); for (const x of [0.55, 3.7]) { bar('dark', [s * x, x > 1 ? -0.42 : h * 0.6, -1.1], [s * x, 1.5, -1.6], 0.05); bar('dark', [s * x, x > 1 ? -0.42 : h * 0.6, -0.1], [s * x, 1.5, -0.6], 0.05); } bar('metal', [s * 0.6, -0.4, -0.8], [s * 3.7, 1.5, -1.2], 0.015); bar('metal', [s * 3.7, -0.4, -0.8], [s * 0.6, 1.5, -1.2], 0.015); } }
  for (const s of [-1, 1]) { const [x, y, z] = shape.at(-2); add(s < 0 ? 'red' : 'green', new THREE.SphereGeometry(0.07, 6, 5), s * x, y + 0.05, z + 0.05); }
  // Tail
  const fin = (x, y, z, c, tall) => add('wing', wing([[0, 0, 0, c, 0.9], [tall * 0.7, 0, c * 0.3, c * 0.72, 0.8], [tall, 0, c * 0.55, c * 0.4, 0.5]], 1, 9, true), x, y, z);
  const flat = [[0.05, 0.25, 3.95, 1.35, 0.8], [1.9, 0.27, 4.25, 0.9, 0.7]];
  if (fit.tail === 'rudder') { for (const s of [-1, 1]) add('wing', wing(tipped(flat), s, full)); fin(0, 0.25, 3.75, 1.65, 1.75); }
  else if (fit.tail === 'vee') for (const s of [-1, 1]) add('wing', wing(tipped([[0.05, 0, 3.7, 1.6, 0.8], [2.3, 0, 4.25, 0.9, 0.7]]), s, full), 0, 0.3, 0, 0, 0, s * 0.62);
  else { for (const s of [-1, 1]) { add('body', hull([[-1.2, 0.16, 0.16, -0.1, 2], [0, 0.3, 0.32, -0.1, 2], [2.6, 0.17, 0.2, 0.05, 2], [5.1, 0.09, 0.14, 0.18, 2]], 3), s * 1.72); fin(s * 1.72, 0.1, 3.9, 1.35, 1.6); } for (const s of [-1, 1]) add('wing', wing([[0, 0.85, 4.15, 1, 0.8], [1.72, 0.85, 4.15, 1, 0.8]], s, full)); }
  // Guns
  const muzzles = []; const gun = (x, y, z, r, l) => { rod('dark', r, r, l, x, y, z); rod('metal', r * 1.5, r * 1.5, l * 0.22, x, y, z - l * 0.45); muzzles.push([x, y, z - l / 2 - 0.1]); };
  const wy = (x) => { for (let i = 1; i < shape.length; i++) if (shape[i][0] >= x) { const a = shape[i - 1], b = shape[i], t = (x - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; } };
  if (fit.guns === 'twin30') for (const s of [-1, 1]) gun(s * 0.26, h * 0.86, nose + 1.1, 0.05, 1.5);
  else if (fit.guns === 'quad50') for (const s of [-1, 1]) for (const x of [2.5, 3.0]) { const [y, z] = wy(x); gun(s * x, y, z - 0.35, 0.065, 1.4); }
  else for (const s of [-1, 1]) { const [y, z] = wy(2.3); box('dark', 0.42, 0.42, 1.7, s * 2.3, y - 0.36, z + 0.5); gun(s * 2.3, y - 0.36, z - 0.9, 0.11, 2.2); }
  // Wheels, folded away in the air
  const g = kit(), [gy, gz] = wy(1.75); for (const s of [-1, 1]) { g.bar('metal', [s * 1.75, gy, gz + 0.6], [s * 1.85, -1.42, gz + 0.3], 0.07); g.bar('dark', [s * 1.3, gy, gz + 1], [s * 1.82, -1.2, gz + 0.35], 0.04); g.add('dark', new THREE.CylinderGeometry(0.42, 0.42, 0.24, 18).rotateZ(Math.PI / 2), s * 1.95, -1.42, gz + 0.3); g.add('metal', new THREE.CylinderGeometry(0.22, 0.22, 0.27, 12).rotateZ(Math.PI / 2), s * 1.95, -1.42, gz + 0.3); }
  const tz = fork ? 1.2 : 4.3; g.bar('metal', [0, 0, tz], [0, -0.55, tz + 0.2], 0.05); g.add('dark', new THREE.CylinderGeometry(0.19, 0.19, 0.12, 12).rotateZ(Math.PI / 2), 0, -0.62, tz + 0.2);
  const wheels = solid(g.bins, {}); group.add(wheels);
  bar('dark', [0, roof + 0.5, 0.6], [0, roof + 1.05, 0.7], 0.02); if (!fork && fit.tail === 'rudder') bar('dark', [0, roof + 1.05, 0.7], [0, 1.95, 4.9], 0.008);
  bar('metal', [full * 0.72, wy(full * 0.72)[0], wy(full * 0.72)[1]], [full * 0.72, wy(full * 0.72)[0], wy(full * 0.72)[1] - 0.8], 0.02);
  group.add(solid(bins, skin)); group.scale.setScalar(1.28);
  return { group, wheels, muzzles, spin: 0, gear: 1,
    /** power 0 to 1, whether the wheels are down */
    turn(power, down, dt) { const v = power < 0.02 ? 0 : 8 + power * 50; this.spin += v * dt; for (const p of props) { p.g.rotation.z = this.spin * p.way; p.blur.visible = v > 20; p.still.visible = v < 42; } this.gear += ((down ? 1 : 0) - this.gear) * Math.min(1, dt * 3); wheels.visible = this.gear > 0.04; wheels.position.y = (1 - this.gear) * 0.95; wheels.scale.y = Math.max(0.05, this.gear); },
    free() { group.traverse((o) => o.geometry?.dispose()); } };
}
function solid(bins, skin) { const o = new THREE.Group(); for (const [b, list] of Object.entries(bins)) { const m = new THREE.Mesh(mergeGeometries(list), skin[b] || M[b]); m.castShadow = b !== 'glass'; m.receiveShadow = true; o.add(m); } return o; }
