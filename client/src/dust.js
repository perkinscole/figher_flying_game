// The small stuff in the air: sand and rain going past the glass, veils of dust, dust devils, and what low planes kick up.
import * as THREE from 'three';
import { rng, qrot } from '../../shared/math.js';
import { ground, desert } from '../../shared/world.js';
import { shared, FOG } from './look.js';
import { puffTex } from './puffs.js';

/** A box of grains that travels with the camera. Each is stretched along the way it seems to fly, like on film. */
function field(n, box, frag, o) {
  const g = new THREE.InstancedBufferGeometry(), r = rng(n), seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uGo: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uSize: { value: 1 }, uLong: { value: 0.02 }, uAmt: { value: 0 }, uTint: { value: new THREE.Color() }, tP: { value: puffTex() } },
    vertexShader: `attribute vec4 seed; uniform vec3 uGo,uRel; uniform float uSize,uLong,uAmt,uTime; varying vec2 q; varying float a; varying float s; varying vec3 vd; void main(){ q = position.xy; s = seed.w; vec3 B = vec3(${box.join('.,')}.); vec3 p = mod(seed.xyz*B + uGo*(0.8+0.4*seed.w) + vec3(sin(uTime*2.3+seed.w*40.0), sin(uTime*3.1+seed.x*50.0), cos(uTime*2.7+seed.y*40.0))*0.5 - cameraPosition, B) - B*0.5;
      vec4 v = viewMatrix*vec4(p + cameraPosition, 1.0); vec3 w = (viewMatrix*vec4(uRel, 0.0)).xyz*uLong*(0.6+seed.w*0.8); vec2 al = w.xy - v.xy*w.z/min(v.z, -1.0); float l = length(al); al = l > 0.0001 ? al/l : vec2(1.0,0.0); float z = uSize*(0.5+seed.w*seed.w*1.6); v.xy += vec2(-al.y,al.x)*q.y*z + al*q.x*(z + min(l, ${(box[0] * 0.2).toFixed(1)}));
      float e = length(p)/(B.x*0.5); a = uAmt*smoothstep(1.0,0.65,e)*smoothstep(1.5, ${o.close}, -v.z)*step(seed.z*0.999, uAmt*1.3); vd = p; gl_Position = projectionMatrix*v; }`,
    fragmentShader: `varying vec2 q; varying float a; varying float s; varying vec3 vd; uniform vec3 uTint,uSun,uFog; uniform float uDens,uStorm; uniform sampler2D tP; ${FOG} void main(){ float l = length(vd); vec3 v = vd/l; float glow = pow(max(dot(v,uSun),0.0),4.0); ${frag} }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 7; return mesh;
}

export function makeDust(front, quality) {
  const grains = field(quality.grains, [70, 50, 70], 'float k = (1.0-q.x*q.x)*(1.0-q.y*q.y); vec3 c = uTint*(0.75+s*0.5) + vec3(0.3,0.18,0.06)*glow; gl_FragColor = vec4(c, a*k*0.75);', { close: '5.0' });
  const veils = field(quality.veils, [230, 120, 230], 'float k = texture2D(tP, q*0.5+0.5).a; vec3 c = uTint*(0.72+s*0.42) + vec3(0.22,0.12,0.03)*glow; gl_FragColor = vec4(haze(c, v, l*0.6, uFog, uDens, uStorm), a*k*(0.12+s*0.2));', { close: '45.0' });
  front.add(grains, veils); const go = new THREE.Vector3(), sand = new THREE.Color().setRGB(0.80, 0.62, 0.41), grit = new THREE.Color().setRGB(0.93, 0.76, 0.54), wet = new THREE.Color().setRGB(0.80, 0.87, 0.92), mist = new THREE.Color().setRGB(0.50, 0.56, 0.61);
  const devils = Array.from({ length: 7 }, (_, i) => { const r = rng(i * 31 + 5); return { x: 900 + r() * 2900, z: (r() - 0.5) * 6200, a: r() * 6.28, s: 0.7 + r() * 0.9 }; }); let owed = 0;
  return {
    /** v: how fast the camera's plane moves */
    update(w, v, dt) {
      const isRain = w.rain > w.sand, k = Math.max(w.sand, w.rain), dry = isRain ? 0 : Math.max(0, 1 - k * 3) * 0; void dry;
      const wx = w.wind[0] * (isRain ? 1 : 1.5), wy = isRain ? -46 : -1.5, wz = w.wind[2] * (isRain ? 1 : 1.5); go.x += wx * dt; go.y += wy * dt; go.z += wz * dt;
      for (const m of [grains, veils]) { const u = m.material.uniforms; m.visible = k > 0.04; u.uGo.value.copy(go); u.uRel.value.set(wx - v[0], wy - v[1], wz - v[2]); u.uAmt.value = k; }
      const a = grains.material.uniforms, b = veils.material.uniforms; a.uSize.value = isRain ? 0.02 : 0.021; a.uLong.value = isRain ? 0.022 : 0.012; a.uTint.value.copy(isRain ? wet : grit); b.uSize.value = isRain ? 17 : 15; b.uLong.value = isRain ? 0.1 : 0.16; b.uTint.value.copy(isRain ? mist : sand); b.uAmt.value = isRain ? k * 0.55 : k;
    },
    /** Columns of dust walking over the desert. */
    devils(smoke, cam, t, dt) {
      owed += dt * (quality.grains > 1000 ? 34 : 20); let near = null, best = 1900; for (const d of devils) { const x = d.x + Math.sin(t * 0.021 + d.a) * 260, z = d.z + Math.cos(t * 0.017 + d.a * 2) * 260, l = Math.hypot(x - cam.x, z - cam.z); if (l < best) { best = l; near = { x, z, s: d.s }; } }
      while (owed > 1) { owed--; if (!near) continue; const g = ground(near.x, 0, near.z).h; if (g < 6 || g > 210) continue; const h = Math.random() ** 1.5, a = Math.random() * 6.28, R = (2.5 + h * 15) * near.s, sp = 13; smoke.add({ p: [near.x + Math.cos(a) * R, g + h * 105 * near.s, near.z + Math.sin(a) * R], v: [-Math.sin(a) * sp, 7, Math.cos(a) * sp], s: 2.6 + h * 6, grow: 3.4, c: [0.74, 0.55, 0.37], a: 0.34 - h * 0.18, life: 1.7, slow: 0.25, rise: 1 }); }
    },
    /** A low, fast plane drags dust off the desert and spray off the sea. */
    wake(smoke, p, v, q, dt) {
      const g = ground(...p), h = p[1] - Math.max(0, g.h), sp = Math.hypot(v[0], v[2]); if (h > 24 || h < 3.4 || sp < 32 || g.road || Math.random() > dt * 48) return; const sea = g.h < 0, dry = desert(p[0], p[2]); if (!sea && dry < 0.4) return;
      const k = 1 - h / 24, s = Math.random() < 0.5 ? -1 : 1, o = qrot(q, [s * (2 + Math.random() * 4), 0, 5]); smoke.add({ p: [p[0] + o[0], Math.max(0, g.h) + 0.8, p[2] + o[2]], v: [v[0] * 0.24 + o[0] * 1.2, 3 + Math.random() * 5, v[2] * 0.24 + o[2] * 1.2], s: sea ? 1 : 1.6, grow: sea ? 4.5 : 8, c: sea ? [0.86, 0.93, 0.95] : [0.76, 0.56, 0.38], a: k * (sea ? 0.42 : 0.5), life: sea ? 0.9 : 2.3, rise: sea ? -7 : 1.2, slow: 1.1 });
    },
  };
}
