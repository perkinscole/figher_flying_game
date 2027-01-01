// The ground and the sea. The ground comes in squares that get finer as you come near.
import * as THREE from 'three';
import { WORLD, height, desert } from '../../shared/world.js';
import { clamp } from '../../shared/math.js';
import { noiseTex } from './paint.js';
import { earthTex, FIELD, WIDE } from './nature.js';
import { shared, FOG } from './look.js';

export const SIZE = 400; const N = WORLD * 2 / SIZE;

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

/**
 * The ground up close and from the air: several sizes of earth on top of each other, edges that fray where two kinds meet,
 * and lumps that catch the low sun. tracks: a picture of how far the nearest dirt track is.
 */
export const groundMaterial = (tracks, fine) => {
  const m = new THREE.MeshLambertMaterial({ color: '#fff' });
  m.onBeforeCompile = (sh) => {
    if (fine) sh.defines = { ...sh.defines, FINE: 1 }; Object.assign(sh.uniforms, { tN: { value: noiseTex() }, tE: { value: earthTex() }, tT: { value: tracks.tex } }); for (const k of ['uSand', 'uWind', 'uTime']) sh.uniforms[k] = shared[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float dry; varying float vDry; varying vec3 vW; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDry = dry; vW = position; vUp = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tN, tE, tT; uniform vec4 uSand; uniform vec3 uWind; uniform float uTime; varying float vDry; varying vec3 vW; varying vec3 vUp;
      const mat2 R1 = mat2(0.81,0.59,-0.59,0.81), R2 = mat2(0.36,-0.93,0.93,0.36);
      float clods(vec2 p, vec2 dx, vec2 dy){ vec4 e = textureGrad(tE, p/2.77, dx/2.77, dy/2.77); return e.g*0.13 + e.b*0.03 + e.a*0.075; }`)
      .replace('#include <color_fragment>', /* glsl */`
        float far = length(vFogPos); vec2 gx = dFdx(vW.xz), gy = dFdy(vW.xz);
        vec3 n1 = texture2D(tN, vW.xz / 23.0).rgb, n2 = texture2D(tN, vW.xz / 190.0 + 0.3).rgb, n3 = texture2D(tN, vW.xz / 1300.0).rgb;
        vec4 e1 = texture2D(tE, R1 * vW.xz / 17.5), e2 = texture2D(tE, vW.xz / 2.77), e3 = texture2D(tE, R2 * vW.xz / 0.83);
        float near = exp(-far / 260.0), close = exp(-far / 45.0), grit = mix(0.5, e3.b * 0.65 + e3.g * 0.35, close), fray = (e1.g - 0.5) * 0.55 + (e2.g - 0.5) * 0.5 * near + (n1.g - 0.5) * 0.35;
        float tilt = 1.0 - normalize(vUp).y + fray * 0.14 + (n2.r - 0.5) * 0.12;
        vec3 stone = mix(vec3(0.19,0.165,0.13), vec3(0.42,0.37,0.30), e1.b * 0.6 + e2.r * 0.5);
        // Green side: lush and dry grass in patches, bare earth where it has worn through, fields where it is flat
        vec3 lush = mix(vec3(0.046,0.068,0.018), vec3(0.108,0.130,0.038), e1.r * 0.5 + n1.g * 0.6), hay = mix(vec3(0.165,0.145,0.054), vec3(0.265,0.225,0.100), e1.g * 0.6 + n1.r * 0.4);
        float ripe = smoothstep(0.36, 0.64, n2.r * 0.42 + n3.r * 0.22 + n1.r * 0.22 + e1.r * 0.14 + fray * 0.22); vec3 grass = mix(lush, hay, ripe * 0.88);
        vec3 dirt = mix(vec3(0.125,0.082,0.046), vec3(0.265,0.190,0.112), e1.g * 0.55 + e2.r * 0.45); dirt = mix(dirt, stone, smoothstep(0.15, 0.55, e2.a) * near * 0.8);
        float worn = smoothstep(0.60, 0.70, n1.b * 0.25 + n2.g * 0.45 + e1.r * 0.30 + fray * 0.12); grass = mix(grass, dirt, worn * 0.8);
        vec2 f = ${FIELD}; vec2 fi = floor(f), ff = fract(f); float fh = fract(sin(dot(fi, vec2(12.99,78.23))) * 43758.5);
        float rim = min(min(ff.x, 1.0 - ff.x) * 1.4, min(ff.y, 1.0 - ff.y)) + fray * 0.008, hedge = smoothstep(0.030, 0.014, rim), rows = sin((fh > 0.5 ? dot(vW.xz, vec2(0.94,0.34)) : dot(vW.xz, vec2(-0.34,0.94))) * 2.4 + fray);
        vec3 crop = fh < 0.3 ? vec3(0.305,0.225,0.072) : fh < 0.55 ? vec3(0.125,0.145,0.042) : fh < 0.8 ? vec3(0.150,0.098,0.056) : vec3(0.075,0.115,0.030); crop *= (0.84 + 0.3 * e1.g + 0.14 * n1.r) * (1.0 + (fh > 0.55 && fh < 0.8 ? 0.34 : 0.16) * rows * exp(-far / 130.0));
        float farm = smoothstep(0.52, 0.56, n3.g) * smoothstep(0.1, 0.05, tilt) * step(9.0, vW.y); grass = mix(grass, mix(mix(dirt, crop, smoothstep(0.02, 0.045, rim)), vec3(0.040,0.056,0.018), hedge), farm * 0.92);
        // Rock: layers that run level across a slope
        float seam = mix(texture2D(tE, vec2((vW.x + vW.z * 0.7) / 173.0 + n3.r, vW.y / 41.0 + n3.r * 2.0)).g, texture2D(tE, vec2((vW.x + vW.z) / 31.0, vW.y / 9.0 + n3.r * 3.0)).g, 0.15 + 0.4 * near), chip = texture2D(tE, vec2((vW.x - vW.z * 0.8) / 11.3, vW.y / 6.1)).r;
        vec3 crag = mix(vec3(0.085,0.070,0.053), vec3(0.315,0.265,0.200), smoothstep(0.28, 0.72, seam * 0.5 + n1.g * 0.2 + n2.g * 0.45 - 0.07 + (chip - 0.5) * 0.3 * near)); crag = mix(crag, grass, smoothstep(0.55, 0.7, e1.r + fray * 0.3) * 0.55);
        vec3 green = mix(grass, crag, smoothstep(0.17, 0.27, tilt));
        // Desert: red ground, blown sand, gravel, dark scrub, banded rock
        vec3 dust = mix(vec3(0.34,0.160,0.072), vec3(0.50,0.290,0.145), smoothstep(0.3, 0.7, n2.r * 0.4 + n3.g * 0.35 + e1.r * 0.3)); dust = mix(dust, vec3(0.185,0.095,0.050), smoothstep(0.50, 0.66, n1.g * 0.5 + e1.g * 0.25 + n2.g * 0.25) * 0.75);
        float gravel = smoothstep(0.50, 0.62, n2.g * 0.4 + e1.r * 0.4 + n1.b * 0.2 + fray * 0.2); dust = mix(dust, mix(vec3(0.24,0.135,0.080), vec3(0.47,0.31,0.19), e3.b * 0.5 + e2.r * 0.5), smoothstep(0.1, 0.45, e2.a) * near * (0.25 + 0.75 * gravel)); dust = mix(dust, vec3(0.12,0.098,0.044), smoothstep(0.60, 0.68, n1.b * 0.4 + n1.r * 0.6) * 0.5);
        float band = sin(vW.y * 0.21 + n3.r * 14.0) * 0.5 + 0.5; vec3 cliff = mix(vec3(0.235,0.090,0.042), vec3(0.54,0.300,0.155), clamp(band * 0.36 + seam * 0.75 - 0.10 + (chip - 0.5) * 0.3 * near, 0.0, 1.0));
        vec3 red = mix(dust, cliff, smoothstep(0.10, 0.20, tilt));
        float arid = smoothstep(0.35, 0.65, vDry + (n2.r - 0.5) * 0.5 + fray * 0.25); vec3 g = mix(green, red, arid);
        float road = texture2D(tT, vW.xz / ${(WORLD * 2).toFixed(1)} + 0.5).r * ${WIDE.toFixed(1)}, lane = smoothstep(5.6, 3.6, road + fray * 4.5) * smoothstep(0.3, 0.2, tilt); g = mix(g, mix(dirt * 1.28, mix(vec3(0.42,0.235,0.115), vec3(0.56,0.35,0.19), e2.r), arid) * (0.80 + 0.28 * smoothstep(0.4, 2.2, road + fray)), lane * 0.9);
        g = mix(mix(vec3(0.40,0.31,0.195), vec3(0.56,0.45,0.30), e1.g * 0.5 + n1.r * 0.5), g, smoothstep(2.5, 9.0, vW.y + (n1.r - 0.5) * 6.0 + fray * 3.0)); // beach
        g *= (0.50 + 1.00 * grit) * mix(0.80 + 0.40 * n2.g, 0.46 + 0.92 * n2.g, arid) * (1.0 + (e2.g - 0.5) * 0.75 * near) * (1.0 + (e1.g - 0.5) * 0.5 * exp(-far / 1200.0));
        // Sand snaking over the ground in front of a storm and under it
        float gale = smoothstep(uSand.z * 1.45, uSand.z * 0.8, length(vW.xz - uSand.xy)) * uSand.w; if (gale > 0.01) { vec2 w = vW.xz - uWind.xz * uTime * 1.3; float a = texture2D(tN, w / vec2(36.0, 330.0) + n2.r * 0.25).r, b = texture2D(tN, w / vec2(13.0, 120.0) + 0.4).g; g = mix(g, vec3(0.62,0.40,0.22), smoothstep(0.50, 0.78, a * 0.62 + b * 0.42) * gale * 0.85); }
        diffuseColor.rgb = g;
        // Lumps and clods, as a slope for the light
        vec3 lean = vec3(0.0); float big = exp(-far / 900.0) * (1.0 - lane * 0.7) * (1.0 - farm * 0.6) * (1.0 + 0.6 * smoothstep(0.12, 0.3, tilt)), small = exp(-far / 42.0) * 0.5;
        vec2 wide = vec2(texture2D(tN, (vW.xz + vec2(0.8,0.0)) / 23.0).r, texture2D(tN, (vW.xz + vec2(0.0,0.8)) / 23.0).r) - n1.r; lean.xz += wide * 2.6 * big;
        #ifdef FINE
        if (small > 0.03) { float h = clods(vW.xz, gx, gy); lean.xz += vec2(clods(vW.xz + vec2(0.045,0.0), gx, gy) - h, clods(vW.xz + vec2(0.0,0.045), gx, gy) - h) / 0.045 * small; }
        #else // on phones from what was read already: the slope between neighbouring pixels
        { float h = (e2.g * 0.13 + e2.a * 0.07) * small; vec3 px = dFdx(vW), py = dFdy(vW), up = normalize(vUp), a = cross(py, up), b = cross(up, px); float det = dot(px, a); lean += clamp((a * dFdx(h) + b * dFdy(h)) * sign(det) / max(abs(det), 1e-7), -1.2, 1.2); }
        #endif`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vUp) - lean, 0.0)).xyz);');
  };
  return m;
};

export function makeLand(scene, quality, tracks) {
  const mat = groundMaterial(tracks, quality.far), cells = new Map(), queue = [], group = new THREE.Group(); scene.add(group); group.matrixAutoUpdate = false;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const wx = (x + 0.5) * SIZE - WORLD, wz = (z + 0.5) * SIZE - WORLD; if (Math.hypot(wx, wz) > 6300) continue; cells.set(z * N + x, { x, z, wx, wz, lod: 0, mesh: null, trees: null }); }
  const bands = quality.far ? [700, 2000] : [500, 1500], segs = quality.far ? [32, 16, 8] : [26, 13, 7];
  const build = (c, s) => { const g = patch(c.x, c.z, s); if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = g; } else { c.mesh = new THREE.Mesh(g, mat); c.mesh.receiveShadow = true; c.mesh.renderOrder = -3; c.mesh.matrixAutoUpdate = false; group.add(c.mesh); } c.lod = s; };
  for (const c of cells.values()) build(c, segs[2]);
  return { cells, fine: segs[0],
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
