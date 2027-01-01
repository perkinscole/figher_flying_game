// What stands on the ground and in the sky: airfields, towns, camps, wrecks and the big airship.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASES, CAMPS, WRECKS, PORT, RUNWAY, DEPOT, BLOCKS, toWorld, height } from '../../shared/world.js';
import { rng } from '../../shared/math.js';
import { FINDS, PARTS, STARTER } from '../../shared/parts.js';
import { concrete, brick, ribbed, texture, canvas, FONT } from './paint.js';
import { buildPlane } from './plane.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05, ...o });
const put = (g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))); const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };
const box = (w, h, d, ...at) => put(new THREE.BoxGeometry(w, h, d), ...at);
const tube = (a, b, h, n, ...at) => put(new THREE.CylinderGeometry(a, b, h, n), ...at);
const slab = (w, l, y, x = 0, z = 0) => put(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), x, y, z);
const mesh = (list, mat, shadow = true) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
const gable = (w, h, d, ...at) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); return put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), ...at); };
const vault = (r, l, flatness, ...at) => put(new THREE.CylinderGeometry(r, r, l, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, flatness, 1), ...at);
const near = (group, s, far) => { group.position.set(s.x, s.y, s.z); group.rotation.y = -s.head; group.userData.far = far; return group; };
const cream = '#e9dcbc';

