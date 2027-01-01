// What stands on the ground and in the sky: airfields, towns, camps, wrecks and the big airship.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASES, CAMPS, WRECKS, PORT, RUNWAY, DEPOT, BLOCKS, toWorld, height } from '../../shared/world.js';
import { rng } from '../../shared/math.js';
import { FINDS, PARTS, STARTER } from '../../shared/parts.js';
import { concrete, bricks, roofing, render, plating, texture, canvas, FONT } from './paint.js';
import { loadModels, works, glow, stand, crowd } from './models.js';
import url from './scenery.glb?url';
import { buildPlane } from './plane.js';

/** Fetches the models of everything that stands still. */
export const loadScenery = () => loadModels(url);

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05, ...o });
const put = (g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))); const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };
const box = (w, h, d, ...at) => put(new THREE.BoxGeometry(w, h, d), ...at);
const tube = (a, b, h, n, ...at) => put(new THREE.CylinderGeometry(a, b, h, n), ...at);
const slab = (w, l, y, x = 0, z = 0) => put(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), x, y, z);
const mesh = (list, mat, shadow = true) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
const near = (group, s, far) => { group.position.set(s.x, s.y, s.z); group.rotation.y = -s.head; group.userData.far = far; return group; };
const cream = '#e9dcbc', iron = std({ color: '#4b4640', metalness: 0.6, roughness: 0.55 });

