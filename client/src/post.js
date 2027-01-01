// How a frame is put together: the sea's mirror, the scene, the clouds over it, light spilling from bright things, then smoke and sand on top.
import * as THREE from 'three';
import { shared, FOG, SUN } from './look.js';
import { BASE, TALL, SPAN, pass, blit, screenMesh } from './sky.js';

const H = THREE.HalfFloatType;
// Marked like a headset's target, so three.js gives it finished screen colours, the same as the canvas.
const screenTarget = (o) => { const t = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', ...o }); t.isXRRenderTarget = true; return t; };

export function makePost(gl, scene, front, volumes, sea, quality) {
  const main = screenTarget({ samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const low = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false })), size = new THREE.Vector2();
  const view = { uUnproj: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() } }, tCol = { value: null }, tFar = { value: null }, tMain = { value: main.texture }, tDepth = { value: main.depthTexture };
  const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform mat4 uUnproj, uWorld; uniform vec3 uEye;
    vec3 ray(vec2 u){ vec4 e = uUnproj*vec4(u*2.0-1.0, 1.0, 1.0); return e.xyz/e.w; }
    float away(float z, vec2 u){ vec4 e = uUnproj*vec4(u*2.0-1.0, z*2.0-1.0, 1.0); return length(e.xyz/e.w); }`;
  const bright = pass({ uniforms: { ...shared, ...view, tMain, tDepth, tCol, uAt: { value: new THREE.Vector3() } }, fragmentShader: `in vec2 uv0; out vec4 o; uniform sampler2D tMain,tCol; uniform vec3 uAt; uniform float uStorm; ${DEPTH}
    void main(){ vec3 c = texture(tMain, uv0).rgb; float z = texture(tDepth, uv0).r; vec4 v = texture(tCol, uv0); if (z > 0.99999) c = c*v.a + v.rgb; float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.80, 1.0, l)*0.9;
      float s = 0.0; if (uAt.z > 0.0) { vec2 u = uv0, st = (uAt.xy - uv0)/14.0*0.9; u += st*(fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) - 1.0); for (int i = 0; i < 14; i++) { u += st; vec2 q = clamp(u, 0.002, 0.998); s += step(0.99999, texture(tDepth, q).r)*texture(tCol, q).a*(1.0 - float(i)/20.0); } s *= uAt.z/14.0; }
      o = vec4(c, s); }` });
  const blur = pass({ uniforms: { tIn: { value: null }, uStep: { value: new THREE.Vector2() } }, fragmentShader: 'in vec2 uv0; out vec4 o; uniform sampler2D tIn; uniform vec2 uStep; void main(){ o = texture(tIn,uv0)*0.204; o += (texture(tIn,uv0+uStep*1.41)+texture(tIn,uv0-uStep*1.41))*0.288; o += (texture(tIn,uv0+uStep*3.3)+texture(tIn,uv0-uStep*3.3))*0.096; o += (texture(tIn,uv0+uStep*5.4)+texture(tIn,uv0-uStep*5.4))*0.014; }' });
  // Contact shadow. On a flat surface the depth halfway between two points is their average, so anything deeper than that sits in a corner.
  const nook = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, depthBuffer: false });
  const corner = pass({ uniforms: { tDepth, uLens: { value: new THREE.Vector4() } }, fragmentShader: `in vec2 uv0; out vec4 o; uniform sampler2D tDepth; uniform vec4 uLens; // near, pixels a metre covers at one metre, size
    void main(){ float z = texture(tDepth, uv0).r, Z = uLens.x/max(1.0 - z, 1e-7); if (Z > 190.0) { o = vec4(1.0); return; }
      float reach = 1.7, R = clamp(reach*uLens.y/Z, 2.5, 52.0), k = Z*Z/uLens.x, turn = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))*3.14159, s = 0.0; reach = R*Z/uLens.y;
      for (int i = 0; i < 6; i++) { float a = turn + float(i)*2.39996, l = R*sqrt((float(i) + 0.6)/6.0); vec2 q = vec2(cos(a), sin(a))*l/uLens.zw; float m = (z - texture(tDepth, uv0 + q).r)*k, n = (z - texture(tDepth, uv0 - q).r)*k, lim = reach*1.6; float e = (clamp(m, -lim, lim) + clamp(n, -lim, lim))*0.5; s += smoothstep(0.03, 0.55, e/reach)*(1.0 - smoothstep(lim*1.2, lim*3.5, max(m, n))); }
      o = vec4(1.0 - s/6.0*(1.0 - smoothstep(110.0, 190.0, Z))); }` });
  const last = pass({ depthWrite: true, depthTest: true, depthFunc: THREE.AlwaysDepth, uniforms: { ...shared, ...view, tMain, tDepth, tCol, tFar, tGlow: { value: low[0].texture }, tCover: { value: volumes.tCover }, tNook: { value: nook.texture }, uNook: { value: 1 }, uSeed: { value: 0 } },
    fragmentShader: `in vec2 uv0; out vec4 o; uniform sampler2D tMain,tCol,tFar,tGlow,tCover,tNook; uniform float uNook,uDens,uStorm,uTime,uSeed; uniform vec3 uSun; uniform vec4 uSand; ${DEPTH}
    float lies(float z, vec2 u, float D){ return z > 0.99999 ? 1.0 : smoothstep(D*0.72, D*1.16, away(z, u)); }
    void main(){ vec3 c = texture(tMain, uv0).rgb; float z = texture(tDepth, uv0).r, d = away(z, uv0); gl_FragDepth = z; bool sky = z > 0.99999;
      if (!sky && uNook > 0.0 && d < 190.0) { vec2 h = 1.0/vec2(textureSize(tNook, 0)); float a = (texture(tNook, uv0 + h*vec2(0.5,1.5)).r + texture(tNook, uv0 + h*vec2(-1.5,0.5)).r + texture(tNook, uv0 + h*vec2(-0.5,-1.5)).r + texture(tNook, uv0 + h*vec2(1.5,-0.5)).r)*0.25; c *= mix(vec3(0.30,0.32,0.38), vec3(1.0), 1.0 - min(1.0, (1.0 - a)*1.5)*exp(-pow(d*uDens, 1.35))*(1.0 - uStorm*0.6)); }
      if (!sky) { vec3 p = uEye + mat3(uWorld)*(normalize(ray(uv0))*d); // shadows of the clouds, sliding over the land
        float up = ${(BASE + 60).toFixed(1)} - p.y; if (up > 0.0) { vec2 q = p.xz + uSun.xz/uSun.y*up; float h = texture(tCover, (q - vec2(uTime*3.0,0.0))/${SPAN.toFixed(1)}).r*${TALL.toFixed(1)}, k = smoothstep(40.0, 190.0, h); vec2 w = p.xz + uSun.xz/uSun.y*max(420.0-p.y,0.0) - uSand.xy; k = max(k*(1.0-uStorm), 0.75*uSand.w*smoothstep(uSand.z*0.95, uSand.z*0.65, length(w))*(1.0-uStorm)); c *= mix(vec3(1.0), vec3(0.56,0.61,0.68), (p.y < 0.5 ? 0.28 : 1.0)*k*exp(-pow(d*uDens, 1.35))); } }
      vec4 v = texture(tCol, uv0); float D = texture(tFar, uv0).r*1000.0, over = lies(z, uv0, D)*0.36; vec2 px = 1.0/vec2(textureSize(tDepth, 0)); for (int i = 0; i < 4; i++) { vec2 u = uv0 + px*vec2(i < 2 ? float(i)*2.0-1.0 : 0.0, i > 1 ? float(i)*2.0-5.0 : 0.0); over += lies(texture(tDepth, u).r, u, D)*0.16; } // the neighbours too, or hills get a bright rim
      c = mix(c, c*v.a + v.rgb, over);
      vec4 g = texture(tGlow, uv0); c += g.rgb*0.42*(1.0-c*0.55) + vec3(1.0,0.82,0.55)*g.a*0.34*(1.0-uStorm)*(1.0-c*0.4);
      c = mix(c, c*c*(3.0-2.0*c), 0.28); float l = dot(c, vec3(0.3,0.59,0.11)); c *= mix(vec3(0.955,0.995,1.045), vec3(1.035,1.0,0.945), smoothstep(0.12,0.75,l)); c = mix(vec3(l), c, 0.97);
      c += (fract(52.9829189*fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056,0.00583715)))) - 0.5)*0.011; o = vec4(c, 1.0); }` });

  /* ---- the sea's mirror ---- */
  const mirror = screenTarget({ samples: 0 }); mirror.texture.generateMipmaps = false; const flip = new THREE.PerspectiveCamera(), plain = new THREE.Matrix4(), my = new THREE.Matrix4().makeScale(1, -1, 1), mx = new THREE.Matrix4().makeScale(-1, 1, 1), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), halfM = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  flip.matrixWorldAutoUpdate = false; const backdrop = screenMesh(pass({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { tCol: { value: null } }, fragmentShader: 'in vec2 uv0; out vec4 o; uniform sampler2D tCol; void main(){ o = texture(tCol, uv0); }' })); backdrop.renderOrder = -9; backdrop.visible = false; scene.add(backdrop); backdrop.material.transparent = false; backdrop.material.blending = THREE.CustomBlending;
  function reflect(cam, hide) {
    flip.matrixWorld.multiplyMatrices(my, cam.matrixWorld).multiply(mx); flip.matrixWorldInverse.copy(flip.matrixWorld).invert(); const P = flip.projectionMatrix.copy(cam.projectionMatrix), e = P.elements; e[8] *= -1; e[12] *= -1; flip.near = cam.near; flip.far = cam.far; plain.copy(P).invert();
    sea.material.uniforms.uMirror.value.copy(halfM).multiply(P).multiply(flip.matrixWorldInverse);
    backdrop.material.uniforms.tCol.value = volumes.drawMirror(flip, plain, Math.max(8, mirror.width >> 1), Math.max(8, mirror.height >> 1));
    plane.set(new THREE.Vector3(0, 1, 0), 0.4).applyMatrix4(flip.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; flip.projectionMatrixInverse.copy(P).invert();
    const was = hide.map((m) => m.visible); hide.forEach((m) => { m.visible = false; }); sea.visible = false; backdrop.visible = true; const sh = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(mirror); gl.render(scene, flip); gl.shadowMap.autoUpdate = sh; backdrop.visible = false; sea.visible = true; hide.forEach((m, i) => { m.visible = was[i]; });
  }

  const at = new THREE.Vector3(), fwd = new THREE.Vector3();
  return { main, mirror, mirrorSize: quality.mirror, corners: true, uniforms: { tDepth, tCol, tFar },
    fit() { gl.getDrawingBufferSize(size); main.setSize(size.x, size.y); low.forEach((t) => t.setSize(Math.max(4, size.x >> 2), Math.max(4, size.y >> 2))); nook.setSize(Math.max(4, size.x >> 1), Math.max(4, size.y >> 1)); volumes.fit(size.x, size.y); mirror.setSize(Math.max(4, Math.round(size.x * (this.mirrorSize || 0.1))), Math.max(4, Math.round(size.y * (this.mirrorSize || 0.1)))); },
    /** wet: whether any sea is in view. hide: what the sea need not mirror. */
    render(cam, wet, hide) {
      const on = wet && this.mirrorSize > 0; if (on) reflect(cam, hide); sea.material.uniforms.uMirrorOn.value = on ? 1 : 0; sea.material.uniforms.tMirror.value = mirror.texture;
      gl.setRenderTarget(main); gl.render(scene, cam);
      view.uUnproj.value = cam.projectionMatrixInverse; for (const m of [bright, last]) m.uniforms.uUnproj.value = cam.projectionMatrixInverse; view.uWorld.value.copy(cam.matrixWorld); view.uEye.value.setFromMatrixPosition(cam.matrixWorld);
      last.uniforms.uNook.value = this.corners ? 1 : 0; if (this.corners) { corner.uniforms.uLens.value.set(cam.near, cam.projectionMatrix.elements[5] * nook.height / 2, nook.width, nook.height); blit(gl, corner, nook); }
      const [a, b] = volumes.draw(cam); tCol.value = a; tFar.value = b;
      cam.getWorldDirection(fwd); const face = fwd.dot(SUN); at.copy(SUN).multiplyScalar(5000).add(view.uEye.value).project(cam); bright.uniforms.uAt.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5, face > 0 ? Math.min(1, face * face * 1.6) * Math.max(0, 1 - Math.max(0, Math.hypot(at.x, at.y) - 1) * 0.7) : 0);
      blit(gl, bright, low[0]); for (const s of [1, 2.3]) for (const [x, y] of [[1, 0], [0, 1]]) { const from = low[y], to = low[1 - y]; blur.uniforms.tIn.value = from.texture; blur.uniforms.uStep.value.set(x * s / from.width, y * s / from.height); blit(gl, blur, to); }
      last.uniforms.uSeed.value = (last.uniforms.uSeed.value + 5.3) % 97; blit(gl, last, null);
      gl.autoClear = false; gl.render(front, cam); gl.autoClear = true;
    } };
}
void FOG;
