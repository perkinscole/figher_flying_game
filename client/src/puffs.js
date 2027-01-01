// Soft sprites: clouds, storm walls, smoke, fire, dust. One draw call each for the sky and for the small stuff.
import * as THREE from 'three';
import { rng, lerp } from '../../shared/math.js';
import { canvas, noiseTex } from './paint.js';
import { shared, FOG, CLEAR } from './look.js';

const puff = () => { const r = rng(3), c = canvas(256, 256, (g) => { const blob = (x, y, s, a) => { const k = g.createRadialGradient(x, y, 0, x, y, s); k.addColorStop(0, `rgba(255,255,255,${a})`); k.addColorStop(0.6, `rgba(255,255,255,${a * 0.5})`); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); }; blob(128, 128, 88, 0.85); for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = 22 + r() * 58; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 12 + r() * 26, 0.28 + r() * 0.3); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 60 + r() * 60; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8 + r() * 20, 0.35); } }); const t = new THREE.CanvasTexture(c); return t; };
let tex; export const puffTex = () => tex ||= puff();

function sheet(max, frag, blending) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }; const iPos = at(4), iCol = at(4), iEx = at(4); g.setAttribute('iPos', iPos); g.setAttribute('iCol', iCol); g.setAttribute('iEx', iEx); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, tP: { value: puffTex() } }, ...blending,
    vertexShader: `attribute vec4 iPos,iCol,iEx; varying vec2 q; varying vec4 col; varying vec4 ex; varying vec3 w; varying vec3 rt; varying vec3 upv; void main(){ float c=cos(iEx.x), s=sin(iEx.x); q=position.xy; vec2 p=mat2(c,s,-s,c)*position.xy; rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); upv=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); w=iPos.xyz+(rt*p.x+upv*p.y*iEx.y)*iPos.w; col=iCol; ex=iEx; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
    fragmentShader: `varying vec2 q; varying vec4 col; varying vec4 ex; varying vec3 w,rt,upv; uniform vec3 uFog,uSun; uniform float uDens,uStorm; uniform sampler2D tP; ${FOG} void main(){ float a = texture2D(tP, q*0.5+0.5).a; vec3 v=w-cameraPosition; float d=length(v); v/=d; ${frag} }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return { mesh, g, iPos, iCol, iEx, max };
}
const put = (s, i, x, y, z, size, r, g, b, a, turn, tall, e1, e2) => { const p = s.iPos.array, c = s.iCol.array, e = s.iEx.array, o = i * 4; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = size; c[o] = r; c[o + 1] = g; c[o + 2] = b; c[o + 3] = a; e[o] = turn; e[o + 1] = tall; e[o + 2] = e1; e[o + 3] = e2; };
const send = (s, n) => { s.g.instanceCount = n; for (const a of [s.iPos, s.iCol, s.iEx]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } };

/** Big white heaps of cloud, and the walls of the storms. */
export function makeClouds(scene, quality) {
  const r = rng(77), MAX = 2200, s = sheet(MAX, `a *= col.a * smoothstep(20.0, 260.0, d); if (a < 0.004) discard;
    vec3 n = normalize(rt*q.x + upv*q.y - v*0.75); float l = clamp(dot(n, uSun)*0.55 + 0.42 + ex.z*0.42, 0.0, 1.15);
    vec3 lit = mix(col.rgb*vec3(0.56,0.63,0.72), col.rgb, l); lit += vec3(0.25,0.19,0.10)*pow(max(dot(v,uSun),0.0),8.0)*(1.0-a)*(1.0-uStorm); gl_FragColor = vec4(haze(lit, v, d*0.72, uFog, uDens, uStorm), a);`);
  s.mesh.renderOrder = 5; scene.add(s.mesh);
  const puffs = []; // x y z size turn tall light
  for (let i = 0; i < quality.clouds; i++) { const a = r() * 6.28, d = 900 + Math.sqrt(r()) * 8200, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = 760 + r() * 420, big = 0.7 + r() * 1.5, n = 10 + Math.floor(big * 9), lean = r() * 6.28;
    for (let k = 0; k < n; k++) { const u = (r() + r() - 1) * 330 * big, w = (r() - 0.5) * 190 * big, heap = Math.max(0, 1 - Math.abs(u) / (330 * big)), y = r() * r() * 330 * big * heap; puffs.push([cx + Math.cos(lean) * u - Math.sin(lean) * w, cy + y, cz + Math.sin(lean) * u + Math.cos(lean) * w, (75 + r() * 95) * big * (0.65 + heap * 0.5), r() * 6.28, 0.72, (y / (260 * big)) - 0.25]); } }
  const wall = []; for (let i = 0; i < quality.wall; i++) { const a = i * 2.39996, ring = r() < 0.72; wall.push([Math.cos(a), Math.sin(a), ring ? 0.72 + r() * 0.34 : r() * 0.75, ring ? Math.pow(r(), 1.3) : 0.85 + r() * 0.2, 0.75 + r() * 0.6, r() * 6.28]); }
  const sand = CLEAR.sand.clone().convertLinearToSRGB(), rain = CLEAR.rain.clone().convertLinearToSRGB(); let list = [], tick = 0; const fwd = new THREE.Vector3();
  return { mesh: s.mesh, update(cam, storms, t) {
    if (tick++ % 8) return; const c = cam.position; cam.getWorldDirection(fwd); list = [];
    const see = (x, y, z, size) => (x - c.x) * fwd.x + (y - c.y) * fwd.y + (z - c.z) * fwd.z > -size;
    for (const p of puffs) { const x = ((p[0] + t * 3 + 9500) % 19000) - 9500; if (see(x, p[1], p[2], p[3])) list.push([(x - c.x) ** 2 + (p[1] - c.y) ** 2 + (p[2] - c.z) ** 2, x, p[1], p[2], p[3], 1, 0.975, 0.93, 0.92, p[4], p[5], p[6]]); }
    for (const st of storms) for (const w of wall) {
      const isSand = st.type === 'sand', spin = t * (isSand ? 0.02 : 0.004), a = Math.atan2(w[1], w[0]) + spin, x = st.x + Math.cos(a) * st.r * w[2], z = st.z + Math.sin(a) * st.r * w[2], y = isSand ? w[3] * st.top * 0.86 : 700 + w[3] * 330, size = (isSand ? 300 : 330) * w[4];
      if (see(x, y, z, size)) list.push([(x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2, x, y, z, size, ...(isSand ? [sand.r * 1.12, sand.g * 1.08, sand.b] : [rain.r * 0.95, rain.g * 0.95, rain.b]), 0.9 * st.power, w[5] + t * 0.03, isSand ? 0.85 : 0.6, isSand ? w[3] * 0.7 - 0.35 : -0.25]);
      if (!isSand && w[2] < 0.95 && see(x, 350, z, 420)) list.push([(x - c.x) ** 2 + (z - c.z) ** 2 + 1, x, 340, z, 170, rain.r * 1.15, rain.g * 1.15, rain.b * 1.15, 0.34 * st.power, 0, 2.7, 0]);
    }
    list.sort((a, b) => b[0] - a[0]); const skip = Math.max(0, list.length - MAX); for (let i = skip; i < list.length; i++) { const p = list[i]; put(s, i - skip, p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], p[11], 0); } send(s, list.length - skip);
  } };
}