export function makePlaces(scene) {
  const apron = std({ map: texture(concrete(1024, 1024, 128, null, [158, 141, 117]), { repeat: true, aniso: 8 }), polygonOffset: true, polygonOffsetFactor: -2 }), marks = std({ color: '#d8cba9', transparent: true, opacity: 0.68, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  /** Concrete laid to scale: one picture for every 44 metres. */
  const paved = (w, l, y, x = 0, z = 0) => { const g = slab(w, l, y, x, z), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 44, u.getY(i) * l / 44); return g; };
  const digits = (text) => std({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: texture(canvas(128, 128, (g) => { g.fillStyle = 'rgba(216,203,169,.75)'; g.font = `700 118px ${FONT}`; g.textAlign = 'center'; g.fillText(text, 64, 106); }), { aniso: 8 }) });
  const wall = std({ map: texture(brick(512, 256)) }), roof = std({ map: texture(ribbed(512, 256, '#6e5a48', 24)), metalness: 0.3, roughness: 0.6 }), iron = std({ color: '#4b4640', metalness: 0.6, roughness: 0.55 }), wood = std({ color: '#7d5c3b' }), dark = std({ color: '#1d2023' }), stone = std({ color: '#c9b795' }), cloth = std({ color: '#3f4a3a' }), lampM = new THREE.MeshBasicMaterial({ color: '#ffe6ae' });
  const tile = std({ color: '#b0613f', map: texture(ribbed(128, 128, '#e9d2c4', 14, '90,30,16')) }), plaster = std({ map: texture(brick(256, 128, '#cdbb9b')) }), groups = [], homes = {}, close = [];
  const runway = (no) => { const o = new THREE.Group(), m = []; for (const q of [-1, 1]) for (let i = 0; i < 8; i++) m.push(slab(2.6, 26, 0.16, -18 + i * 5.15, q * (RUNWAY.l - 20))); for (let z = -RUNWAY.l + 90; z < RUNWAY.l - 80; z += 24) m.push(slab(0.8, 13, 0.16, 0, z)); for (const q of [-1, 1]) m.push(slab(0.5, RUNWAY.l * 2 - 10, 0.16, q * (RUNWAY.w - 1.5), 0));
    const d = []; for (const q of [-1, 1]) { const g = new THREE.PlaneGeometry(22, 26).rotateX(-Math.PI / 2); if (q < 0) g.rotateY(Math.PI); g.translate(0, 0.17, q * (RUNWAY.l - 52)); d.push(put(g)); } o.add(mesh([paved(RUNWAY.w * 2, RUNWAY.l * 2, 0.12)], apron, false), mesh(m, marks, false), mesh(d, digits(no), false)); return o; };

  const town = (g, seed) => { const r = rng(seed), a = [], b = []; for (let i = 0; i < 46; i++) { const row = i % 3, x = -175 - row * 42 - r() * 9, z = (Math.floor(i / 3) - 7.5) * 31 + r() * 8, w = 12 + r() * 8, d = 14 + r() * 12, h = 7 + r() * 9; if (Math.hypot(x, z) > 395) continue; a.push(box(w, h + 3, d, x, h / 2 - 1.5, z, r() * 0.3 - 0.15)); b.push(gable(w + 1.4, 5 + r() * 3, d + 1.4, x, h, z)); b.push(box(1.6, 5, 1.6, x + 2, h + 4, z + 3)); } a.push(box(11, 30, 11, -218, 15, 16)); b.push(put(new THREE.ConeGeometry(9, 12, 4), -218, 36, 16, Math.PI / 4)); g.add(mesh(a, plaster), mesh(b, tile)); };
  const field = (s, camp) => {
    const g = near(new THREE.Group(), s, 4200), r = rng(s.id * 31 + (camp ? 500 : 7)); g.add(runway(camp ? 'XX' : String(s.id + 1).padStart(2, '0')));
    g.add(mesh([paved(118, 210, 0.1, 78, 0), paved(60, 34, 0.11, 30, 150), paved(60, 34, 0.11, 30, -150)], apron, false));
    const w = [], t = [], i = [], k = [], wo = [], st = [];
    for (const b of BLOCKS.slice(0, 2)) { const [x, z, hw, hd] = b; if (camp) { t.push(vault(hw * 0.95, hd * 2, 0.62, x, 0, z)); k.push(box(0.5, 11, hd, x - hw * 0.9, 5.5, z)); } else { w.push(box(hw * 2, 12, hd * 2, x, 6, z)); for (const q of [-1, 1]) t.push(put(new THREE.CylinderGeometry(hd / 2 + 0.6, hd / 2 + 0.6, hw * 2 + 2, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 1), x, 12, z + q * hd / 2)); k.push(box(0.6, 9, hd * 1.3, x - hw, 4.5, z)); st.push(box(1, 1, hd * 2 + 1, x - hw, 12, z)); } }
    { const [x, z] = BLOCKS[3]; if (camp) { for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) wo.push(box(0.6, 20, 0.6, x + a, 10, z + b)); wo.push(box(9, 0.6, 9, x, 20, z), box(9, 3, 0.3, x, 21.5, z - 4.5), box(9, 3, 0.3, x, 21.5, z + 4.5)); t.push(put(new THREE.ConeGeometry(7.5, 4, 4), x, 26, z, Math.PI / 4)); }
      else { w.push(box(9, 17, 9, x, 8.5, z)); k.push(box(11, 4.4, 11, x, 19, z)); st.push(box(12, 0.8, 12, x, 16.8, z), box(12, 0.8, 12, x, 21.6, z)); i.push(tube(0.12, 0.12, 9, 5, x, 26, z)); } }
    // The depot: what raiders come for
    const [dx, dz] = [DEPOT[0] + 20, DEPOT[1] - 2]; for (let n = 0; n < 22; n++) { const a = n % 5, b = Math.floor(n / 5) % 4, y = n > 13 ? 2.4 : 0; wo.push(box(2.3, 2.3, 2.3, dx - 6 + a * 2.7 + r(), 1.15 + y, dz - 5 + b * 2.9 + r() * 0.5, r() * 0.3)); } for (let n = 0; n < 12; n++) i.push(tube(0.9, 0.9, 2.5, 10, dx - 11 + (n % 2) * 2, 1.25, dz - 8 + n * 1.3)); i.push(box(0.4, 9, 0.4, dx + 9, 4.5, dz - 9), box(13, 0.4, 0.4, dx + 3, 9, dz - 9));
    // Flak, lamps, parked oddments
    i.push(tube(2.6, 3.2, 1.4, 12, -60, 0.7, 0)); for (const q of [-0.5, 0.5]) i.push(tube(0.2, 0.28, 7, 8, -60 + q, 4, -2, 0, -0.7)); for (let n = 0; n < 20; n++) { const a = n / 20 * 6.28; st.push(box(2, 1, 1.1, -60 + Math.cos(a) * 5.5, 0.5, Math.sin(a) * 5.5, -a + 1.57)); }
    const lamps = []; for (let z = -RUNWAY.l + 15; z < RUNWAY.l; z += 42) for (const q of [-1, 1]) { lamps.push(put(new THREE.SphereGeometry(0.42, 6, 5), q * (RUNWAY.w + 2), 0.7, z)); } g.add(mesh(lamps, lampM, false));
    const flag = camp ? '#8f2a1f' : ['#e0602f', '#3d6d8c', '#d6a73d', '#6a8a4a', '#8c4a6d', '#4a8c80', '#c9bda0', '#7a5a9c'][s.id]; i.push(tube(0.2, 0.25, 16, 6, 44, 8, 96)); g.add(mesh([box(7, 4, 0.12, 47.7, 13.6, 96)], std({ color: flag, side: THREE.DoubleSide })));
    for (let n = 0; n < (camp ? 9 : 4); n++) { const x = 50 + r() * 20, z = -96 + n * 12; if (camp) k.push(put(new THREE.ConeGeometry(4, 4.5, 4), x + 92, 2.2, z * 1.4, r() * 3)); }
    for (const [l, m] of [[w, wall], [t, roof], [i, iron], [k, camp ? cloth : dark], [wo, wood], [st, stone]]) if (l.length) g.add(mesh(l, m));
    if (!camp) { const old = ['navy', 'olive', 'forest', 'bone']; for (let n = 0; n < 2; n++) { const p = buildPlane({ ...STARTER, wings: ['crank', 'decker', 'plank', 'scythe'][(s.id + n) % 4], tail: ['fork', 'rudder', 'vee'][(s.id + n) % 3] }, old[(s.id + n * 2) % 4], 200 + s.id * 11 + n); p.group.position.set(-52 - n * 19, 2.34, 92 + n * 7); p.group.rotation.y = -1.9 - n * 0.3; g.add(p.group); close.push([p.group, g]); } town(g, s.id + 60); }
    scene.add(g); groups.push(g); homes[(camp ? 'camp' : 'base') + s.id] = g;
  };
  for (const s of BASES) field(s, false); for (const s of CAMPS) field(s, true);

  for (const s of WRECKS) {
    const g = near(new THREE.Group(), s, 2600), r = rng(s.id + 900), some = () => FINDS[Math.floor(r() * FINDS.length)], fit = { ...STARTER }; for (let n = 0; n < 3; n++) { const id = some(); fit[PARTS[id].slot] = id; }
    const p = buildPlane(fit, ['bone', 'rust', 'sand', 'navy'][s.id % 4], 400 + s.id * 17); p.group.position.set(0, -0.3, 0); p.group.rotation.set(0.28, r() * 6, 0.35); p.wheels.visible = false; g.add(p.group);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(17, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: texture(canvas(128, 128, (c) => { const k = c.createRadialGradient(64, 64, 5, 64, 64, 64); k.addColorStop(0, 'rgba(28,20,14,.85)'); k.addColorStop(1, 'rgba(40,28,18,0)'); c.fillStyle = k; c.fillRect(0, 0, 128, 128); })) })); scorch.position.y = 0.15; g.add(scorch);
    const wo = [], ir = []; for (let n = 0; n < 9; n++) { const a = r() * 6.28, d = 9 + r() * 15; (n % 2 ? wo : ir).push(n % 2 ? box(2, 2, 2, Math.cos(a) * d, 0.8, Math.sin(a) * d, r() * 3, r() * 0.5) : box(3 + r() * 3, 0.15, 1.5, Math.cos(a) * d, 0.5, Math.sin(a) * d, r() * 3, r() * 0.7)); } g.add(mesh(wo, wood), mesh(ir, iron)); scene.add(g); groups.push(g);
  }

  // The Meridian: two long gas hulls with a flight deck hung between them
  { const g = near(new THREE.Group(), PORT, 9000), skin = std({ map: texture(ribbed(2048, 512, '#9c9382', 60), { aniso: 8 }), metalness: 0.45, roughness: 0.5 }), i = [], k = [], st = [], lights = [];
    for (const s of [-1, 1]) { const pts = Array.from({ length: 25 }, (_, n) => { const t = n / 24 * 2 - 1; return new THREE.Vector2(Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.4)) * 38 + 0.01, t * 235); }), h = new THREE.LatheGeometry(pts, 32); const uv = h.attributes.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getY(n), uv.getX(n)); h.rotateX(Math.PI / 2); h.translate(s * 78, -14, 0); const m = new THREE.Mesh(h, skin); m.castShadow = m.receiveShadow = true; g.add(m);
      for (let z = -190; z <= 190; z += 38) i.push(put(new THREE.TorusGeometry(Math.sqrt(1 - (Math.abs(z) / 235) ** 2.4) * 38 + 0.5, 0.8, 5, 36), s * 78, -14, z));
      k.push(box(2, 54, 62, s * 92, 22, 196, 0, 0.18), box(62, 2, 46, s * 124, -14, 200)); for (const z of [-90, 40]) { i.push(tube(5.5, 7, 22, 14, s * 124, -22, z, 0, Math.PI / 2), box(16, 2, 5, s * 117, -19, z)); k.push(box(24, 1.2, 1.2, s * 124, -22, z - 13, 0, 0, 0.6), box(24, 1.2, 1.2, s * 124, -22, z - 13, 0, 0, -0.97)); }
      for (let z = -150; z < 160; z += 20) { lights.push(put(new THREE.SphereGeometry(0.7, 6, 5), s * (PORT.w - 1), 0.8, z)); i.push(box(1, 15, 1, s * PORT.w, -8, z), box(0.9, 24, 0.9, s * PORT.w, -9, z + 10, 0, 0.9), box(44, 1.4, 1.4, s * 55, -15, z)); } }
    i.push(box(PORT.w * 2 + 2, 3, PORT.l * 2, 0, -1.7, 0), box(2, 2, PORT.l * 2, -PORT.w, -15, 0), box(2, 2, PORT.l * 2, PORT.w, -15, 0)); for (let z = -150; z < 160; z += 20) i.push(box(PORT.w * 2, 1.2, 1.2, 0, -15, z));
    st.push(box(13, 15, 26, 41, 7.5, 30), box(10, 9, 15, 42, 19, 26)); k.push(box(10.6, 3, 15.6, 42, 20.5, 26)); i.push(tube(0.4, 0.5, 26, 6, 42, 36, 26), box(9, 0.4, 0.4, 42, 42, 26), box(6, 0.4, 0.4, 42, 46, 26));
    const deck = std({ map: texture(concrete(512, 2048, 64, (c, w, h) => { c.fillStyle = cream; c.globalAlpha = 0.75; for (let n = 0; n < 9; n++) c.fillRect(60 + n * 46, h - 150, 24, 110); for (let y = 120; y < h - 200; y += 90) c.fillRect(w / 2 - 5, y, 10, 50); c.lineWidth = 8; c.strokeStyle = '#d98a3a'; c.beginPath(); c.arc(w / 2, h * 0.35, 120, 0, 6.3); c.stroke(); c.strokeStyle = cream; c.strokeRect(34, 30, w - 68, h - 60); c.font = `700 130px ${FONT}`; c.textAlign = 'center'; c.fillText('MERIDIAN', w / 2, h * 0.72); c.globalAlpha = 1; }, [116, 92, 72]), { aniso: 8 }), roughness: 0.6 });
    g.add(mesh([slab(PORT.w * 2, PORT.l * 2, 0.05)], deck, false), mesh(i, iron), mesh(k, std({ color: '#4a5358', metalness: 0.4, roughness: 0.5 })), mesh(st, stone), mesh(lights, lampM, false)); scene.add(g); groups.push(g); }

  // Crates coming down by parachute
  const crateG = mergeGeometries([box(2.6, 2.6, 2.6)]), silk = new THREE.SphereGeometry(5.2, 14, 7, 0, 6.3, 0, 1.35), silkM = std({ color: '#e3d3ac', side: THREE.DoubleSide }), gold = std({ color: '#d98a2f' }), cord = new THREE.LineBasicMaterial({ color: '#3a3027' });
  const makeCrate = (part) => { const g = new THREE.Group(), b = new THREE.Mesh(crateG, part ? gold : wood), c = new THREE.Mesh(silk, silkM), pts = []; b.castShadow = true; c.position.y = 5.5; for (let n = 0; n < 8; n++) { const a = n / 8 * 6.28; pts.push(new THREE.Vector3(0, 1.3, 0), new THREE.Vector3(Math.cos(a) * 5, 6.6, Math.sin(a) * 5)); } g.add(b, c, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), cord)); g.scale.setScalar(1.7); g.userData.chute = [c, g.children[2]]; return g; };
  return { groups, homes, makeCrate, update(p) { for (const g of groups) g.visible = Math.hypot(g.position.x - p.x, g.position.z - p.z) < g.userData.far; for (const [o, g] of close) o.visible = Math.hypot(g.position.x - p.x, g.position.z - p.z) < 1100; } };
}
