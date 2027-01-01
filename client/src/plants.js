// Trees, bushes, rocks and grass. Close to you a tree is made of sprays of leaves; further off a simple crown stands in for it.
import * as THREE from 'three';
import { BASES, CAMPS, WRECKS, height, desert, toLocal, ground } from '../../shared/world.js';
import { hash2, noise, smooth, clamp, lerp, rng } from '../../shared/math.js';
import { noiseTex } from './paint.js';
import { leafSheet, earthTex, field } from './nature.js';
import { shared, translucent, SUN } from './look.js';
import { SIZE } from './land.js';

const SPOTS = [...BASES, ...CAMPS, ...WRECKS], OAK = 0, POPLAR = 1, FIR = 2, THORN = 3, SCRUB = 4, DEAD = 5, BUSH = 6, ROCK = 7, SLAB = 8;

/* ---- building the shapes ---- */
/** Everything a plant is built from, in one list: place, outward direction, where on the sheet, and [light, leaf or wood]. */
function builder(seed) {
  const P = [], N = [], T = [], L = [], r = rng(seed), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const corner = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  return { r,
    /** A flat spray of leaves at p. heart: the middle of its clump, leaves face away from there. */
    spray(p, s, heart, sheet, turn, dim = 1) { if (turn) q.setFromEuler(e.set(...turn)); else q.setFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28)); const o = [p[0] - heart[0], p[1] - heart[1], p[2] - heart[2]], l = Math.hypot(...o) || 1, lit = (0.40 + 0.60 * smooth(-0.55, 0.75, o[1] / l)) * dim; for (const [a, b] of corner) { v.set(a * s, b * s, 0).applyQuaternion(q); P.push(p[0] + v.x, p[1] + v.y, p[2] + v.z); N.push(o[0] / l, o[1] / l + 0.25, o[2] / l); T.push((sheet % 2) * 0.5 + 0.25 + a * 0.47, (sheet > 1 ? 0.5 : 0) + 0.25 - b * 0.47); L.push(lit, 1); } },
    /** A dark lump inside the crown, so that you don't look straight through it. */
    core(p, s, flat = 1, lit = 0.46) { const g = new THREE.IcosahedronGeometry(s, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = 0.82 + 0.3 * hash2(Math.round(a.getX(i) * 50) + seed, Math.round(a.getY(i) * 50 + a.getZ(i) * 170)), x = a.getX(i) * k, y = a.getY(i) * k * flat, z = a.getZ(i) * k; P.push(p[0] + x, p[1] + y, p[2] + z); N.push(x / s, y / s + 0.2, z / s); T.push(0.25 + (i % 3) * 0.01, 0.25 + (i % 2) * 0.01); L.push(lit * (0.7 + 0.6 * smooth(-s, s, y)), 1); } },
    limb(a, b, ra, rb, n = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), up = Math.abs(d.y) > len * 0.9 ? [1, 0, 0] : [0, 1, 0], u = new THREE.Vector3(...up).cross(d).normalize(), w = d.clone().cross(u).normalize(); const pt = (i, k) => { const t = i / n * 6.2832, c = Math.cos(t), s = Math.sin(t), R = k ? rb : ra, o = k ? b : a, nn = [u.x * c + w.x * s, u.y * c + w.y * s, u.z * c + w.z * s]; return [[o[0] + nn[0] * R, o[1] + nn[1] * R, o[2] + nn[2] * R], nn, [0.54 + i / n * 0.42, 0.54 + (k ? 0.42 : 0)], k ? 0.75 : 1]; }; for (let i = 0; i < n; i++) for (const [x, k] of [[i, 0], [i, 1], [i + 1, 0], [i + 1, 0], [i, 1], [i + 1, 1]]) { const [p, m, t, l] = pt(x, k); P.push(...p); N.push(...m); T.push(...t); L.push(l, 0); } },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('leaf', new THREE.Float32BufferAttribute(L, 2)); return g; } };
}
/** Sprays spread over a clump, each a bit off the surface. */
function clump(b, [x, y, z, s, flat = 1], n, size, sheet = 0) { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, h = 1 - 2 * t, a = i * 2.39996 + b.r(), w = Math.sqrt(1 - h * h), k = s * (0.72 + b.r() * 0.34); b.spray([x + Math.cos(a) * w * k, y + h * k * flat, z + Math.sin(a) * w * k], size * (0.8 + b.r() * 0.45), [x, y - s * 0.2, z], sheet); } }
/** rich: how many sprays, 1 on a computer. Fewer sprays are bigger. */
function shapes(rich) {
  const many = (n) => Math.max(5, Math.round(n * rich)), big = (s) => s * rich ** -0.3, out = [];
  { const b = builder(3), C = [[0, 8.4, 0, 2.9], [2.9, 6.5, 0.9, 2.3], [-2.4, 6.9, -1.7, 2.4], [-0.9, 5.9, 2.7, 2.2], [1.3, 7.2, -2.5, 2.1]]; b.limb([0, -1, 0], [0.2, 3.6, 0.1], 0.5, 0.34, 7); for (const [x, y, z, s] of C) { b.limb([0.2, 3.1, 0.1], [x * 0.75, y - s * 0.3, z * 0.75], 0.24, 0.08, 4); b.core([x, y, z], s * 0.74, 0.9); clump(b, [x, y, z, s, 0.88], many(34), big(1.75)); } out[OAK] = b.done(); }
  { const b = builder(5); b.limb([0, -1, 0], [0, 4, 0], 0.34, 0.24, 6); for (let i = 0; i < 6; i++) { const y = 3.4 + i * 1.85, s = [1.25, 1.55, 1.6, 1.4, 1.1, 0.7][i], x = (b.r() - 0.5) * 0.5, z = (b.r() - 0.5) * 0.5; b.core([x, y, z], s * 0.75, 1.3); clump(b, [x, y, z, s, 1.25], many(20), big(1.45)); } out[POPLAR] = b.done(); }
  { const b = builder(7); b.limb([0, -1, 0], [0, 12, 0], 0.36, 0.06, 6); const rows = rich > 0.7 ? 11 : 8; for (let i = 0; i < rows; i++) { const t = i / (rows - 1), y = 1.9 + t * 10.2, R = 3.1 * (1 - t) ** 0.85 + 0.35, n = Math.max(4, Math.round((9 - t * 5) * (rich > 0.7 ? 1 : 0.8))); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 1.1 + b.r() * 0.3; b.spray([Math.sin(a) * R * 0.55, y - R * 0.16, Math.cos(a) * R * 0.55], R * 1.25 + 0.5, [0, y - 1.6, 0], 1, [-1.05 - b.r() * 0.25, a, 0, 'YXZ'], 0.55 + t * 0.6); } } out[FIR] = b.done(); }
  { const b = builder(9), C = [[0.4, 5.7, 0, 2.3], [-2.3, 5.1, 1.1, 1.7], [2.7, 5.2, -1.2, 1.8], [0.5, 5.2, -2.6, 1.5], [0.2, 5.0, 2.8, 1.5]]; b.limb([0, -1, 0], [0.5, 2.4, 0.2], 0.34, 0.24, 6); for (const [x, y, z, s] of C) { b.limb([0.5, 2.3, 0.2], [x, y - 0.25, z], 0.17, 0.05, 4); b.core([x, y, z], s * 0.62, 0.3, 0.3); clump(b, [x, y, z, s, 0.32], many(20), big(1.5)); } out[THORN] = b.done(); }
  { const b = builder(11); for (let i = 0; i < many(16); i++) { const a = i * 2.4, k = 0.25 + b.r() * 0.75; b.spray([Math.sin(a) * k, 0.55 + b.r() * 0.35, Math.cos(a) * k], 1.6 + b.r() * 0.5, [0, -0.5, 0], 2, [(b.r() - 0.5) * 0.7, b.r() * 6.28, (b.r() - 0.5) * 0.5], 0.95); } out[SCRUB] = b.done(); }
  { const b = builder(13), grow = (p, d, len, w, depth) => { const e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]; b.limb(p, e, w, w * 0.6, depth ? 5 : 3); if (depth < 1) return; for (let i = 0; i < 3; i++) { const a = b.r() * 6.28, s = 0.75 + b.r() * 0.4, n = [d[0] + Math.sin(a) * s, d[1] * 0.8 + 0.3, d[2] + Math.cos(a) * s], l = Math.hypot(...n); grow(i ? e : [lerp(p[0], e[0], 0.7), lerp(p[1], e[1], 0.7), lerp(p[2], e[2], 0.7)], n.map((q) => q / l), len * (0.55 + b.r() * 0.2), w * 0.55, depth - 1); } }; grow([0, -0.8, 0], [0.08, 0.99, 0.05], 3.6, 0.3, 3); out[DEAD] = b.done(); }
  { const b = builder(15), C = [[0, 0.85, 0, 1.15], [1.0, 0.6, 0.4, 0.8], [-0.8, 0.65, -0.5, 0.85]]; for (const c of C) { b.core(c, c[3] * 0.72, 0.85); clump(b, [...c, 0.85], many(20), big(1.0)); } out[BUSH] = b.done(); }
  return out;
}
/** The stand-in crowns. */
function crown(seed, parts, squash, detail, cone) {
  const P = [], N = [], C = []; let top = 0, v = new THREE.Vector3(); for (const [, y, , s] of parts) top = Math.max(top, y + s * squash);
  for (const [x, y, z, s] of parts) { const g = cone ? new THREE.ConeGeometry(s, y * 2 * squash, 6, 2).toNonIndexed() : new THREE.IcosahedronGeometry(s, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.42 * hash2(Math.round(p.getX(i) * 9) + seed, Math.round(p.getY(i) * 9 + p.getZ(i) * 31)), a = p.getX(i) * k, b = p.getY(i) * (cone ? 1 : k * squash), d = p.getZ(i) * k; P.push(a + x, b + y, d + z); v.set(a + x * 0.7, b + (cone ? s : s * 0.25), d + z * 0.7).normalize(); N.push(v.x, v.y, v.z); const l = 0.36 + 0.64 * smooth(top * 0.15, top, b + y); C.push(l, l, l); } }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g;
}
function rock(seed, sx, sy, sz, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), cuts = [], r = rng(seed); for (let i = 0; i < 9; i++) cuts.push([new THREE.Vector3(r() - 0.5, r() - 0.35, r() - 0.5).normalize(), 0.55 + r() * 0.3]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k * 0.92); } p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); } g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}

