// How a plane flies. The browser flies the player's own plane with this, and the server flies the pirates.
import { clamp, lerp, wrap, qmul, qaxis, qnorm, qrot, qslerp, qhead, noise } from './math.js';
import { ground, solid, height, GEAR } from './world.js';

const G = 9.8;
export const newPlane = (p, head) => ({ p: [...p], q: qhead(head), v: [0, 0, 0], spd: 0, pr: 0, rr: 0, thr: 0, ground: true, boost: 1, time: 0 });
export const forward = (s) => qrot(s.q, [0, 0, -1]);
export const headingOf = (q) => { const f = qrot(q, [0, 0, -1]); return Math.atan2(f[0], -f[2]); };

/** input: x right, y climb (both -1 to 1), boost, brake. Returns 'crash', 'land', 'lift' or null. */
export function fly(s, input, st, air, dt) {
  s.time += dt;
  return s.ground ? roll(s, input, st, dt) : soar(s, input, st, air, dt);
}

function soar(s, i, st, air, dt) {
  const f = forward(s), up = qrot(s.q, [0, 1, 0]), right = qrot(s.q, [1, 0, 0]);
  const over = s.p[1] - ground(...s.p).h, landing = i.brake && over < 45;
  // Roll: lean into the turn, level out when let go. Near straight up or down there is no "level", so leave it.
  const bank = Math.atan2(-right[1], up[1]), steer = clamp((1 - Math.abs(f[1])) * 4, 0, 1);
  const looping = Math.abs(i.y) > 0.55 && Math.abs(i.x) < 0.35 && (up[1] < 0.45 || steer < 1);
  const want = i.x * (landing ? 0.45 : 1.28) * clamp(over / 22, 0.3, 1), err = wrap(want - bank);
  const grip = clamp(s.spd / (st.stall * 1.3), 0.25, 1);
  let rr = looping ? 0 : clamp(err * 2.8, -1, 1) * st.roll * steer * grip;
  let pr = (i.y * st.turn + Math.abs(i.x) * Math.max(0, Math.sin(Math.abs(bank))) * st.turn * 0.88) * grip;
  if (landing) pr = i.y * st.turn * 0.55 * grip + Math.abs(i.x) * 0.2;
  const shake = air.rough * (1 - st.steady) * 0.5;
  if (shake) { rr += noise(s.time * 2.1, 3) * shake * 2.4; pr += noise(s.time * 1.7, 9) * shake; }
  s.rr = lerp(s.rr, rr, 1 - Math.exp(-7 * dt)); s.pr = lerp(s.pr, pr, 1 - Math.exp(-8 * dt));
  s.q = qmul(s.q, qmul(qaxis(0, 0, 1, -s.rr * dt), qaxis(1, 0, 0, s.pr * dt)));
  // Help from the plane: drift back to level flight when nobody pulls, ease the nose up to land.
  const hx = -f[2], hz = f[0], hl = Math.hypot(hx, hz);
  if (hl > 0.15) {
    let help = -f[1] * 0.55 * (1 - Math.abs(i.y)) * (up[1] > 0 ? 1 : 0);
    if (landing) help = (0.02 - f[1] - clamp(over / 260, 0, 0.1)) * 1.6 * (1 - Math.abs(i.y));
    if (s.spd < st.stall) help -= (1 - s.spd / st.stall) * 1.4;
    s.q = qmul(qaxis(hx / hl, 0, hz / hl, help * dt), s.q);
    if (Math.abs(i.x) > 0.05) s.q = qmul(qaxis(0, 1, 0, -i.x * (landing ? 0.5 : 0.16) * dt), s.q);
  }
  s.q = qnorm(s.q);
  // Speed
  const boosting = i.boost && s.boost > 0.02;
  s.boost = clamp(s.boost + (i.boost ? -dt / 7 : dt / 9), 0, 1);
  s.thr = lerp(s.thr, i.brake ? 0.16 : boosting ? 1 : 0.64, 1 - Math.exp(-2.5 * dt));
  const thin = clamp((1750 - s.p[1]) / 350, 0, 1), drag = st.thrust / (st.vmax * st.vmax);
  s.spd += (st.thrust * s.thr * thin - drag * s.spd * s.spd * (i.brake ? 1.9 : 1) - G * 0.85 * f[1] - Math.abs(s.pr) * s.spd * 0.022) * dt;
  s.spd = clamp(s.spd, 8, 190);
  const n = forward(s), follow = 1 - Math.exp(-5.5 * dt);
  const sink = Math.max(0, st.stall - s.spd) * 0.75;
  for (let k = 0; k < 3; k++) s.v[k] = lerp(s.v[k], n[k] * s.spd - (k === 1 ? sink : 0), follow);
  if (landing && s.v[1] < -5) s.v[1] = lerp(s.v[1], -5, clamp((30 - over) / 30, 0, 1) * 0.25);
  const drift = 1 - st.steady * 0.6;
  for (let k = 0; k < 3; k++) s.p[k] += (s.v[k] + air.wind[k] * drift * clamp(over / 40, 0, 1)) * dt;

  if (solid(...s.p)) return 'crash';
  const g = ground(...s.p);
  if (g.h < 0.3 && s.p[1] < 1.5) return 'crash';
  if (s.p[1] - g.h < GEAR) {
    const e = forward(s), level = Math.abs(bank) < 0.62 && e[1] > -0.34 && e[1] < 0.6;
    const fast = st.stall * (g.road ? 2.5 : 1.9);
    if (!level || s.v[1] < -15 || s.spd > fast || (!g.road && steep(s.p) > 0.3)) return 'crash';
    s.ground = true; s.p[1] = g.h + GEAR; s.v[1] = 0; s.pr = s.rr = 0;
    return 'land';
  }
  return null;
}
const steep = (p) => Math.hypot(height(p[0] + 4, p[2]) - height(p[0] - 4, p[2]), height(p[0], p[2] + 4) - height(p[0], p[2] - 4)) / 8;

