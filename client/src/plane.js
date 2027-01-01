// Puts a plane together from its five parts. The parts are modelled in Blender (tools/models) and live in planes.glb.
// The nose points along -z. Every part has a full model for close by and a light one for far away.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coat, noiseTex } from './paint.js';
import mounts from './mounts.json';
import url from './planes.glb?url';

const SIZE = 1.28, NEAR = 130;
/** Bare metal, rubber, leather. The models carry the colour in their points, and metalness and roughness in their uv. */
const works = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
works.onBeforeCompile = (s) => {
  s.uniforms.uNoise = { value: noiseTex() };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWork; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWork = uv; vAt = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec2 vWork; varying vec3 vAt;')
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat wear = texture2D(uNoise, vec2(vAt.x + vAt.z * 0.7, vAt.y + vAt.z * 0.45) * 0.55).g * 0.6 + texture2D(uNoise, vec2(vAt.z - vAt.x, vAt.y) * 1.7).b * 0.4; diffuseColor.rgb *= 0.8 + wear * 0.36; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.5, 0.36), smoothstep(0.6, 0.74, wear) * vWork.x * 0.5);')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vWork.y + (wear - 0.5) * 0.34, 0.12, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vWork.x * (1.0 - smoothstep(0.58, 0.75, wear) * 0.5);');
};
const M = {
  works, glass: new THREE.MeshStandardMaterial({ color: '#8fa9ad', roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  blur: new THREE.MeshBasicMaterial({ color: '#2b2722', transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }), rim: new THREE.MeshBasicMaterial({ color: '#d99a1c', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
};

const shapes = {}; // part -> [full, light] -> bin -> geometry
/** Fetches the models. Nothing can be built before this is done. */
export async function loadPlanes() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return; const at = o.userData.name || o.name, m = /^(.+)\.(\w+)\.(\d)$/.exec(at); if (!m) return;
    const g = new THREE.BufferGeometry(), src = o.geometry, n = src.attributes.position.count, plain = (a, k) => { const d = new Float32Array(n * k); if (!a) return d.fill(1); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) d[i * k + c] = a.getComponent(i, c); return d; };
    g.setAttribute('position', new THREE.BufferAttribute(plain(src.attributes.position, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(plain(src.attributes.normal, 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(plain(src.attributes.uv, 2), 2));
    const c = plain(src.attributes.color, 3), c8 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) c8[i * 4 + k] = Math.round(Math.min(1, c[i * 3 + k]) * 255); c8[i * 4 + 3] = 255; } g.setAttribute('color', new THREE.BufferAttribute(c8, 4, true));
    g.setIndex(src.index); g.applyMatrix4(o.matrixWorld); ((shapes[m[1]] ||= [{}, {}])[+m[3]])[m[2]] = g;
  });
}

/** Height and front edge of the wing at a distance from the middle. */
const wingAt = (id, x) => { const s = mounts.wings[id]; for (let i = 1; i < s.length; i++) if (s[i][0] >= x) { const a = s[i - 1], b = s[i], t = (x - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; } };
const POD = { quad50: { x: 2.72, z: 0.5, drop: 0.1, out: [[-0.14, -0.31, -1.9], [0.14, -0.5, -1.9], [0.14, -0.31, -1.9], [-0.14, -0.5, -1.9]] }, cannon: { x: 2.5, z: 0.75, drop: 0.12, out: [[0, -0.46, -2]] } };
const PROPS = { pigeon: [['prop.pigeon', -3.2, 1, 1.75]], kestrel: [['prop.kestrel', -4.12, 1, 1.85]], furnace: [['prop.furnace', -4.28, 1, 1.9], ['prop.furnace2', -3.86, -1, 1.9]] };
const KEY = ['hull', 'engine', 'wings', 'tail', 'guns'];

/** What goes where for a fit: [part, x, y, z, mirrored]. */
function layout(fit) {
  const list = [['hull.' + fit.hull], ['engine.' + fit.engine], ['wings.' + fit.wings], ['tail.' + fit.tail]], muzzles = [];
  const pod = POD[fit.guns]; if (!pod) { list.push(['guns.' + fit.guns]); for (const s of [-1, 1]) muzzles.push([s * 0.3, 0.93, -3.15]); }
  else for (const s of [-1, 1]) { const [y, z] = wingAt(fit.wings, pod.x); list.push(['guns.' + fit.guns, s * pod.x, y - pod.drop, z + pod.z]); for (const o of pod.out) muzzles.push([s * pod.x + o[0], y - pod.drop + o[1], z + pod.z + o[2]]); }
  return { list, muzzles: fit.guns === 'quad50' ? [0, 4, 1, 5, 2, 6, 3, 7].map((i) => muzzles[i]) : muzzles };
}
const gear = (fit) => { const [y, z] = wingAt(fit.wings, 1.95), high = y + 1.3, leg = Math.max(0.55, high / 1.02); return [-1, 1].map((s) => ({ s, y: y - 0.02, z: z + 0.62, leg, drop: -1.36 - y + 0.02 })); };

const kept = new Map(); // merged shapes by name, shared by every plane with the same parts
function merged(key, make) { let k = kept.get(key); if (!k) kept.set(key, k = { n: 0, bins: make() }); k.n++; return k.bins; }
function release(key) { const k = kept.get(key); if (k && --k.n <= 0) { Object.values(k.bins).forEach((g) => g.dispose()); kept.delete(key); } }
function gather(list, lod) {
  const bins = {}; for (const [name, x = 0, y = 0, z = 0, sy = 1, flip = false] of list) for (const [bin, g] of Object.entries(shapes[name][lod])) { const c = g.clone(); if (flip) { const ix = c.index.clone(), a = ix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } c.setIndex(ix); } c.applyMatrix4(new THREE.Matrix4().makeScale(flip ? -1 : 1, sy, 1).setPosition(x, y, z)); (bins[bin] ||= []).push(c); }
  return Object.fromEntries(Object.entries(bins).map(([b, l]) => [b, mergeGeometries(l)]));
}
const solid = (bins, skin) => { const o = new THREE.Group(); for (const [b, g] of Object.entries(bins)) { const m = new THREE.Mesh(g, skin[b] || M[b]); m.castShadow = b !== 'glass' && b !== 'glow'; m.receiveShadow = b !== 'glow'; if (b === 'glass') m.renderOrder = 1; o.add(m); } return o; };
const disc = new THREE.CircleGeometry(1, 40), rim = new THREE.RingGeometry(0.9, 1, 40);

/** Shows the full model up close, and only makes it once somebody is close. */
class Near extends THREE.LOD {
  constructor(far, near) { super(); this.make = near; this.addLevel(far, NEAR, 0.08); }
  update(cam) { if (this.make) { const e = this.matrixWorld.elements, c = cam.matrixWorld.elements; if (Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) < NEAR) { const o = this.make(); this.addLevel(o, 0); o.updateWorldMatrix(false, true); this.make = null; } } if (this.levels.length > 1) super.update(cam); else this.levels[0].object.visible = true; }
}

/** fine is for the plane you fly: sharper paint. */
export function buildPlane(fit, paint, no, fine = false) {
  const skin = coat(paint, no, fine), group = new THREE.Group(), key = KEY.map((k) => fit[k]).join(), { list, muzzles } = layout(fit), used = [], props = [];
  const two = (name, parts) => { const at = (lod) => { used.push(name + lod); return solid(merged(name + lod, () => gather(parts, lod)), skin); }; return new Near(at(1), () => at(0)); };
  group.add(two(key, list));
  for (const [name, z, way, r] of PROPS[fit.engine]) { const g = new THREE.Group(), still = two(name, [[name]]), blur = new THREE.Group(); for (const [s, m] of [[disc, M.blur], [rim, M.rim]]) { const q = new THREE.Mesh(s, m); q.scale.setScalar(r); blur.add(q); } blur.visible = false; g.position.z = z; g.add(still, blur); props.push({ g, still, blur, way }); group.add(g); }
  const wheels = new THREE.Group(), legs = gear(fit).map((l) => { const g = new THREE.Group(); g.position.set(l.s * 1.95, l.y, l.z); g.add(two(`gear${l.s}${fit.wings}`, [['gear.leg', 0, 0, 0, l.leg, l.s < 0], ['gear.wheel', 0, l.drop, 0, 1, l.s < 0]])); wheels.add(g); return g; }); group.add(wheels);
  group.scale.setScalar(SIZE);
  return { group, wheels, muzzles, spin: 0, gear: 1,
    /** power 0 to 1, whether the wheels are down */
    turn(power, down, dt) { const v = power < 0.02 ? 0 : 8 + power * 50; this.spin += v * dt; for (const p of props) { p.g.rotation.z = this.spin * p.way; p.blur.visible = v > 20; p.still.visible = v < 42; } this.gear += ((down ? 1 : 0) - this.gear) * Math.min(1, dt * 3); wheels.visible = this.gear > 0.04; for (const l of legs) l.rotation.x = (1 - this.gear) * -1.5; },
    free() { used.forEach(release); used.length = 0; } };
}
