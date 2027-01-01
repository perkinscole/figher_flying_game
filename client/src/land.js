// The ground, the sea and the trees. The ground comes in squares that get finer as you come near.
import * as THREE from 'three';
import { WORLD, BASES, CAMPS, WRECKS, height, desert, toLocal } from '../../shared/world.js';
import { hash2, noise, smooth, clamp } from '../../shared/math.js';
import { noiseTex } from './paint.js';
import { shared, FOG, translucent } from './look.js';

const SIZE = 400, N = WORLD * 2 / SIZE, SPOTS = [...BASES, ...CAMPS, ...WRECKS];

/** The whole island as a small picture of heights: for the sea's edge and for the map. */
export function survey(n = 384) {
  const h = new Float32Array(n * n), step = WORLD * 2 / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = height(-WORLD + (x + 0.5) * step, -WORLD + (y + 0.5) * step);
  return { n, h };
}

const indexes = {};
function indexFor(s) {
  if (indexes[s]) return indexes[s]; const ix = [], w = s + 3; // one ring more than the square: the skirt
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  return indexes[s] = new THREE.BufferAttribute(new Uint16Array(ix), 1);
}
function patch(cx, cz, s) {
  const w = s + 3, d = SIZE / s, x0 = cx * SIZE - WORLD, z0 = cz * SIZE - WORLD, hs = new Float32Array((w + 2) * (w + 2));
  const H = (i, j) => hs[(j + 1) * (w + 2) + i + 1]; let low = 1e9;
  for (let j = -1; j <= w; j++) for (let i = -1; i <= w; i++) hs[(j + 1) * (w + 2) + i + 1] = height(x0 + (i - 1) * d, z0 + (j - 1) * d);
  const pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), dry = new Float32Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, edge = i === 0 || j === 0 || i === w - 1 || j === w - 1, ci = clamp(i, 1, w - 2), cj = clamp(j, 1, w - 2), y = H(ci, cj);
    pos[o * 3] = x0 + (ci - 1) * d; pos[o * 3 + 1] = edge ? y - d * 1.6 : y; pos[o * 3 + 2] = z0 + (cj - 1) * d;
    const nx = H(ci - 1, cj) - H(ci + 1, cj), nz = H(ci, cj - 1) - H(ci, cj + 1), l = Math.hypot(nx, 2 * d, nz); nor[o * 3] = nx / l; nor[o * 3 + 1] = 2 * d / l; nor[o * 3 + 2] = nz / l;
    dry[o] = desert(pos[o * 3], pos[o * 3 + 2]); low = Math.min(low, y);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('dry', new THREE.BufferAttribute(dry, 1)); g.setIndex(indexFor(s)); g.computeBoundingSphere(); return g;
}