function roll(s, i, st, dt) {
  let head = headingOf(s.q);
  head += i.x * clamp(s.spd / 7, 0, 1) * lerp(1.15, 0.32, clamp(s.spd / 45, 0, 1)) * dt;
  s.boost = clamp(s.boost + dt / 5, 0, 1);
  s.thr = lerp(s.thr, i.boost ? 1 : 0.08, 1 - Math.exp(-3 * dt));
  const here = ground(...s.p);
  const push = i.boost ? st.thrust * (1 - (s.spd / st.vmax) ** 2) * 0.92 : 0, rub = i.brake ? 19 : i.boost ? 0 : here.road ? 4.5 : 7;
  s.spd = Math.max(0, s.spd + push * dt - rub * dt);
  const dx = Math.sin(head), dz = -Math.cos(head);
  s.p[0] += dx * s.spd * dt; s.p[2] += dz * s.spd * dt;
  const g = ground(...s.p);
  if (solid(...s.p)) return s.spd > 14 ? 'crash' : (s.p[0] -= dx * 2, s.p[2] -= dz * 2, s.spd = 0, null);
  if (g.h < 0.3) return 'crash';
  s.v = [dx * s.spd, 0, dz * s.spd];
  // Lift off, or roll over an edge.
  const pull = i.y > 0.15 && s.spd > st.stall * 1.04, drop = s.p[1] - GEAR - g.h > 3;
  if (pull || (i.boost && s.spd > st.stall * 1.22) || drop) {
    s.ground = false; s.q = qmul(qhead(head), qaxis(1, 0, 0, drop ? 0 : 0.1)); s.v[1] = drop ? 0 : 5; s.p[1] += drop ? 0 : 0.3; return 'lift';
  }
  if (!g.road && s.spd > 20 && steep(s.p) > 0.55) return 'crash';
  s.p[1] = g.h + GEAR;
  let q = qhead(head);
  if (!g.road) {
    const e = 5, a = Math.atan2(height(s.p[0] + dx * e, s.p[2] + dz * e) - height(s.p[0] - dx * e, s.p[2] - dz * e), 2 * e);
    const b = Math.atan2(height(s.p[0] - dz * e, s.p[2] + dx * e) - height(s.p[0] + dz * e, s.p[2] - dx * e), 2 * e);
    q = qmul(qmul(q, qaxis(1, 0, 0, a)), qaxis(0, 0, 1, b));
  }
  s.q = qnorm(qslerp(s.q, q, 1 - Math.exp(-9 * dt)));
  // Pulling the heading straight from the steering keeps the slerp from lagging a turn.
  const lag = wrap(head - headingOf(s.q)); s.q = qmul(qaxis(0, 1, 0, -lag), s.q);
  return null;
}
