// Clouds and storms you can fly through. They aren't pictures: for each dot on the screen a ray walks through the
// sky and adds up what it meets. That is slow, so it is done small, spread over several frames, and laid over the scene.
import * as THREE from 'three';
import { rng, smooth } from '../../shared/math.js';
import { shared, FOG } from './look.js';

export const BASE = 800, TALL = 950, SPAN = 19200; // where clouds start, how high they can pile up, and after how far the sky repeats
const DRIFT = 3, REACH = 1600;
export const pass = (o) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false, glslVersion: THREE.GLSL3, vertexShader: 'out vec2 uv0; void main(){ uv0 = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', ...o });
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const quadScene = new THREE.Scene(), quad = new THREE.Mesh(tri, null), quadCam = new THREE.Camera(); quad.frustumCulled = false; quadScene.add(quad);
/** Run one shader over a whole target. */
export function blit(gl, mat, target) { quad.material = mat; gl.setRenderTarget(target); gl.render(quadScene, quadCam); }
export const screenMesh = (mat) => { const m = new THREE.Mesh(tri, mat); m.frustumCulled = false; return m; };

/** Lumpy noise in three directions that tiles. r big billows, g middle, b small. */
function noise3(gl, n) {
  const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false }), t = rt.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  const m = pass({ uniforms: { uZ: { value: 0 } }, fragmentShader: `in vec2 uv0; out vec4 o; uniform float uZ;
    vec3 h3(ivec3 p){ uvec3 v = uvec3(p)*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v & 65535u)/65535.0; }
    float cells(vec3 p, int f){ p *= float(f); ivec3 i = ivec3(floor(p)); vec3 q = fract(p); float d = 1.0; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ ivec3 c = ivec3(x,y,z); vec3 r = vec3(c) + h3((i+c+f)%f) - q; d = min(d, dot(r,r)); } return 1.0 - sqrt(d); }
    float soft(vec3 p, int f){ p *= float(f); ivec3 i = ivec3(floor(p)); vec3 q = fract(p); q = q*q*(3.0-2.0*q); float s = 0.0; for(int k=0;k<8;k++){ ivec3 c = ivec3(k&1,(k>>1)&1,(k>>2)&1); vec3 w = mix(1.0-q, q, vec3(c)); s += w.x*w.y*w.z*h3((i+c)%f + 57).x; } return s; }
    void main(){ vec3 p = vec3(uv0, uZ);
      o = vec4(soft(p,4)*0.4 + soft(p,8)*0.2 + cells(p,3)*0.28 + cells(p,6)*0.12, cells(p,4)*0.6 + cells(p,8)*0.28 + cells(p,16)*0.12, cells(p,8)*0.6 + cells(p,16)*0.4, 1.0); }` });
  for (let z = 0; z < n; z++) { m.uniforms.uZ.value = (z + 0.5) / n; quad.material = m; gl.setRenderTarget(rt, z); gl.render(quadScene, quadCam); } gl.setRenderTarget(null); m.dispose(); return t;
}
/** A map of the clouds from above. r how high they pile up, g how far it is to the nearest one. */
function cover() {
  const n = 256, r = rng(77), lobes = [], cell = SPAN / n;
  for (let i = 0; i < 64; i++) {
    const cx = r() * SPAN, cz = r() * SPAN, big = 0.55 + r() * r() * 1.5, lean = r() * 6.28, k = 5 + Math.floor(big * 6);
    for (let j = 0; j < k; j++) { const u = (r() + r() - 1) * 620 * big, w = (r() - 0.5) * 420 * big, heap = Math.max(0, 1 - Math.abs(u) / (640 * big)), s = (150 + r() * 190) * big; lobes.push([cx + Math.cos(lean) * u - Math.sin(lean) * w, cz + Math.sin(lean) * u + Math.cos(lean) * w, s, Math.min(1, (0.14 + heap * heap * (0.2 + r() * 0.4) * big))]); }
  }
  const d = new Uint16Array(n * n * 4), half = THREE.DataUtils.toHalfFloat, h = new Float32Array(n * n), far = new Float32Array(n * n).fill(REACH);
  for (const [x, z, s, top] of lobes) { const R = Math.ceil((s + REACH) / cell), ci = Math.floor(x / cell), cj = Math.floor(z / cell);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const dx = (ci + i + 0.5) * cell - x, dz = (cj + j + 0.5) * cell - z, l = Math.sqrt(dx * dx + dz * dz), o = ((cj + j + n * 2) % n) * n + (ci + i + n * 2) % n; if (l - s < far[o]) far[o] = l - s; if (l < s * 1.25) { const v = top * (1 - (l / s / 1.25) ** 2) ** 0.38; h[o] = Math.max(h[o], v) + Math.min(h[o], v) * 0.12; } } }
  for (let i = 0; i < n * n; i++) { d[i * 4] = half(Math.min(1, h[i])); d[i * 4 + 1] = half(Math.max(0, far[i] - cell * 2.2) / REACH); d[i * 4 + 3] = half(1); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const MARCH = /* glsl */`
precision highp sampler3D; in vec2 uv0; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oFar;
uniform sampler3D tVol; uniform sampler2D tCover, tOld, tOldFar; uniform mat4 uUnproj, uWorld, uOldView; uniform vec3 uEye, uFog, uSun, uWind; uniform vec4 uSand, uRain; uniform float uDens, uStorm, uTime, uFlash, uKeep, uJit, uSandTop;
${FOG}
const float INF = 1e9;
float sq(float x){ return x*x; }
vec2 span(float y0, float y1, vec3 d){ float a = (y0-uEye.y)/d.y, b = (y1-uEye.y)/d.y; return vec2(max(0.0,min(a,b)), max(a,b)); }
vec2 drum(vec4 s, float pad, float top, vec3 d){ if (s.w < 0.01) return vec2(INF,-INF); vec2 o = uEye.xz - s.xy; float a = dot(d.xz,d.xz), b = dot(o,d.xz), c = dot(o,o) - sq(s.z+pad), q = b*b-a*c; if (q < 0.0) return vec2(INF,-INF); q = sqrt(q); vec2 r = vec2((-b-q)/a, (-b+q)/a), y = span(-40.0, top, d); r = vec2(max(r.x,y.x), min(r.y,y.y)); return r.y > r.x ? r : vec2(INF,-INF); }
// Fair weather clouds: flat below, piled up above. Returns how deep inside the point is.
float heap(vec3 p, vec2 m, bool fine){ float y = p.y - ${BASE.toFixed(1)}; if (y < -45.0) return 0.0;
  vec3 q = p - vec3(uTime*${DRIFT.toFixed(1)}, 0.0, 0.0); float s = min((m.x*${TALL.toFixed(1)} - y)/170.0, (y+45.0)/95.0); if (s < -0.9) return 0.0;
  vec3 n = texture(tVol, q/1150.0).rgb; s += (n.r - 0.52)*2.4 + (n.g-0.45)*2.2; if (fine && s < 1.2) { vec3 f = texture(tVol, q/380.0 + 0.3).rgb; s -= (1.0 - f.g)*1.15 - 0.50 + (1.0-f.b)*0.25 - 0.12; } return clamp(s*1.5, 0.0, 1.0); }
// The sandstorm: a wall that boils up and rolls forward over its own foot.
float sandAt(vec3 p, bool fine){ vec2 o = p.xz - uSand.xy; float rad = length(o), y = max(p.y, 0.0); vec3 q = vec3(p.x, p.y*1.25, p.z) - vec3(uWind.x*uTime, uTime*11.0, uWind.z*uTime);
  vec3 n = texture(tVol, q/2300.0).rgb, k = texture(tVol, (q + n.rgb*260.0)/820.0).rgb;
  float top = uSandTop*(0.60 + 0.62*n.r + 0.16*k.g), edge = uSand.z*(0.80 + 0.05*smoothstep(250.0,0.0,y) + 0.07*smoothstep(0.35,0.75,y/uSandTop));
  float s = min((edge - rad)/210.0, (top - y)/190.0) + (n.r-0.5)*2.2 + (k.g-0.46)*3.0; if (fine && s < 1.4) { vec3 f = texture(tVol, q/330.0).rgb; s -= (1.0 - f.g)*1.3 - 0.55 + (1.0-f.b)*0.3 - 0.14; } return clamp(s*1.1, 0.0, 1.0)*uSand.w; }
// The thunderstorm: a black shelf of cloud, and rain hanging under it.
vec2 rainAt(vec3 p, bool fine){ float rad = length(p.xz - uRain.xy); vec3 q = p - vec3(0.0, uTime*3.0, uTime*9.0); vec3 n = texture(tVol, q/1500.0).rgb;
  float s = min((uRain.z*0.92 - rad)/230.0, min((p.y - 640.0)/90.0, (1230.0 + 500.0*(n.r-0.5) - p.y)/170.0)) + (n.r-0.5)*2.0 + (n.g-0.46)*1.1; if (fine) s -= (1.0 - texture(tVol, q/330.0).g)*0.6 - 0.2;
  float veil = smoothstep(uRain.z*0.95, uRain.z*0.5, rad)*smoothstep(760.0, 600.0, p.y)*smoothstep(0.30,0.62, texture(tVol, vec3(p.x/900.0, p.y/5200.0 + uTime*0.02, p.z/900.0)).g + 0.08);
  return vec2(clamp(s*1.3, 0.0, 1.0), veil)*uRain.w; }
void main(){
  vec4 e = uUnproj*vec4(uv0*2.0-1.0, 1.0, 1.0); vec3 d = normalize(mat3(uWorld)*(e.xyz/e.w)); if (abs(d.y) < 1e-4) d.y = 1e-4; if (abs(d.x) < 1e-5) d.x = 1e-5;
  float cosS = dot(d, uSun), glow = pow(max(cosS,0.0), 6.0), rim = pow(max(cosS,0.0), 24.0), ground = d.y < 0.0 ? -uEye.y/d.y : INF;
  vec2 a = uDens > 0.003 ? vec2(INF,-INF) : span(${(BASE - 45).toFixed(1)}, ${(BASE + TALL + 120).toFixed(1)}, d), s = drum(uSand, 260.0, uSandTop*1.5, d), r = drum(uRain, 260.0, 1500.0, d);
  a.y = min(a.y, 11500.0); if (a.y <= a.x) a = vec2(INF,-INF);
  float t = min(a.x, min(s.x, r.x)), end = min(max(a.y, max(s.y, r.y)), min(ground + 30.0, 12500.0)), T = 1.0, far = 0.0, sum = 0.0; vec3 col = vec3(0.0);
  float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))) + uJit); bool first = true;
  vec3 haz = mix(uFog, vec3(1.0,0.86,0.66), pow(max(cosS,0.0),5.0)*0.4*(1.0-uStorm)), sandC = ${'vec3(0.690,0.525,0.335)'};
  for (int i = 0; i < STEPS; i++) {
    if (t >= end || T < 0.02) break; float stp = clamp(t*0.016, 24.0, 130.0); if (first) { t += stp*jit; first = false; }
    vec3 p = uEye + d*t; bool inA = t >= a.x && t <= a.y, inS = t >= s.x && t <= s.y, inR = t >= r.x && t <= r.y; float skip = INF, k = 0.0; vec3 c = vec3(0.0); vec2 m = vec2(0.0);
    if (inA) { m = texture(tCover, (p.xz - vec2(uTime*${DRIFT.toFixed(1)},0.0))/${SPAN.toFixed(1)}).rg; skip = m.y*${REACH.toFixed(1)}/max(0.05,length(d.xz)); } else if (a.x > t) skip = a.x - t;
    if (!inS && s.x > t) skip = min(skip, s.x - t); if (!inR && r.x > t) skip = min(skip, r.x - t); if (inS || inR) skip = 0.0;
    if (skip > stp) { t += min(skip, 1500.0) + stp*(jit-0.5)*0.5; continue; }
    if (inA && m.x > 0.0) { float h = heap(p, m, true); if (h > 0.0) { float od = 0.0; for (int j = 1; j <= SUNS; j++) { vec3 w = p + uSun*(float(j*j)*38.0); od += heap(w, texture(tCover, (w.xz - vec2(uTime*${DRIFT.toFixed(1)},0.0))/${SPAN.toFixed(1)}).rg, false)*float(j); }
      float up = clamp((p.y - ${BASE.toFixed(1)})/420.0, 0.0, 1.0), L = exp(-od*(3.1/float(SUNS*SUNS))) ; L = L*(1.0 - 0.35*exp(-h*3.0)*(1.0-glow)) ;
      vec3 v = mix(vec3(0.53,0.545,0.575)*(0.80+0.34*up), vec3(1.02,0.985,0.915), L*0.92 + 0.06); v += vec3(0.34,0.24,0.11)*(glow*0.5 + rim)*(1.0-h*0.7)*(1.0-uStorm); v = mix(v, v*uFog*1.1, uStorm*0.7); c += v*h*0.026; k += h*0.026; } }
    if (inS) { float h = sandAt(p, true); if (h > 0.0) { float w = sandAt(p + uSun*130.0, false) + sandAt(p + uSun*380.0, false)*1.2, up = clamp(p.y/uSandTop, 0.0, 1.0), L = exp(-w*1.35); float near = mix(0.16, 1.0, smoothstep(120.0, 900.0, t));
      vec3 v = sandC*mix(0.50 + 0.30*up, 1.34, L) ; v *= mix(vec3(1.02,0.92,0.80), vec3(1.0), up); { vec3 b = texture(tVol, (p - vec3(uWind.x*uTime, uTime*11.0, uWind.z*uTime))/1100.0).rgb; v *= mix(0.80, 1.14, smoothstep(0.30, 0.66, b.g)); } v += vec3(0.42,0.25,0.08)*glow*(1.0-h*0.5)*(0.3+L); h *= 0.014*near; c += v*h; k += h; } }
    if (inR) { vec2 h = rainAt(p, true); float L = exp(-rainAt(p + uSun*210.0, false).x*2.4); vec3 v = mix(vec3(0.235,0.275,0.315), vec3(0.66,0.68,0.69), L) + vec3(0.75,0.82,0.95)*uFlash*(0.25 + 0.75*sq(texture(tVol, p/2100.0 + uJit*0.0).r)); float near = mix(0.2, 1.0, smoothstep(100.0, 900.0, t)), kr = h.x*0.020*near, kv = h.y*0.0017*near; c += v*kr + vec3(0.47,0.53,0.57)*kv; k += kr + kv; }
    if (k > 0.00001) { float tr = exp(-k*stp), w = T*(1.0-tr), f = 1.0 - exp(-pow(t*0.68*uDens, 1.35)); col += w*mix(c/k, haz, max(f, smoothstep(8500.0, 11500.0, t))); far += w*t; sum += w; T *= tr; }
    t += stp;
  }
  far = sum > 0.001 ? far/sum : (min(a.x, min(s.x,r.x)) < 1e8 ? min(min(a.x, min(s.x,r.x)) + 600.0, 9000.0) : 9000.0);
  vec4 now = vec4(col, T); float D = far/1000.0;
  if (uKeep > 0.0) { vec4 o = uOldView*vec4(uEye + d*far, 1.0); vec2 u = o.xy/o.w*0.5+0.5; if (o.w > 0.0 && u.x > 0.0 && u.y > 0.0 && u.x < 1.0 && u.y < 1.0) { vec4 h = texture(tOld, u); now = mix(now, h, uKeep); D = mix(D, texture(tOldFar, u).r, sum > 0.02 ? uKeep : 0.0); } }
  oCol = now; oFar = vec4(D, 0.0, 0.0, 1.0);
}`;

export function makeVolumes(gl, { steps, suns, size }) {
  const tVol = noise3(gl, 64), tCover = cover(), unproj = new THREE.Matrix4(), old = new THREE.Matrix4(); const was = new THREE.Vector3(), way = new THREE.Vector3(), to1 = new THREE.Vector3(); let w = 0, h = 0, flip = 0, jit = 0, fresh = true, mirror = null;
  const target = (a, b) => { const t = new THREE.WebGLRenderTarget(a, b, { count: 2, type: THREE.HalfFloatType, depthBuffer: false }); return t; };
  const make = (n, l) => pass({ defines: { STEPS: n, SUNS: l }, fragmentShader: MARCH, uniforms: { ...shared, tVol: { value: tVol }, tCover: { value: tCover }, tOld: { value: null }, tOldFar: { value: null }, uUnproj: { value: unproj }, uWorld: { value: new THREE.Matrix4() }, uOldView: { value: old }, uEye: { value: new THREE.Vector3() }, uKeep: { value: 0 }, uJit: { value: 0 } } });
  const main = make(steps, suns), small = make(22, 1); let pair = null;
  return { tCover, tVol, small,
    get steps() { return main.defines.STEPS; }, set steps(n) { main.defines.STEPS = n; main.needsUpdate = true; }, size,
    fit(x, y) { const a = Math.max(8, Math.round(x * this.size)), b = Math.max(8, Math.round(y * this.size)); if (a === w && b === h) return; w = a; h = b; pair?.forEach((p) => p.dispose()); pair = [target(w, h), target(w, h)]; fresh = true; },
    draw(cam) { const u = main.uniforms, to = pair[flip], from = pair[1 - flip]; flip = 1 - flip; jit = (jit + 0.61803398875) % 1;
      cam.getWorldDirection(to1); if (was.distanceTo(cam.position) > 150 || way.dot(to1) < 0.7) fresh = true; was.copy(cam.position); way.copy(to1); // a jump: what we remember is of another place
      u.uUnproj.value = cam.projectionMatrixInverse; u.uWorld.value.copy(cam.matrixWorld); u.uEye.value.setFromMatrixPosition(cam.matrixWorld); u.tOld.value = from.textures[0]; u.tOldFar.value = from.textures[1]; u.uKeep.value = fresh ? 0 : 0.86; u.uJit.value = jit; fresh = false;
      blit(gl, main, to); old.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); return to.textures; },
    /** The same sky for the mirror in the sea: coarse, and without the memory of the last frames. */
    drawMirror(cam, inverse, x, y) { if (!mirror) mirror = target(x, y); mirror.setSize(x, y); const u = small.uniforms; u.uUnproj.value = inverse; u.uWorld.value.copy(cam.matrixWorld); u.uEye.value.setFromMatrixPosition(cam.matrixWorld); blit(gl, small, mirror); return mirror.textures[0]; } };
}
/** Tell every shader where the storms are. */
export function tellStorms(list, t) {
  shared.uSand.value.w = shared.uRain.value.w = 0; for (const s of list) { const u = s.type === 'sand' ? shared.uSand : shared.uRain; u.value.set(s.x, s.z, s.r, s.power); if (s.type === 'sand') { shared.uSandTop.value = s.top; shared.uWind.value.set(3, 0, Math.sign(s.vz) * 26); } } void t;
}
