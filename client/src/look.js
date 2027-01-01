// The light of the game: one low warm sun, hazy blue distance, and weather that swallows both.
// Everything that isn't a three.js material (sky, water, clouds, smoke) writes screen colours, as the fog does.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.62, 0.42, 0.52).normalize();
const sun = `vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)})`;
/** Shared by every shader here. near = fog density, far = how much weather hides the sun. */
export const air = { color: new THREE.Color(), density: 0.00016, storm: 0, flash: 0 };
export const CLEAR = { haze: new THREE.Color('#b9cbd0'), high: new THREE.Color('#4f8fb5'), top: new THREE.Color('#2a5f8f'), sand: new THREE.Color('#a8814f'), rain: new THREE.Color('#5d6c77') };

// Fog with distance falling off like real haze, warm on the side of the sun.
export const FOG = /* glsl */`
vec3 haze(vec3 c, vec3 dir, float d, vec3 fogc, float dens, float storm){
  float f = 1.0 - exp(-pow(d * dens, 1.35));
  float s = pow(max(dot(dir, ${sun}), 0.0), 5.0) * (1.0 - storm);
  return mix(c, mix(fogc, vec3(1.0, 0.86, 0.66), s * 0.4), clamp(f, 0.0, 1.0));
}`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogPos;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogPos = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogPos; uniform float fogNear; uniform float fogFar;\n' + FOG + '\n#endif';
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n float fd = length(vFogPos); gl_FragColor.rgb = haze(gl_FragColor.rgb, (vec4(vFogPos / fd, 0.0) * viewMatrix).xyz, fd, fogColor, fogNear, fogFar);\n#endif';

export const shared = { uFog: { value: new THREE.Color() }, uDens: { value: 0 }, uStorm: { value: 0 }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSun: { value: SUN }, uFlash: { value: 0 }, uSand: { value: new THREE.Vector4() }, uRain: { value: new THREE.Vector4() }, uSandTop: { value: 900 }, uWind: { value: new THREE.Vector3(3, 0, 26) } };
const raw = (c) => new THREE.Color().copyLinearToSRGB(c); // screen values
const clear = Object.fromEntries(Object.entries(CLEAR).map(([k, c]) => [k, raw(c)]));

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...shared, uHigh: { value: clear.high }, uTop: { value: clear.top } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 d; uniform vec3 uFog,uHigh,uTop,uSun; uniform float uStorm,uFlash;
      void main(){ vec3 n = normalize(d); float h = max(n.y, 0.0);
        vec3 c = mix(uFog, uHigh, smoothstep(0.0, 0.34, h)); c = mix(c, uTop, smoothstep(0.25, 0.95, h));
        float s = max(dot(n, uSun), 0.0); c = mix(c, vec3(1.0,0.86,0.66), pow(s, 5.0) * 0.4 * (1.0 - smoothstep(0.0,0.9,h)*0.5)); c += vec3(1.0,0.9,0.7) * (pow(s, 90.0) * 0.5 + smoothstep(0.9993,0.9997,s));
        c = mix(c, uFog * (1.0 + h * 0.25) + pow(s, 8.0) * 0.12, uStorm); c += uFlash * 0.35;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); sky.frustumCulled = false; sky.renderOrder = -10; return sky;
}

export function makeLight(scene, size) {
  const sunLight = new THREE.DirectionalLight('#ffdaa8', 3.9), fill = new THREE.HemisphereLight('#a9c6da', '#64563f', 0.95);
  sunLight.castShadow = size > 0; sunLight.shadow.mapSize.set(size || 512, size || 512); sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.05; sunLight.shadow.radius = 2.5;
  scene.add(sunLight, sunLight.target, fill);
  return { sunLight, fill,
    /** Shadows are drawn only around the player: tight in the air, wider on an airfield. */
    follow(p, reach) { const c = sunLight.shadow.camera; if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 700; c.updateProjectionMatrix(); } const step = reach * 2 / sunLight.shadow.mapSize.x * 4; sunLight.target.position.set(Math.round(p.x / step) * step, p.y, Math.round(p.z / step) * step); sunLight.position.copy(sunLight.target.position).addScaledVector(SUN, 300); } };
}

const c = new THREE.Color();
/** Blend the light between clear air and the weather at the camera. */
export function setAir(scene, light, w, t, dt) {
  const ease = 1 - Math.exp(-1.6 * dt), storm = Math.min(1, w.sand + w.rain);
  c.copy(clear.haze); if (w.rain) c.lerp(clear.rain, w.rain); if (w.sand) c.lerp(clear.sand, w.sand);
  air.color.lerp(c, ease); air.density += (0.00016 + w.sand * 0.0045 + w.rain * 0.0016 - air.density) * ease; air.storm += (storm * 0.96 - air.storm) * ease; air.flash *= Math.exp(-5 * dt);
  shared.uFog.value.copy(air.color); shared.uDens.value = air.density; shared.uStorm.value = air.storm; shared.uTime.value = t; shared.uFlash.value = air.flash;
  scene.fog.color.copySRGBToLinear(air.color); scene.fog.near = air.density; scene.fog.far = air.storm;
  light.sunLight.intensity = 3.9 * (1 - air.storm * 0.82) + air.flash * 2; light.fill.intensity = 0.95 - air.storm * 0.3;
  light.fill.color.set('#a9c6da').lerp(c.copySRGBToLinear(air.color), air.storm);
}

/** Sunlight coming through thin things: leaves, canvas, airship skin. amount 0 to 1, color is what the light picks up inside. */
export function translucent(mat, amount = 0.6, color = '#ffd9a0') {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey(), uThin = { value: new THREE.Color(color).multiplyScalar(amount) };
  mat.onBeforeCompile = function (sh, gl) { before?.call(this, sh, gl); sh.uniforms.uThin = uThin; sh.uniforms.uStormT = shared.uStorm;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uThin; uniform float uStormT;').replace('#include <opaque_fragment>', /* glsl */`
      #ifdef USE_FOG
      { vec3 sv = normalize((viewMatrix*vec4(${sun},0.0)).xyz), nn = normalize(vNormal); float through = pow(clamp(dot(normalize(vFogPos), sv), 0.0, 1.0), 3.0)*0.9 + max(-dot(nn, sv), 0.0)*0.4; outgoingLight += diffuseColor.rgb*uThin*through*2.6*(1.0 - uStormT*0.85); }
      #endif
      #include <opaque_fragment>`); };
  mat.customProgramCacheKey = () => key + 'thin'; return mat;
}