/** Smoke, fire, sparks and dust. Fire adds light, smoke covers. */
export function makeSmoke(scene, max) {
  // Smoke wears away at its edges, lets the sun glow through where it is thin, and fades out softly where it meets something solid.
  const s = sheet(max, `vec2 wq = q*0.5+0.5; float wear = texture2D(tN, wq*0.55 + ex.w).g; a = smoothstep(0.0, 1.0, a*1.5 - wear*(0.45 + (1.0-col.a)*0.5))*col.a; vec2 sc = gl_FragCoord.xy/uView;
    if (uSoft > 0.5) { float z = texture2D(tDepth, sc).r*2.0-1.0, solid = uClip.y/(z + uClip.x); a *= clamp((solid - 1.0/gl_FragCoord.w)/2.5, 0.0, 1.0); a *= mix(1.0, texture2D(tCol, sc).a, smoothstep(0.55, 0.9, d/(texture2D(tFar, sc).r*1000.0))); }
    if (a < 0.004) discard; vec3 n = normalize(rt*q.x + upv*q.y - v*0.6); float thin = pow(max(dot(v,uSun),0.0), 4.0)*(1.0-a)*(1.0-uStorm); vec3 c = col.rgb * mix(0.55 + 0.62*clamp(dot(n,uSun)*0.5+0.5,0.0,1.0) + thin*0.9, 1.0 + ex.z*0.35, ex.z); c = haze(c, v, d, uFog, uDens, uStorm); gl_FragColor = vec4(c*a, a*(1.0-ex.z*0.85));`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  Object.assign(s.mesh.material.uniforms, { tN: { value: noiseTex() }, tDepth: { value: null }, tCol: { value: null }, tFar: { value: null }, uView: { value: new THREE.Vector2(1, 1) }, uClip: { value: new THREE.Vector2() }, uSoft: { value: 0 } });
  s.mesh.material.fragmentShader = 'uniform sampler2D tN,tDepth,tCol,tFar; uniform vec2 uView,uClip; uniform float uSoft;\n' + s.mesh.material.fragmentShader;
  s.mesh.renderOrder = 6; scene.add(s.mesh); const live = [];
  return { live, mesh: s.mesh,
    add(o) { if (live.length >= max) live.shift(); live.push({ x: o.p[0], y: o.p[1], z: o.p[2], vx: o.v?.[0] || 0, vy: o.v?.[1] || 0, vz: o.v?.[2] || 0, s: o.s, grow: o.grow ?? 2, c: o.c, a: o.a ?? 0.6, life: o.life, age: 0, glow: o.glow || 0, turn: Math.random() * 6.28, slow: o.slow ?? 0.6, rise: o.rise || 0 }); },
    update(dt, wind) { let n = 0; for (let i = 0; i < live.length; i++) { const p = live[i]; p.age += dt; if (p.age > p.life) continue; live[n++] = p; const k = Math.exp(-p.slow * dt); p.vx = lerp(wind[0], p.vx, k); p.vz = lerp(wind[2], p.vz, k); p.vy = p.vy * k + p.rise * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = p.age / p.life, hot = p.glow * (1 - f); put(s, n - 1, p.x, p.y, p.z, p.s + p.grow * p.age, p.c[0], p.c[1] * (p.glow ? 1 - f * 0.55 : 1), p.c[2] * (p.glow ? 1 - f : 1), p.a * (1 - f) * Math.min(1, p.age * 14 + 0.25), p.turn + p.age * 0.3, 1, hot, p.turn); } live.length = n; send(s, n); } };
}