/* ---- how they are drawn ---- */
/** hand: 1 for what stands close by, -1 for its stand-in further off. They change places at uNear metres, each shrinking while the other grows. */
const SWAP = (hand) => hand > 0 ? 'float swap = 1.0 - smoothstep(uNear.x, uNear.x + uNear.y, distance(instanceMatrix[3].xyz, uCam));' : 'float swap = smoothstep(uNear.x - uNear.y * 0.6, uNear.x + uNear.y * 0.4, distance(instanceMatrix[3].xyz, uCam));';
function leafy(map, near) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.uniforms.uNear = near; sh.uniforms.uCam = shared.uCam; sh.uniforms.uTime = shared.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 leaf; uniform vec2 uNear; uniform vec3 uCam; uniform float uTime;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(vec3(0.205,0.160,0.118), vColor.rgb, leaf.y) * leaf.x;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAP(1)} float gust = sin(uTime * 1.3 + instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07); transformed.xz += leaf.y * (vec2(gust, gust * 0.6) * position.y * 0.008 + 0.035 * vec2(sin(uTime * 3.1 + position.x * 3.0 + position.y * 2.0), cos(uTime * 2.7 + position.z * 3.0))); transformed *= swap;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 leafs = texture2D(map, vMapUv); leafs.a *= 1.0 + 0.35 * clamp(length(vFogPos) / 90.0, 0.0, 1.0); diffuseColor *= vec4(leafs.rgb * 2.35, leafs.a);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => 'leafy'; return translucent(m, 0.55, '#dccf70');
}
function distant(near) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tN: { value: noiseTex() }, uNear: near, uCam: shared.uCam });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT; uniform vec2 uNear; uniform vec3 uCam;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvT = position + instanceMatrix[3].xyz; ${SWAP(-1)} transformed *= swap;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN; varying vec3 vT;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lf = texture2D(tN, vT.xy / 5.5 + vT.z / 9.0).rgb, lg = texture2D(tN, vT.zy / 14.0 + vT.x / 17.0).rgb; diffuseColor.rgb *= 0.22 + 2.6 * lf.g * lf.g + 0.55 * (lg.g - 0.35);'); };
  m.customProgramCacheKey = () => 'distant'; return translucent(m, 0.5, '#d9cf78');
}
function stony() {
  const m = new THREE.MeshLambertMaterial({ color: '#fff' });
  m.onBeforeCompile = (sh) => { sh.uniforms.tE = { value: earthTex() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 tw = instanceMatrix * vec4(position, 1.0); vT = tw.xyz; vO = normalize(mat3(instanceMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tE; varying vec3 vT; varying vec3 vO;').replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      vec3 w3 = abs(vO); w3 /= w3.x + w3.y + w3.z; vec4 sa = texture2D(tE, vT.zy / 3.1) * w3.x + texture2D(tE, vT.xz / 3.1) * w3.y + texture2D(tE, vT.xy / 3.1) * w3.z, sb = texture2D(tE, vec2(vT.x + vT.z, vT.y * 2.2) / 7.0);
      diffuseColor.rgb *= (0.45 + 0.75 * sa.g + 0.35 * sa.b) * (0.72 + 0.6 * sb.g); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.60,0.66,0.42), smoothstep(0.55, 0.7, sb.r) * smoothstep(0.1, 0.7, vO.y) * 0.7); vec3 chip = (sa.rgb - 0.5) * 0.9 * exp(-length(vFogPos) / 120.0);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(chip, 0.0)).xyz);'); }; return m;
}
/** Soft dark shapes under trees that are too far off for real shadows. They lie on the ground, stretched away from the sun. */
function shade(max) {
  const c = document.createElement('canvas'), n = 128, r = rng(3), flat = Math.hypot(SUN.x, SUN.z); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(255,255,255,.34)'; for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 38; g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 8 + r() * 11, 0, 7); g.fill(); }
  const m = new THREE.ShaderMaterial({ depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { ...shared, tS: { value: new THREE.CanvasTexture(c) }, uReach: { value: new THREE.Vector4(0, 0, 0, 40) } },
    vertexShader: `attribute vec4 at; attribute vec4 how; uniform vec3 uCam; uniform vec4 uReach; varying vec2 vU; varying float vK; varying float vD;
      void main(){ vU = position.xz*0.5 + 0.5; vec2 s = vec2(${(-SUN.x / flat).toFixed(4)},${(-SUN.z / flat).toFixed(4)}), t = vec2(-s.y, s.x); vec2 o = s*(how.y*(position.z + 0.8)) + t*(position.x*how.x); vec3 p = at.xyz + vec3(o.x, dot(o, how.zw) + 0.12, o.y); float d = distance(p, uCam);
        vec2 q = abs(at.xz - uReach.xz); vK = at.w*smoothstep(uReach.w*0.82, uReach.w*1.0, max(q.x, q.y)); vD = d; p += (uCam - p)/d*min(d*0.02, 9.0); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.0); if (vK < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'uniform sampler2D tS; uniform float uDens, uStorm; varying vec2 vU; varying float vK; varying float vD; void main(){ float k = texture2D(tS, vU).r*vK*(1.0 - uStorm)*exp(-pow(vD*uDens, 1.35)); gl_FragColor = vec4(mix(vec3(1.0), vec3(0.40,0.45,0.56), k), 1.0); }' });
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); geo.setAttribute('at', at); geo.setAttribute('how', how); geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = -2; return { mesh, at, how, reach: m.uniforms.uReach.value };
}

/* ---- where they stand ---- */
const STEP = 15; // metres between places where something may grow
//            far crown, height, width, room it needs
const KIND = { [OAK]: [0, 8, 4.6], [POPLAR]: [1, 12, 2], [FIR]: [2, 11, 2.6], [THORN]: [3, 6, 4], [SCRUB]: [4, 1, 1.2], [DEAD]: [-1, 6, 0], [BUSH]: [4, 1.4, 1.7], [ROCK]: [5, 1, 0], [SLAB]: [6, 1, 0] };
function grow(c, tracks) {
  const out = [], n = Math.floor(SIZE / STEP);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = c.x * 97 + i, gz = c.z * 97 + j, r = hash2(gx, gz), r2 = hash2(gx + 999, gz), r3 = hash2(gx, gz + 77), tone = hash2(gx, gz + 5); let x = c.wx - SIZE / 2 + (i + r) * STEP, z = c.wz - SIZE / 2 + (j + r2) * STEP;
    const wood = noise(x / 260 + 11, z / 260) + noise(x / 70, z / 70) * 0.5, dry = desert(x, z) + (tone - 0.5) * 0.2 > 0.5; let y = height(x, z); if (y < 6) continue;
    let sx = (height(x + 5, z) - y) / 5, sz = (height(x, z + 5) - y) / 5, slope = Math.hypot(sx, sz), kind = -1, size = 1, hedge = false;
    const spot = SPOTS.find((s) => Math.hypot(s.x - x, s.z - z) < s.r + 15), f = !dry && !spot && slope < 0.3 && y > 9 ? field(x, z) : null;
    if (f) { // fields stay open, hedges and a few trees stand along their edges
      if (f.edge > STEP * 0.62) continue; x += f.to[0] + (tone - 0.5) * 2; z += f.to[1] + (r3 - 0.5) * 2; y = height(x, z); hedge = true; kind = r3 < 0.13 ? OAK : r3 < 0.24 ? POPLAR : BUSH; size = kind === BUSH ? 1.15 + tone * 0.9 : 0.7 + tone * 0.4;
    } else if (slope > 0.46) { if (r3 < 0.06 && slope < 1) { kind = r < 0.5 ? ROCK : SLAB; size = 0.8 + tone ** 2 * 3; } else if (!dry && slope < 0.75 && wood > 0.15 && r3 > 0.55 && y > 70) { kind = FIR; size = 0.6 + tone * 0.5; } else continue; }
    else if (dry) { const green = 0.36 + wood * 0.34; if (r3 < green * 0.72) { kind = SCRUB; size = 0.8 + tone * 1.3; } else if (r3 < green * 0.86) { kind = THORN; size = 0.7 + tone * 0.55; } else if (r3 < green * 0.93) { kind = DEAD; size = 0.7 + tone * 0.6; } else if (r3 > 0.80 - slope * 0.25) { kind = r < 0.5 ? ROCK : SLAB; size = 0.5 + tone ** 2 * 2.6; } else continue; }
    else if (wood > 0.1) { const high = smooth(90, 190, y + noise(x / 120, z / 120) * 60); kind = r3 < high ? FIR : tone < 0.14 ? POPLAR : tone > 0.8 ? BUSH : OAK; size = kind === BUSH ? 0.9 + r * 0.8 : 0.78 + r * 0.6; }
    else if (r3 < 0.035) { kind = OAK; size = 1 + tone * 0.4; } else if (r3 < 0.13) { kind = BUSH; size = 0.7 + tone * 0.9; } else if (r3 > 0.965) { kind = tone < 0.5 ? ROCK : SLAB; size = 0.3 + r ** 3 * 1.9; } else continue;
    if (tracks.away(x, z) < (kind === BUSH || kind >= ROCK ? 7 : 9)) continue;
    if (spot) { // keep clear of what people built, and of where they land
      const l = toLocal(spot, x, z), low = kind === BUSH || kind === SCRUB || kind >= ROCK; if (spot.kind === 'wreck') { if (!low || Math.hypot(l[0], l[1]) < 45) continue; size = Math.min(size, 0.75); } else if (spot.kind === 'base') { if ((Math.abs(l[0]) < 190 || (l[0] < 0 && l[0] > -360)) && !(low && Math.abs(l[0]) > 34 && l[0] > -150 && l[0] < 60 && Math.abs(l[1]) > 125 && (r3 < 0.5 || r3 > 0.88))) continue; } else if (Math.abs(l[0]) < 200 && !(low && Math.abs(l[0]) > 40 && Math.abs(l[1]) > 180)) continue; if (low) size = Math.min(size, 1.1); }
    const K = KIND[kind], a = r * 40, tall = size * (kind >= ROCK ? 0.75 + tone * 0.6 : 0.85 + r2 * 0.35), sink = kind >= ROCK ? size * 0.28 : 0.15 + slope * 1.5; let co;
    if (kind >= ROCK) { const v = 0.75 + r2 * 0.5; co = dry ? [0.27 * v, 0.128 * v, 0.066 * v] : [0.31 * v, 0.28 * v, 0.225 * v]; }
    else if (kind === FIR) co = [0.045 + tone * 0.026, 0.074 + tone * 0.034, 0.029]; else if (kind === SCRUB) co = r2 < 0.4 ? [0.27 + tone * 0.1, 0.20 + tone * 0.05, 0.085] : [0.13 + tone * 0.07, 0.125 + tone * 0.04, 0.05]; else if (kind === THORN) co = [0.105 + tone * 0.05, 0.11 + tone * 0.04, 0.036]; else if (kind === POPLAR) co = [0.070 + tone * 0.035, 0.100 + r2 * 0.03, 0.030];
    else co = [0.046 + r2 * 0.052, 0.086 + r2 * 0.050, 0.021 + tone * 0.014];
    out.push({ kind, x, y: y - sink, z, c: Math.cos(a) * size, s: Math.sin(a) * size, h: tall, co, sx, sz, far: K[0], big: K[1] * tall, wide: K[2] * size, hedge });
    if (hedge && kind === BUSH) for (const q of [-1, 1]) { const t = out.at(-1), X = x + f.along[0] * q * 4.6, Z = z + f.along[1] * q * 4.6, k = 0.8 + hash2(gx + q * 31, gz) * 0.5; if (tracks.away(X, Z) > 7) out.push({ ...t, x: X, z: Z, y: height(X, Z) - sink, c: t.s * k, s: t.c * k, h: t.h * k, big: t.big * k, wide: t.wide * k }); }
  } return out;
}

const write = (m, k, t) => { const a = m.instanceMatrix.array, o = k * 16; a[o] = t.c; a[o + 2] = -t.s; a[o + 5] = t.h; a[o + 8] = t.s; a[o + 10] = t.c; a[o + 12] = t.x; a[o + 13] = t.y; a[o + 14] = t.z; a[o + 15] = 1; m.instanceColor.array.set(t.co, k * 3); };
const send = (m, n) => { m.count = n; for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };

export function makePlants(scene, land, quality, tracks) {
  const near = { value: new THREE.Vector2(quality.leafy, 36) }, sheet = leafSheet(), leaves = leafy(sheet, near), mass = distant(near), rocky = stony(), MAX = quality.trees, CLOSE = quality.close;
  const inst = (g, m, max) => { const q = new THREE.InstancedMesh(g, m, max); q.count = 0; q.frustumCulled = false; q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); scene.add(q); return q; };
  const cut = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sheet, alphaTest: 0.42, side: THREE.DoubleSide });
  const closeBy = shapes(quality.rich).map((g) => { const m = inst(g, leaves, CLOSE); m.castShadow = true; m.customDepthMaterial = cut; return m; });
  const D = 0, OAKS = [[0, 8.4, 0, 3], [2.9, 6.5, 0.9, 2.4], [-2.4, 6.9, -1.7, 2.5], [-0.9, 5.9, 2.7, 2.3]];
  const away = [crown(1, OAKS, 0.92, D), crown(5, [[0, 10.6, 0, 1.5], [0.1, 7.4, 0, 1.75], [0, 4.4, 0.1, 1.6]], 1.35, D), crown(7, [[0, 6.3, 0, 3.0]], 1, 0, true), crown(9, [[0.4, 5.6, 0, 2.6], [-2.2, 5.1, 1.1, 1.8], [2.7, 5.2, -1.3, 1.9]], 0.34, D), crown(11, [[0, 0.85, 0, 1.25], [0.9, 0.6, 0.4, 0.9]], 0.85, 0)].map((g, i) => inst(g, mass, i === 4 ? MAX : Math.ceil(MAX * 0.8)));
  const rocks = [rock(3, 1.2, 0.85, 1, quality.far ? 2 : 1), rock(8, 1.7, 0.6, 1.1, quality.far ? 2 : 1)].map((g) => { const m = inst(g, rocky, quality.far ? 1400 : 350); m.castShadow = m.receiveShadow = true; return m; });
  const dark = shade(MAX); scene.add(dark.mesh); const grass = quality.grass && makeGrass(scene, land, quality, tracks), d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  let at = null, here = null, wait = [];
  const cells = [...land.cells.values()], full = [];
  /** Everything up to treeFar, nearest squares first. */
  function wide(p) {
    const list = cells.filter((c) => c.trees && d2({ x: c.wx, z: c.wz }, p) < quality.treeFar).sort((a, b) => d2({ x: a.wx, z: a.wz }, p) - d2({ x: b.wx, z: b.wz }, p)), n = away.map(() => 0), k = rocks.map(() => 0); let s = 0;
    for (const c of list) { const d = d2({ x: c.wx, z: c.wz }, p); for (const t of c.trees) { if (t.far < 0) continue; if (t.far > 4) { const q = t.far - 5, m = rocks[q]; if (k[q] < m.instanceMatrix.count && (t.h > 1.4 || d < 480)) write(m, k[q]++, t); continue; } if (t.far === 4 && !t.hedge && d > 820) continue; const m = away[t.far]; if (n[t.far] >= m.instanceMatrix.count) continue; write(m, n[t.far]++, t); if (s < MAX && (t.far < 4 || d < 620)) { const o = s++ * 4; dark.at.array.set([t.x, t.y + 0.3, t.z, 0.92], o); dark.how.array.set([t.wide, t.wide * 0.55 + t.big * 0.72, t.sx, t.sz], o); } } }
    away.forEach((m, i) => send(m, n[i])); rocks.forEach((m, i) => send(m, k[i])); dark.mesh.geometry.instanceCount = s; for (const a of [dark.at, dark.how]) { a.clearUpdateRanges(); a.addUpdateRange(0, s * 4); a.needsUpdate = true; }
  }
  /** The ones drawn leaf by leaf. */
  function tight(p) { const R = near.value.x + near.value.y + 45, n = closeBy.map(() => 0); full.length = 0; for (const c of cells) if (c.trees && Math.max(Math.abs(c.wx - p.x), Math.abs(c.wz - p.z)) < SIZE / 2 + R) for (const t of c.trees) if (t.kind < ROCK) { const d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z); if (d < R) full.push([d, t]); } full.sort((a, b) => a[0] - b[0]); for (const [, t] of full) if (n[t.kind] < CLOSE) write(closeBy[t.kind], n[t.kind]++, t); closeBy.forEach((m, i) => send(m, n[i])); }
  return { /** What the sea need not mirror. */ meshes: [dark.mesh, ...rocks, ...(grass ? [grass.mesh] : []), ...(quality.far ? [] : [...closeBy, ...away])], grass, near,
    /** over: how high the camera is above the ground. lit and reach: where the real shadows are. */
    update(p, over, lit, reach) {
      shared.uCam.value.copy(p); dark.reach.set(lit.x, lit.y, lit.z, reach); grass?.update(p, over);
      if (wait.length) { const t = performance.now(); while (wait.length && performance.now() - t < 2.5) { const c = wait.pop(); c.trees ||= grow(c, tracks); } if (!wait.length) { wide(at); tight(p); here = p.clone(); } return true; }
      if (!at || d2(p, at) > 200) { at = p.clone(); wait = cells.filter((c) => !c.trees && d2({ x: c.wx, z: c.wz }, p) < quality.treeFar).sort((a, b) => d2({ x: b.wx, z: b.wz }, p) - d2({ x: a.wx, z: a.wz }, p)); if (!wait.length) { wide(p); } return true; }
      if (!here || here.distanceTo(p) > 40) { tight(p); here = p.clone(); } return false; },
    /** For devices that fall behind: fewer leafy trees and less grass. */
    ease() { near.value.x *= 0.65; grass?.thin(0.5); here = null; } };
}

/* ---- grass ---- */
function makeGrass(scene, land, quality, tracks) {
  const TILE = SIZE / land.fine * 2, K = quality.grassTiles, W = K * 2 + 1, EACH = Math.floor(quality.grass / (W * W)), MAX = EACH * W * W, blades = quality.far ? 11 : 9, r = rng(31), P = [], T = [];
  for (let i = 0; i < blades; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.5, h = 0.4 + r() * 0.65, w = 0.02 + r() * 0.018, lean = 0.1 + r() * 0.36, x = Math.cos(a) * d, z = Math.sin(a) * d, s = a + 1.57 + (r() - 0.5); P.push(x - Math.cos(s) * w, 0, z - Math.sin(s) * w, x + Math.cos(s) * w, 0, z + Math.sin(s) * w, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean); T.push(-1, 1, 0); }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute('side', new THREE.Float32BufferAttribute(T, 1)); const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); geo.setAttribute('at', at); geo.setAttribute('tint', tint); geo.instanceCount = MAX;
  const reach = { value: TILE * K }, thin = { value: 1 }, m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uCam: shared.uCam, uTime: shared.uTime, uWind: shared.uWind, uReach: reach, uKeep: thin });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at, tint; attribute float side; uniform vec3 uCam, uWind; uniform float uTime, uReach, uKeep; varying vec3 vC;').replace('#include <begin_vertex>', /* glsl */`
      float rnd = fract(at.w * 7.31), d = distance(at.xyz, uCam), k = tint.w * (1.0 - smoothstep(0.55, 1.0, d / uReach + rnd * 0.35)) * step(rnd, uKeep), c = cos(at.w), s = sin(at.w), tip = position.y;
      vec2 q = mat2(c, s, -s, c) * position.xz;
      vec3 transformed = vec3(q.x, position.y * (0.8 + rnd * 0.5), q.y); vec3 eye = normalize(uCam - at.xyz); transformed.xz += vec2(-eye.z, eye.x) * side * d * 0.0011; // never thinner than a pixel or so
      float gust = sin(uTime * 1.7 + at.x * 0.13 + at.z * 0.09) * 0.5 + 0.5; transformed.xz += normalize(uWind.xz + 0.01) * tip * tip * (0.08 + 0.34 * gust + 0.05 * sin(uTime * 7.0 + at.w * 3.0));
      transformed = transformed * k + at.xyz; vC = tint.rgb * mix(0.42, 1.28, tip);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  translucent(m, 0.5, '#f0e08a'); const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false; scene.add(mesh);
  const slots = new Int32Array(W * W * 2).fill(1 << 30), H = new Float32Array(9), G = TILE / 2, N0 = -6400;
  function sow(slot, tx, tz) {
    const x0 = N0 + tx * TILE, z0 = N0 + tz * TILE; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) H[j * 3 + i] = height(x0 + i * G, z0 + j * G);
    const cx = x0 + G, cz = z0 + G, spot = SPOTS.find((s) => Math.hypot(s.x - cx, s.z - cz) < s.r + TILE), dry = desert(cx, cz), rr = rng(tx * 7919 + tz * 104729), steep = Math.max(...H) - Math.min(...H) > TILE * 0.75;
    for (let i = 0; i < EACH; i++) {
      const o = (slot * EACH + i) * 4, u = rr(), v = rr(), pick = rr(), c = rr(); let x = x0 + u * TILE, z = z0 + v * TILE, big = 0; const a = Math.min(1, Math.floor(u * 2)), b = Math.min(1, Math.floor(v * 2)), f = u * 2 - a, g = v * 2 - b, h00 = H[b * 3 + a], h10 = H[b * 3 + a + 1], h01 = H[b * 3 + 3 + a], h11 = H[b * 3 + 4 + a];
      const y = f + g < 1 ? h00 + (h10 - h00) * f + (h01 - h00) * g : h11 + (h01 - h11) * (1 - f) + (h10 - h11) * (1 - g); // on the drawn triangle, not on the smooth hill
      const wild = noise(x / 19, z / 19) * 0.6 + noise(x / 6, z / 6) * 0.5, fine = pick < (dry > 0.5 ? 0.16 + 0.3 * smooth(0.15, 0.6, wild) : 0.62 + wild * 0.9);
      if (fine && !steep && y > 7 && tracks.away(x, z) > 4.5 + c * 1.5 && !(spot && ground(x, y, z).road)) big = (dry > 0.5 ? 0.55 : 0.62) + c * 0.5 + Math.max(0, wild) * 0.45;
      let r0, g0, b0; if (dry > 0.5) { const k = c; r0 = 0.30 + k * 0.16; g0 = 0.225 + k * 0.11; b0 = 0.085 + k * 0.06; } else { const k = clamp(0.5 + noise(x / 45, z / 45) * 0.9 + (c - 0.5) * 0.7, 0, 1); r0 = lerp(0.105, 0.36, k); g0 = lerp(0.145, 0.315, k); b0 = lerp(0.038, 0.125, k); if (big && !spot) { const q = field(x, z); if (q && q.edge > 5) { if (q.crop < 0.3) { big = 1.15 + c * 0.25; r0 = 0.46; g0 = 0.345; b0 = 0.115; } else if (q.crop < 0.55) { r0 = 0.17; g0 = 0.215; b0 = 0.055; big *= 0.9; } else if (q.crop < 0.8) big = 0; else { r0 = 0.10; g0 = 0.165; b0 = 0.038; big *= 0.75; } } } }
      if (spot) big *= 0.85; at.array[o] = x; at.array[o + 1] = y - 0.03; at.array[o + 2] = z; at.array[o + 3] = pick * 97; tint.array[o] = r0; tint.array[o + 1] = g0; tint.array[o + 2] = b0; tint.array[o + 3] = big;
    } for (const q of [at, tint]) { q.addUpdateRange(slot * EACH * 4, EACH * 4); q.needsUpdate = true; }
  }
  return { mesh, thin(k) { thin.value *= k; },
    update(p, over) {
      mesh.visible = over < reach.value * 0.9 && p.y > 0; if (!mesh.visible) return;
      const px = Math.floor((p.x - N0) / TILE), pz = Math.floor((p.z - N0) / TILE); let left = quality.far ? 8 : 4; for (let ring = 0; ring <= K && left; ring++) for (let j = -ring; j <= ring && left; j++) for (let i = -ring; i <= ring && left; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const tx = px + i, tz = pz + j, s = ((tz % W) + W) % W * W + ((tx % W) + W) % W; if (slots[s * 2] === tx && slots[s * 2 + 1] === tz) continue; slots[s * 2] = tx; slots[s * 2 + 1] = tz; sow(s, tx, tz); left--; } } };
}
