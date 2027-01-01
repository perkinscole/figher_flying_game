// The models made in Blender (tools/models), ready to be put together. A model is a name with a few bins, one for each
// material, and comes twice: full for close by, light for far away.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noiseTex } from './paint.js';

/** Bare metal, rubber, wood. The models carry the colour in their points, and metalness and roughness in their uv. grain is how fine the dirt is. */
export function works(grain = 0.55) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), k = grain.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTex() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWork; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWork = uv; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec2 vWork; varying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat wear = texture2D(uNoise, vec2(vAt.x + vAt.z * 0.7, vAt.y + vAt.z * 0.45) * ${k}).g * 0.6 + texture2D(uNoise, vec2(vAt.z - vAt.x, vAt.y) * ${k} * 3.1).b * 0.4; diffuseColor.rgb *= 0.8 + wear * 0.36; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.5, 0.36), smoothstep(0.6, 0.74, wear) * vWork.x * 0.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vWork.y + (wear - 0.5) * 0.34, 0.12, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vWork.x * (1.0 - smoothstep(0.58, 0.75, wear) * 0.5);');
  };
  m.customProgramCacheKey = () => 'works' + k; return m;
}
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

const shapes = {}; // name -> [full, light] -> bin -> geometry
/** Fetches a file of models. Nothing in it can be used before this is done. */
export async function loadModels(url) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o.isMesh && /^(.+)\.(\w+)\.(\d)$/.exec(o.userData.name || o.name); if (!m) return;
    const g = new THREE.BufferGeometry(), src = o.geometry.attributes, n = src.position.count, plain = (a, k) => { const d = new Float32Array(n * k); if (!a) return d.fill(1); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) d[i * k + c] = a.getComponent(i, c); return d; };
    g.setAttribute('position', new THREE.BufferAttribute(plain(src.position, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(plain(src.normal, 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(plain(src.uv, 2), 2));
    const c = plain(src.color, 3), c8 = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c8[i * 4 + k] = Math.round(Math.min(1, c[i * 3 + k]) * 255); g.setAttribute('color', new THREE.BufferAttribute(c8, 4, true));
    g.setIndex(o.geometry.index); g.applyMatrix4(o.matrixWorld); ((shapes[m[1]] ||= [{}, {}])[+m[3]])[m[2]] = g;
  });
}
export const shape = (name, lod) => shapes[name][lod];

const X = new THREE.Matrix4(), turned = new THREE.Matrix4();
/** Melts models into one geometry for each material. Each is [name, { x, y, z, turn, tall, flip }]; flip mirrors left and right. */
export function gather(list, lod) {
  const bins = {}; for (const [name, { x = 0, y = 0, z = 0, turn = 0, tall = 1, flip } = {}] of list) for (const [bin, g] of Object.entries(shapes[name][lod])) {
    const c = g.clone(); if (flip) { const ix = c.index.clone(), a = ix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } c.setIndex(ix); }
    c.applyMatrix4(X.makeRotationY(turn).multiply(turned.makeScale(flip ? -1 : 1, tall, 1)).setPosition(x, y, z)); (bins[bin] ||= []).push(c); }
  return Object.fromEntries(Object.entries(bins).map(([b, l]) => [b, mergeGeometries(l)]));
}
const kept = new Map(); // melted shapes by name, shared by everything made of the same models
export function merged(key, make) { let k = kept.get(key); if (!k) kept.set(key, k = { n: 0, bins: make() }); k.n++; return k.bins; }
export function release(key) { const k = kept.get(key); if (k && --k.n <= 0) { Object.values(k.bins).forEach((g) => g.dispose()); kept.delete(key); } }
export function solid(bins, mats) { const o = new THREE.Group(); for (const [b, g] of Object.entries(bins)) { const m = new THREE.Mesh(g, mats[b]); m.castShadow = b !== 'glass' && b !== 'glow'; m.receiveShadow = b !== 'glow'; if (b === 'glass') m.renderOrder = 1; o.add(m); } return o; }

let reach = 1;
/** Phones switch to the light models sooner. Call it before anything is built. */
export const setReach = (k) => { reach = k; };
/** Shows the full model within `dist` metres, and only makes it once somebody is that close. */
export class Near extends THREE.LOD {
  constructor(far, near, dist) { super(); dist *= reach; this.make = near; this.dist = dist; this.addLevel(far, dist, 0.08); }
  update(cam) { if (this.make) { const e = this.matrixWorld.elements, c = cam.matrixWorld.elements; if (Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) < this.dist) { const o = this.make(); this.addLevel(o, 0); o.updateWorldMatrix(false, true); this.make = null; } } if (this.levels.length > 1) super.update(cam); else this.levels[0].object.visible = true; }
}
/** Models that stand together for good. */
export const stand = (key, list, mats, dist) => { const at = (lod) => solid(merged(key + lod, () => gather(list, lod)), mats); return new Near(at(1), () => at(0), dist); };
/** The same model many times: spots are [x, z, turn, size, tint]. */
export function crowd(name, spots, mats, dist, tints = {}) {
  const at = (lod) => { const o = new THREE.Group(), q = new THREE.Object3D(), c = new THREE.Color(); for (const [bin, g] of Object.entries(shapes[name][lod])) { const m = new THREE.InstancedMesh(g, mats[bin], spots.length); spots.forEach(([x, z, turn, size, k], i) => { q.position.set(x, 0, z); q.rotation.y = turn; q.scale.setScalar(size); q.updateMatrix(); m.setMatrixAt(i, q.matrix); m.setColorAt(i, c.set(tints[bin]?.[k % tints[bin].length] || '#ffffff')); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); o.add(m); } return o; };
  return new Near(at(1), () => at(0), dist);
}