export function makePlaces(scene) {
  const apron = std({ map: texture(concrete(1024, 1024, 128, null, [158, 141, 117]), { repeat: true, aniso: 8 }), polygonOffset: true, polygonOffsetFactor: -2 }), marks = std({ color: '#d8cba9', transparent: true, opacity: 0.68, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  /** Concrete laid to scale: one picture for every 44 metres. */
  const paved = (w, l, y, x = 0, z = 0) => { const g = slab(w, l, y, x, z), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 44, u.getY(i) * l / 44); return g; };
  const digits = (text) => std({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: texture(canvas(128, 128, (g) => { g.fillStyle = 'rgba(216,203,169,.75)'; g.font = `700 118px ${FONT}`; g.textAlign = 'center'; g.fillText(text, 64, 106); }), { aniso: 8 }) });
  const lampM = new THREE.MeshBasicMaterial({ color: '#ffe6ae' }), paint = (map, o) => std({ map, vertexColors: true, ...o }), mats = { works: works(0.11), glow, brick: paint(bricks()), tile: paint(roofing(), { roughness: 0.75 }), plaster: paint(render()), hull: paint(plating(), { metalness: 0.3, roughness: 0.5 }) };
  const TINTS = { plaster: ['#e8dcc0', '#d8c39a', '#c98f6a', '#b8bcae', '#e6cfa8', '#a8674a', '#dcd6c8'], tile: ['#b5603a', '#a4502f', '#8a8f96', '#c07045', '#7e4634'] }, groups = [], homes = {}, close = [], spins = [];
  const runway = (no) => { const o = new THREE.Group(), m = []; for (const q of [-1, 1]) for (let i = 0; i < 8; i++) m.push(slab(2.6, 26, 0.16, -18 + i * 5.15, q * (RUNWAY.l - 20))); for (let z = -RUNWAY.l + 90; z < RUNWAY.l - 80; z += 24) m.push(slab(0.8, 13, 0.16, 0, z)); for (const q of [-1, 1]) m.push(slab(0.5, RUNWAY.l * 2 - 10, 0.16, q * (RUNWAY.w - 1.5), 0));
    const d = []; for (const q of [-1, 1]) { const g = new THREE.PlaneGeometry(22, 26).rotateX(-Math.PI / 2); if (q < 0) g.rotateY(Math.PI); g.translate(0, 0.17, q * (RUNWAY.l - 52)); d.push(put(g)); } o.add(mesh([paved(RUNWAY.w * 2, RUNWAY.l * 2, 0.12)], apron, false), mesh(m, marks, false), mesh(d, digits(no), false)); return o; };

  /** A street or three of houses, a water tower and the works, off the left side of the runway. */
  const town = (g, seed) => {
    const r = rng(seed), kinds = { 'town.a': [], 'town.b': [], 'town.c': [] }, o = new THREE.Group(); o.position.set(-215, 0, 0);
    for (let i = 0; i < 45; i++) { const row = i % 3, x = 40 - row * 42 - r() * 7, z = (Math.floor(i / 3) - 7) * 30 + r() * 8; if (Math.hypot(x - 215, z) > 395 || (row === 1 && Math.abs(z - 20) < 24) || (row === 2 && Math.abs(z + 60) < 34)) continue; kinds[['town.a', 'town.b', 'town.c'][Math.floor(r() * 3)]].push([x, z, Math.PI / 2 * (row === 1 ? 1 : 3) + r() * 0.24 - 0.12 + (r() < 0.25 ? Math.PI / 2 : 0), 1.15 + r() * 0.35, Math.floor(r() * 35)]); }
    for (const [k, spots] of Object.entries(kinds)) if (spots.length) o.add(crowd(k, spots, mats, 330, TINTS)); const big = stand('town', [['town.water', { x: -2, z: 20 }], ['town.works', { x: -46, z: -60, turn: 1.3 }]], mats, 420); o.add(big); g.add(o);
  };
  const field = (s, camp) => {
    const g = near(new THREE.Group(), s, 4200), r = rng(s.id * 31 + (camp ? 500 : 7)); g.add(runway(camp ? 'XX' : String(s.id + 1).padStart(2, '0')));
    g.add(mesh([paved(118, 210, 0.1, 78, 0), paved(60, 34, 0.11, 30, 150), paved(60, 34, 0.11, 30, -150)], apron, false));
    const [a, b, , t] = BLOCKS, at = ([x, z], more) => ({ x, z, ...more }), depot = { x: DEPOT[0] + 20, z: DEPOT[1] - 2 }, flak = { x: -60, z: 0 };
    g.add(stand(camp ? 'camp' : 'field', camp ? [['camp.hut', at(a)], ['camp.hut', at(b, { turn: Math.PI })], ['camp.tower', at(t)], ['field.depot', depot], ['field.flak', flak], ['camp.junk', { x: 62, z: 92 }], ['camp.junk', { x: 60, z: -88, turn: 2 }], ...[0, 1, 2, 3, 4, 5, 6].map((n) => ['camp.tent', { x: 148 + (n % 2) * 9, z: -92 + n * 27, turn: n * 1.7 }])]
      : [['field.hangar', at(a)], ['field.hangar', at(b)], ['field.tower', at(t)], ['field.depot', depot], ['field.flak', flak], ['field.truck', { x: 56, z: 24, turn: 2.3 }], ['field.truck', { x: 64, z: -98, turn: 0.4 }]], mats, 620));
    if (!camp) { const no = digits(String(s.id + 1)); for (const [x, z] of [a, b]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateY(-Math.PI / 2), no); m.position.set(x - 23.45, 13.6, z); g.add(m); } }
    const lamps = []; for (let z = -RUNWAY.l + 15; z < RUNWAY.l; z += 42) for (const q of [-1, 1]) { lamps.push(put(new THREE.SphereGeometry(0.42, 6, 5), q * (RUNWAY.w + 2), 0.7, z)); } g.add(mesh(lamps, lampM, false));
    const flag = camp ? '#8f2a1f' : ['#e0602f', '#3d6d8c', '#d6a73d', '#6a8a4a', '#8c4a6d', '#4a8c80', '#c9bda0', '#7a5a9c'][s.id]; g.add(mesh([tube(0.2, 0.25, 16, 6, 44, 8, 96)], iron), mesh([box(7, 4, 0.12, 47.7, 13.6, 96)], std({ color: flag, side: THREE.DoubleSide })));
    if (!camp) { const old = ['navy', 'olive', 'forest', 'bone']; for (let n = 0; n < 2; n++) { const p = buildPlane({ ...STARTER, wings: ['crank', 'decker', 'plank', 'scythe'][(s.id + n) % 4], tail: ['fork', 'rudder', 'vee'][(s.id + n) % 3] }, old[(s.id + n * 2) % 4], 200 + s.id * 11 + n); p.group.position.set(-52 - n * 19, 2.34, 92 + n * 7); p.group.rotation.y = -1.9 - n * 0.3; g.add(p.group); close.push([p.group, g]); } town(g, s.id + 60); }
    scene.add(g); groups.push(g); homes[(camp ? 'camp' : 'base') + s.id] = g;
  };
  for (const s of BASES) field(s, false); for (const s of CAMPS) field(s, true);

  for (const s of WRECKS) {
    const g = near(new THREE.Group(), s, 2600), r = rng(s.id + 900), some = () => FINDS[Math.floor(r() * FINDS.length)], fit = { ...STARTER }; for (let n = 0; n < 3; n++) { const id = some(); fit[PARTS[id].slot] = id; }
    const p = buildPlane(fit, ['bone', 'rust', 'sand', 'navy'][s.id % 4], 400 + s.id * 17); p.group.position.set(0, -0.3, 0); p.group.rotation.set(0.28, r() * 6, 0.35); p.wheels.visible = false; g.add(p.group);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(17, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: texture(canvas(128, 128, (c) => { const k = c.createRadialGradient(64, 64, 5, 64, 64, 64); k.addColorStop(0, 'rgba(28,20,14,.85)'); k.addColorStop(1, 'rgba(40,28,18,0)'); c.fillStyle = k; c.fillRect(0, 0, 128, 128); })) })); scorch.position.y = 0.15; g.add(scorch);
    g.add(stand('wreck', [['wreck.bits']], mats, 260)); scene.add(g); groups.push(g);
  }

  // The Meridian: two long gas hulls with a flight deck hung between them
  { const g = near(new THREE.Group(), PORT, 9000); g.add(stand('ship', [['ship.hull', { x: 78, y: -14 }], ['ship.hull', { x: -78, y: -14, flip: true }], ['ship.deck']], mats, 720));
    for (const s of [-1, 1]) for (const z of [-92, 38]) { const o = stand('shipprop', [['ship.prop']], mats, 500); o.position.set(s * 127, -22, z - 15.4); g.add(o); spins.push([o, s]); }
    const deck = std({ map: texture(concrete(512, 2048, 64, (c, w, h) => { c.fillStyle = cream; c.globalAlpha = 0.75; for (let n = 0; n < 9; n++) c.fillRect(60 + n * 46, h - 150, 24, 110); for (let y = 120; y < h - 200; y += 90) c.fillRect(w / 2 - 5, y, 10, 50); c.lineWidth = 8; c.strokeStyle = '#d98a3a'; c.beginPath(); c.arc(w / 2, h * 0.35, 120, 0, 6.3); c.stroke(); c.strokeStyle = cream; c.strokeRect(34, 30, w - 68, h - 60); c.font = `700 130px ${FONT}`; c.textAlign = 'center'; c.fillText('MERIDIAN', w / 2, h * 0.72); c.globalAlpha = 1; }, [116, 92, 72]), { aniso: 8 }), roughness: 0.6 });
    g.add(mesh([slab(PORT.w * 2, PORT.l * 2, 0.05)], deck, false)); scene.add(g); groups.push(g); }

  // Crates coming down by parachute
  const silk = new THREE.SphereGeometry(5.2, 14, 7, 0, 6.3, 0, 1.35), silkM = std({ color: '#e3d3ac', side: THREE.DoubleSide }), cord = new THREE.LineBasicMaterial({ color: '#3a3027' });
  const makeCrate = (part) => { const g = new THREE.Group(), b = stand(part ? 'gold' : 'crate', [[part ? 'crate.gold' : 'crate']], mats, 150), c = new THREE.Mesh(silk, silkM), pts = []; c.position.y = 5.5; for (let n = 0; n < 8; n++) { const a = n / 8 * 6.28; pts.push(new THREE.Vector3(0, 1.3, 0), new THREE.Vector3(Math.cos(a) * 5, 6.6, Math.sin(a) * 5)); } g.add(b, c, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), cord)); g.scale.setScalar(1.7); g.userData.chute = [c, g.children[2]]; return g; };
  return { groups, homes, makeCrate, update(p) { for (const g of groups) g.visible = Math.hypot(g.position.x - p.x, g.position.z - p.z) < g.userData.far; for (const [o, s] of spins) o.rotation.z += s * 0.13; for (const [o, g] of close) o.visible = Math.hypot(g.position.x - p.x, g.position.z - p.z) < 1100; } };
}