export const groundMaterial = () => {
  const m = new THREE.MeshLambertMaterial({ color: '#fff' });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tN = { value: noiseTex() }; for (const k of ['uSand', 'uWind', 'uTime']) sh.uniforms[k] = shared[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float dry; varying float vDry; varying vec3 vW; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDry = dry; vW = position; vUp = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN; uniform vec4 uSand; uniform vec3 uWind; uniform float uTime; varying float vDry; varying vec3 vW; varying vec3 vUp;')
      .replace('#include <color_fragment>', /* glsl */`
        vec3 n1 = texture2D(tN, vW.xz / 23.0).rgb, n2 = texture2D(tN, vW.xz / 190.0 + 0.3).rgb, n3 = texture2D(tN, vW.xz / 1300.0).rgb, n0 = texture2D(tN, vW.xz / 4.3).rgb;
        float near = exp(-length(vFogPos) / 260.0), fine = mix(0.5, n0.g * 0.6 + n0.b * 0.4, near);
        float tilt = 1.0 - normalize(vUp).y + (n1.g - 0.5) * 0.10 + (n2.r - 0.5) * 0.12;
        // Green side: pasture in patches, fields where it is flat
        vec3 grass = mix(vec3(0.066,0.082,0.024), vec3(0.185,0.170,0.060), smoothstep(0.3,0.72, n2.r * 0.6 + n3.r * 0.4)); grass = mix(grass, vec3(0.043,0.058,0.018), smoothstep(0.5,0.75,n1.r) * 0.55);
        vec2 f = mat2(0.94,-0.34,0.34,0.94) * vW.xz / vec2(210.0, 150.0); vec2 fi = floor(f), ff = fract(f); float fh = fract(sin(dot(fi, vec2(12.99,78.23))) * 43758.5);
        float hedge = smoothstep(0.035, 0.015, min(min(ff.x, 1.0 - ff.x) * 1.3, min(ff.y, 1.0 - ff.y)));
        vec3 crop = fh < 0.3 ? vec3(0.36,0.27,0.085) : fh < 0.55 ? vec3(0.17,0.19,0.055) : fh < 0.8 ? vec3(0.25,0.165,0.085) : vec3(0.11,0.16,0.045); crop *= 0.74; crop *= 0.93 + 0.14 * sin((fh > 0.5 ? vW.x : vW.z) * 0.9) * near;
        float farm = smoothstep(0.5, 0.58, n3.g) * smoothstep(0.1, 0.05, tilt) * step(9.0, vW.y); grass = mix(grass, mix(crop, vec3(0.045,0.065,0.02), hedge), farm * 0.85);
        vec3 crag = mix(vec3(0.20,0.155,0.11), vec3(0.37,0.31,0.235), smoothstep(0.3,0.7, n1.g * 0.5 + n2.g * 0.5));
        vec3 green = mix(grass, crag, smoothstep(0.17, 0.30, tilt));
        // Desert: red ground, dark scrub, banded rock
        vec3 dust = mix(vec3(0.38,0.185,0.085), vec3(0.50,0.29,0.145), smoothstep(0.3,0.7,n2.r * 0.5 + n3.g * 0.5)); dust = mix(dust, vec3(0.20,0.105,0.055), smoothstep(0.56,0.72,n1.g) * 0.6); dust = mix(dust, vec3(0.13,0.11,0.05), smoothstep(0.60,0.68,n1.b*0.4+n1.r*0.6) * 0.5);
        float band = sin(vW.y * 0.21 + n2.r * 7.0) * 0.5 + 0.5; vec3 cliff = mix(vec3(0.30,0.13,0.065), vec3(0.52,0.31,0.17), band * 0.38 + n1.g * 0.6);
        vec3 red = mix(dust, cliff, smoothstep(0.10, 0.24, tilt));
        vec3 g = mix(green, red, smoothstep(0.35, 0.65, vDry + (n2.r - 0.5) * 0.5));
        g = mix(vec3(0.50,0.40,0.26), g, smoothstep(2.5, 9.0, vW.y + (n1.r - 0.5) * 6.0)); // beach
        g *= (0.40 + 1.20 * fine) * (0.86 + 0.28 * n2.g);
        // Sand snaking over the ground in front of a storm and under it
        float gale = smoothstep(uSand.z * 1.45, uSand.z * 0.8, length(vW.xz - uSand.xy)) * uSand.w; if (gale > 0.01) { vec2 w = vW.xz - uWind.xz * uTime * 1.3; float a = texture2D(tN, w / vec2(36.0, 330.0) + n2.r * 0.25).r, b = texture2D(tN, w / vec2(13.0, 120.0) + 0.4).g; g = mix(g, vec3(0.62,0.40,0.22), smoothstep(0.50, 0.78, a * 0.62 + b * 0.42) * gale * 0.85); }
        diffuseColor.rgb = g;`);
  };
  return m;
};

