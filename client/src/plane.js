// Puts a plane together from its five parts. The parts are modelled in Blender (tools/models) and live in planes.glb.
// The nose points along -z. Every part has a full model for close by and a light one for far away.
import * as THREE from 'three';
import { coat } from './paint.js';
import { loadModels, works, glow, gather, merged, release, solid, Near } from './models.js';
import mounts from './mounts.json';
import url from './planes.glb?url';

const SIZE = 1.28, NEAR = 130;
const M = {
  works: works(), glow, glass: new THREE.MeshStandardMaterial({ color: '#8fa9ad', roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
  blur: new THREE.MeshBasicMaterial({ color: '#2b2722', transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }), rim: new THREE.MeshBasicMaterial({ color: '#d99a1c', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
};
export const loadPlanes = () => loadModels(url);

/** Height and front edge of the wing at a distance from the middle. */
const wingAt = (id, x) => { const s = mounts.wings[id]; for (let i = 1; i < s.length; i++) if (s[i][0] >= x) { const a = s[i - 1], b = s[i], t = (x - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; } };
const POD = { quad50: { x: 2.72, z: 0.5, drop: 0.1, out: [[-0.14, -0.31, -1.9], [0.14, -0.5, -1.9], [0.14, -0.31, -1.9], [-0.14, -0.5, -1.9]] }, cannon: { x: 2.5, z: 0.75, drop: 0.12, out: [[0, -0.46, -2]] } };
const PROPS = { pigeon: [['prop.pigeon', -3.2, 1, 1.75]], kestrel: [['prop.kestrel', -4.12, 1, 1.85]], furnace: [['prop.furnace', -4.28, 1, 1.9], ['prop.furnace2', -3.86, -1, 1.9]] };
const KEY = ['hull', 'engine', 'wings', 'tail', 'guns'];

/** What goes where for a fit. */
function layout(fit, pirate) {
  const list = [['hull.' + fit.hull], ['engine.' + fit.engine], ['wings.' + fit.wings], ['tail.' + fit.tail]], muzzles = [];
  if (pirate) { list.push(['trim.pirate']); for (const s of [-1, 1]) for (const x of [3.6, 4.9]) { const [y, z] = wingAt(fit.wings, x); list.push(['trim.blade', { x: s * x, y, z }]); } }
  const pod = POD[fit.guns]; if (!pod) { list.push(['guns.' + fit.guns]); for (const s of [-1, 1]) muzzles.push([s * 0.3, 0.93, -3.15]); }
  else for (const s of [-1, 1]) { const [y, z] = wingAt(fit.wings, pod.x); list.push(['guns.' + fit.guns, { x: s * pod.x, y: y - pod.drop, z: z + pod.z }]); for (const o of pod.out) muzzles.push([s * pod.x + o[0], y - pod.drop + o[1], z + pod.z + o[2]]); }
  return { list, muzzles: fit.guns === 'quad50' ? [0, 4, 1, 5, 2, 6, 3, 7].map((i) => muzzles[i]) : muzzles };
}
const gear = (fit) => { const [y, z] = wingAt(fit.wings, 1.95), high = y + 1.3, leg = Math.max(0.55, high / 1.02); return [-1, 1].map((s) => ({ s, y: y - 0.02, z: z + 0.62, leg, drop: -1.36 - y + 0.02 })); };

const disc = new THREE.CircleGeometry(1, 40), rim = new THREE.RingGeometry(0.9, 1, 40);

/** fine is for the plane you fly: sharper paint. */
export function buildPlane(fit, paint, no, fine = false) {
  const mats = { ...M, ...coat(paint, no, fine) }, group = new THREE.Group(), key = KEY.map((k) => fit[k]).join(), pirate = paint === 'pirate', { list, muzzles } = layout(fit, pirate), used = [], props = [];
  const two = (name, parts) => { const at = (lod) => { used.push(name + lod); return solid(merged(name + lod, () => gather(parts, lod)), mats); }; return new Near(at(1), () => at(0), NEAR); };
  group.add(two(key + (pirate ? 'pirate' : ''), list));
  for (const [name, z, way, r] of PROPS[fit.engine]) { const g = new THREE.Group(), still = two(name, [[name]]), blur = new THREE.Group(); for (const [s, m] of [[disc, M.blur], [rim, M.rim]]) { const q = new THREE.Mesh(s, m); q.scale.setScalar(r); blur.add(q); } blur.visible = false; g.position.z = z; g.add(still, blur); props.push({ g, still, blur, way }); group.add(g); }
  const wheels = new THREE.Group(), legs = gear(fit).map((l) => { const g = new THREE.Group(); g.position.set(l.s * 1.95, l.y, l.z); g.add(two(`gear${l.s}${fit.wings}`, [['gear.leg', { tall: l.leg, flip: l.s < 0 }], ['gear.wheel', { y: l.drop, flip: l.s < 0 }]])); wheels.add(g); return g; }); group.add(wheels);
  // The air brake: a slotted flap above and below each wing. Opens from 0 (flat and hidden) to 1.
  const brakes = new THREE.Group(), plates = []; for (const s of [-1, 1]) { const [y, z] = wingAt(fit.wings, 1.45); for (const u of [1, -1]) { const g = new THREE.Group(), m = two('gear.brake', [['gear.brake']]); if (u < 0) m.rotation.z = Math.PI; g.add(m); g.position.set(s * 1.45, y + u * 0.13, z + 0.75); brakes.add(g); plates.push({ g, u }); } } group.add(brakes);
  group.scale.setScalar(SIZE);
  return { group, wheels, muzzles, spin: 0, gear: 1,
    /** power 0 to 1, how far the wheels are down 0 to 1, how far the air brake is open 0 to 1 */
    turn(power, gear, dt, air = 0) { const v = power < 0.02 ? 0 : 8 + power * 50; this.spin += v * dt; for (const p of props) { p.g.rotation.z = this.spin * p.way; p.blur.visible = v > 20; p.still.visible = v < 42; } this.gear = +gear; brakes.visible = air > 0.02; for (const q of plates) q.g.rotation.x = -q.u * air * 1.15; wheels.visible = this.gear > 0.04; for (const l of legs) l.rotation.x = (1 - this.gear) * -1.5; },
    free() { used.forEach(release); used.length = 0; } };
}
