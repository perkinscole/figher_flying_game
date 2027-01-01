// Everything a plane is built from. Costs are scrap (S), alloy (A) and coils (C).
const c = (scrap, alloy = 0, coil = 0) => ({ scrap, alloy, coil });
export const SLOTS = { engine: 'Engine', wings: 'Wings', tail: 'Tail', guns: 'Guns', hull: 'Hull' };
export const PARTS = {
  // thrust pushes, vmax is the top speed
  pigeon: { slot: 'engine', name: 'Pigeon R7', note: 'Tired, loud, never quite dies', starter: true, thrust: 15, vmax: 102 },
  kestrel: { slot: 'engine', name: 'Kestrel V12', note: 'Long nose, high top speed', cost: c(90, 20), thrust: 18, vmax: 122 },
  furnace: { slot: 'engine', name: 'Twin Furnace', note: 'Two propellers, one temper', cost: c(160, 60, 12), thrust: 25, vmax: 136 },
  // turn is how hard it pulls round, stall is the slowest it flies
  plank: { slot: 'wings', name: 'Plank', note: 'Plain straight wing', starter: true, turn: 1.0, roll: 2.3, stall: 36 },
  crank: { slot: 'wings', name: 'Crank', note: 'Bent gull wing that turns hard', cost: c(80, 15), turn: 1.18, roll: 2.5, stall: 35, hp: 10 },
  decker: { slot: 'wings', name: 'Double Decker', note: 'Lands almost anywhere, but slow', cost: c(70, 5), turn: 1.34, roll: 2.4, stall: 27, vmax: -12 },
  scythe: { slot: 'wings', name: 'Scythe', note: 'Swept and quick to roll', cost: c(120, 45, 6), turn: 1.1, roll: 3.5, stall: 42, vmax: 10 },
  rudder: { slot: 'tail', name: 'Rudder', note: 'One fin. It works', starter: true },
  fork: { slot: 'tail', name: 'Fork', note: 'Twin booms hold steady in storms', cost: c(60, 15), steady: 0.5, hp: 12 },
  vee: { slot: 'tail', name: 'Vee', note: 'Two angled fins, sharper turns', cost: c(75, 25, 4), turn: 0.1, vmax: 4 },
  twin30: { slot: 'guns', name: 'Twin .30', note: 'Rattles the paint off', starter: true, dps: 34, rate: 13, heat: 0.17 },
  quad50: { slot: 'guns', name: 'Quad .50', note: 'Four guns in the wings', cost: c(110, 30), dps: 52, rate: 17, heat: 0.23 },
  cannon: { slot: 'guns', name: 'Doorknocker 37', note: 'Slow, heavy, final', cost: c(150, 55, 10), dps: 66, rate: 4, heat: 0.24, big: true },
  courier: { slot: 'hull', name: 'Courier', note: 'Light mail plane body', starter: true, hp: 100, cargo: 6 },
  mule: { slot: 'hull', name: 'Mule', note: 'Fat belly for more loot', cost: c(90, 20), hp: 120, cargo: 12, vmax: -7 },
  anvil: { slot: 'hull', name: 'Anvil', note: 'Plated, sealed against sand', cost: c(140, 60, 8), hp: 180, cargo: 7, vmax: -4, sealed: true },
};
export const STARTER = { engine: 'pigeon', wings: 'plank', tail: 'rudder', guns: 'twin30', hull: 'courier' };
export const FINDS = Object.keys(PARTS).filter((id) => !PARTS[id].starter);
export const PAINTS = ['olive', 'navy', 'rust', 'sand', 'bone', 'forest'];
export const NEW_PLANE = c(120, 25);
export const HANGAR = 3;
export const FLAK = [c(80, 20), c(160, 60, 10)];
export const GOODS = { scrap: 'Scrap', alloy: 'Alloy', coil: 'Coils' };
export const PLANE_NAMES = ['Stray Dog', 'Late Notice', 'Tin Saint', 'Second Wind', 'Loud Neighbor', 'Borrowed Time', 'Crooked Lucy', 'Bad Penny'];

export const isPart = (slot, id) => Object.hasOwn(PARTS, id) && PARTS[id].slot === slot;
export function statsOf(fit, load = 0) {
  const p = Object.keys(SLOTS).map((s) => PARTS[fit[s]] || PARTS[STARTER[s]]), sum = (k) => p.reduce((n, x) => n + (x[k] || 0), 0);
  const weight = 1 - Math.min(1, load / 12) * 0.16;
  return { thrust: sum('thrust') * weight, vmax: sum('vmax') * (0.5 + weight / 2), turn: sum('turn') * weight, roll: sum('roll'), stall: sum('stall') * (2 - weight), hp: sum('hp'), dps: sum('dps'), rate: sum('rate'), heat: sum('heat'), cargo: sum('cargo'), steady: sum('steady'), big: p.some((x) => x.big), sealed: p.some((x) => x.sealed) };
}
/** What it takes to turn a plane into `want`: parts already in the depot are free, the rest are built. `fresh` is a new plane, which starts as a bare airframe. */
export function bill(me, want, fresh = false) {
  const from = fresh ? STARTER : me.planes[me.at].fit, cost = fresh ? { ...NEW_PLANE } : c(0), build = [], swap = [];
  for (const slot of Object.keys(SLOTS)) { const id = want[slot]; if (id === from[slot]) continue; swap.push(slot); if (PARTS[id].starter || me.parts[id] > 0) continue; build.push(id); for (const k of Object.keys(cost)) cost[k] += PARTS[id].cost[k]; }
  return { cost, build, swap };
}
export const canPay = (have, cost) => Object.keys(cost).every((k) => (have[k] || 0) >= cost[k]);
export function pay(have, cost) { for (const k of Object.keys(cost)) have[k] -= cost[k]; }