export function makeLand(scene, quality) {
  const mat = groundMaterial(), cells = new Map(), queue = [], group = new THREE.Group(); scene.add(group); group.matrixAutoUpdate = false;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const wx = (x + 0.5) * SIZE - WORLD, wz = (z + 0.5) * SIZE - WORLD; if (Math.hypot(wx, wz) > 6300) continue; cells.set(z * N + x, { x, z, wx, wz, lod: 0, mesh: null, trees: null }); }
  const bands = quality.far ? [700, 2000] : [500, 1500], segs = quality.far ? [32, 16, 8] : [26, 13, 7];
  const build = (c, s) => { const g = patch(c.x, c.z, s); if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = g; } else { c.mesh = new THREE.Mesh(g, mat); c.mesh.receiveShadow = true; c.mesh.matrixAutoUpdate = false; group.add(c.mesh); } c.lod = s; };
  for (const c of cells.values()) build(c, segs[2]);
  return { cells,
    update(p, budget) {
      if (!queue.length) for (const c of cells.values()) { const d = Math.max(Math.abs(c.wx - p.x), Math.abs(c.wz - p.z)) - SIZE / 2, s = segs[d < bands[0] ? 0 : d < bands[1] ? 1 : 2]; if (s > c.lod || (s < c.lod && d > bands[s === segs[2] ? 1 : 0] + 250)) queue.push([d, c, s]); }
      queue.sort((a, b) => b[0] - a[0]); const t = performance.now(); while (queue.length && performance.now() - t < budget) { const [, c, s] = queue.pop(); build(c, s); }
      return queue.length;
    } };
}

export function makeSea(scene, map) {
  const px = new Uint8Array(map.n * map.n); for (let i = 0; i < px.length; i++) px[i] = clamp((map.h[i] + 60) * 3.2, 0, 255);
  const tH = new THREE.DataTexture(px, map.n, map.n, THREE.RedFormat); tH.magFilter = tH.minFilter = THREE.LinearFilter; tH.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ uniforms: { ...shared, tN: { value: noiseTex() }, tH: { value: tH }, tMirror: { value: null }, uMirror: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } },
    vertexShader: 'varying vec3 w; varying vec4 mir; uniform mat4 uMirror; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; mir = uMirror * p; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; varying vec4 mir; uniform vec3 uFog,uSun; uniform float uDens,uStorm,uTime,uMirrorOn; uniform sampler2D tN,tH,tMirror; ${FOG}
      float wave(vec2 p){ return texture2D(tN, p/61.0 + uTime*vec2(0.011,0.017)).r*1.5 + texture2D(tN, p/23.0 - uTime*vec2(0.027,0.010)).g*0.55 + texture2D(tN, p/170.0 + uTime*vec2(-0.004,0.006)).r*2.6; }
      void main(){ vec3 v = w - cameraPosition; float d = length(v); v /= d;
        float e = 0.55 + d*0.004, h = wave(w.xz), calm = exp(-d/1500.0); vec2 s = vec2(wave(w.xz + vec2(e,0.0)) - h, wave(w.xz + vec2(0.0,e)) - h)/e; vec2 fine = texture2D(tN, w.xz/7.3 + uTime*vec2(0.05,-0.04)).gb - 0.5; s = s*(1.0 + uStorm)*mix(0.55, 1.0, calm) + fine*0.16*exp(-d/260.0); vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        vec2 c = texture2D(tN, w.xz/410.0 + uTime*0.002).rg - 0.5; float deep = texture2D(tH, w.xz/${(WORLD * 2).toFixed(1)} + 0.5).r, shore = smoothstep(0.35, 0.74, deep), crest = smoothstep(2.35, 3.15, h);
        vec3 col = mix(vec3(0.030,0.150,0.265), vec3(0.16,0.46,0.47), shore*shore); col *= 0.94 + 0.5*c.x; col = mix(col, uFog*0.42, uStorm*0.8);
        // Light that went into the wave and comes out again: strongest on crests, looking towards the sun
        float back = pow(max(dot(normalize(v.xz), normalize(uSun.xz)), 0.0), 2.5); col += vec3(0.05,0.30,0.27)*(crest*(0.30 + 0.9*back) + back*0.10*max(1.0-abs(v.y)*1.5,0.0))*(1.0-uStorm*0.8)*mix(0.5,1.0,calm);
        float fr = 0.025 + 0.975*pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0); fr = min(fr, 0.80); vec3 r = reflect(v, n); r.y = abs(r.y); vec3 sky = mix(uFog, vec3(0.31,0.56,0.71), smoothstep(0.0,0.5,r.y)*(1.0-uStorm));
        if (uMirrorOn > 0.5) { vec2 u = mir.xy/mir.w, o = vec2(n.x*0.5, abs(n.z)*0.35 + n.x*0.2)*mix(0.9, 0.35, calm)*(0.25+calm*0.35); vec3 a = texture2D(tMirror, clamp(u + o*0.5, 0.002, 0.998)).rgb + texture2D(tMirror, clamp(u + o + vec2(0.0,0.012), 0.002, 0.998)).rgb + texture2D(tMirror, clamp(u + o*0.2 - vec2(0.0,0.010), 0.002, 0.998)).rgb; sky = a/3.0; }
        col = mix(col, sky, fr); float g = max(dot(r, uSun), 0.0); col += vec3(1.0,0.84,0.60)*(pow(g, 420.0)*1.6 + pow(g, 40.0)*0.20)*(1.0-uStorm);
        float foam = smoothstep(0.700, 0.75, deep + (fine.x+c.y)*0.035 + (h-2.3)*0.02 + sin(uTime*0.7 + deep*160.0)*0.007)*(0.55+fine.y*1.2); foam = max(foam, smoothstep(0.80,1.15,crest + fine.x*0.9 - 0.25 + uStorm*0.3)*calm*(0.35+uStorm*0.6)); col = mix(col, vec3(0.88,0.92,0.88)*(1.0-uStorm*0.4), clamp(foam,0.0,1.0)*0.75); col = mix(col, vec3(0.66,0.56,0.41)*(1.0-uStorm*0.4), smoothstep(0.748, 0.765, deep)); // wet sand
        gl_FragColor = vec4(haze(col, v, d, uFog, uDens, uStorm), 1.0); }` });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), m); sea.frustumCulled = false; scene.add(sea); return sea;
}

/* ---- trees ---- */
function crown(seed, parts, squash, detail) {
  const all = []; for (const [x, y, z, s] of parts) { const g = new THREE.IcosahedronGeometry(s, detail), p = g.attributes.position, c = new Float32Array(p.count * 3), n = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.42 * hash2(Math.round(p.getX(i) * 9) + seed, Math.round(p.getY(i) * 9 + p.getZ(i) * 31)); const a = p.getX(i) * k, b = p.getY(i) * k * squash, d = p.getZ(i) * k; p.setXYZ(i, a + x, b + y, d + z); const v = new THREE.Vector3(a + x * 0.7, b + (y - 4) * 0.5 + s * 0.25, d + z * 0.7).normalize(); n.set([v.x, v.y, v.z], i * 3); const sh = 0.42 + 0.58 * smooth(1, 10.5, b + y); c.set([sh, sh, sh], i * 3); }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); all.push(g); }
  if (seed !== 9) { const t = new THREE.CylinderGeometry(0.28, 0.5, 5, 5).translate(0, 1.6, 0).toNonIndexed(); t.deleteAttribute('uv'); const tc = new Float32Array(t.attributes.position.count * 3).fill(0.28); t.setAttribute('color', new THREE.BufferAttribute(tc, 3)); all.push(t); }
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(all.reduce((s, q) => s + q.attributes[k].array.length, 0)); let o = 0; for (const q of all) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return g;
}
export function makeTrees(scene, land, quality) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => { sh.uniforms.tN = { value: noiseTex() }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = position + instanceMatrix[3].xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN; varying vec3 vT;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lf = texture2D(tN, vT.xy/5.5 + vT.z/9.0).rgb; diffuseColor.rgb *= 0.45 + 1.15*lf.g*lf.g*1.7;'); };
  translucent(mat, 0.5, '#d9cf78'); // leaves let the sun through
  const MAX = quality.trees, kinds = [1, 0].flatMap((d) => [crown(1, [[0, 7.6, 0, 3.4], [2.5, 5.9, 0.8, 2.7], [-1.9, 6.2, -1.6, 2.8], [-0.6, 5.4, 2.2, 2.6]].slice(0, d ? 4 : 3), 0.9, d), crown(5, [[0, 9, 0, 2.5], [0.6, 5.8, 0.5, 3.1], [-0.8, 7, -0.5, 2.6]].slice(0, d ? 3 : 2), 1.2, d), crown(9, [[0, 1.2, 0, 1.9], [1.5, 0.8, 0.5, 1.2]], 0.7, d)]).map((g, i) => { const m = new THREE.InstancedMesh(g, mat, MAX); m.count = 0; m.frustumCulled = false; m.castShadow = i < 3 && quality.far; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); scene.add(m); return m; });
  const STEP = 17, grow = (c) => { const out = [[], [], []], n = Math.floor(SIZE / STEP);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gx = c.x * 97 + i, gz = c.z * 97 + j, r = hash2(gx, gz), r2 = hash2(gx + 999, gz), x = c.wx - SIZE / 2 + (i + r) * STEP, z = c.wz - SIZE / 2 + (j + r2) * STEP;
      const wood = noise(x / 260 + 11, z / 260) + noise(x / 70, z / 70) * 0.5, dry = desert(x, z); if (dry < 0.5 ? wood < 0.1 && r2 < 0.97 : hash2(gx, gz + 77) > 0.2 + wood * 0.3) continue;
      const spot = SPOTS.find((s) => Math.hypot(s.x - x, s.z - z) < s.r + 20); if (spot) { const l = toLocal(spot, x, z); if (spot.kind === 'wreck' || Math.abs(l[0]) < 190 || (l[0] < 0 && l[0] > -360) || wood < 0) continue; }
      const y = height(x, z); if (y < 7) continue; if (Math.abs(height(x + 5, z) - y) + Math.abs(height(x, z + 5) - y) > 4.6) continue;
      const k = dry > 0.5 ? 2 : r2 * 7 % 1 < 0.7 ? 0 : 1, s = k === 2 ? 0.6 + r * 1.1 : 0.85 + r * 0.9, a = r * 40, tone = hash2(gx, gz + 5), co = k === 2 ? [0.15 + tone * 0.08, 0.13 + tone * 0.05, 0.06] : [0.062 + tone * 0.075, 0.095 + tone * 0.055, 0.022 + tone * 0.014];
      out[k].push([Math.cos(a) * s, 0, -Math.sin(a) * s, 0, 0, s * (0.85 + tone * 0.4), 0, 0, Math.sin(a) * s, 0, Math.cos(a) * s, 0, x, y - 0.5, z, 1, ...co]);
    } return out; };
  let at = null, wait = [];
  return { meshes: kinds, update(p) {
    if (wait.length) { const t = performance.now(); while (wait.length && performance.now() - t < 2.5) { const c = wait.pop(); c.trees ||= grow(c); } if (wait.length) return true;
      const near = [...land.cells.values()].map((c) => [Math.hypot(c.wx - at.x, c.wz - at.z), c]).filter((q) => q[0] < quality.treeFar && q[1].trees).sort((a, b) => a[0] - b[0]), n = [0, 0, 0, 0, 0, 0];
      for (const [d, c] of near) c.trees.forEach((l, q) => { const k = q + (d < 520 ? 0 : 3), m = kinds[k]; for (const t of l) { if (n[k] >= MAX) break; for (let i = 0; i < 16; i++) m.instanceMatrix.array[n[k] * 16 + i] = t[i]; m.instanceColor.array.set(t.slice(16), n[k] * 3); n[k]++; } });
      kinds.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }); return false; }
    if (!at || Math.hypot(p.x - at.x, p.z - at.z) > 220) { at = p.clone(); wait = [...land.cells.values()].filter((c) => !c.trees && Math.hypot(c.wx - p.x, c.wz - p.z) < quality.treeFar); wait.push(...[...land.cells.values()].filter((c) => c.trees).slice(0, 1)); if (!wait.length) wait = []; return true; }
    return false; } };
}
