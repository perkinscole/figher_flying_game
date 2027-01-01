// What each player owns, kept between visits. One small file per player in DATA_DIR.
// Without a lasting disk there, progress is lost when the server restarts.
import { mkdirSync, readFileSync, writeFile, writeFileSync, renameSync, rename } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { STARTER, PARTS, PAINTS, PLANE_NAMES } from '../shared/parts.js';

const DIR = process.env.DATA_DIR || 'data';
mkdirSync(DIR, { recursive: true });
const fileOf = (token) => join(DIR, createHash('sha256').update(token).digest('hex').slice(0, 32) + '.json');

export const fresh = () => ({ stock: { scrap: 30, alloy: 5, coil: 0 }, parts: {}, planes: [{ name: PLANE_NAMES[Math.floor(Math.random() * PLANE_NAMES.length)], fit: { ...STARTER }, paint: PAINTS[0], no: 100 + Math.floor(Math.random() * 899) }], at: 0, flak: 0, kills: 0, runs: 0 });
const open = new Map(); // token -> { profile, users, dirty }

export function load(token) {
  let e = open.get(token);
  if (!e) {
    let profile = fresh();
    try { profile = { ...profile, ...JSON.parse(readFileSync(fileOf(token), 'utf8')) }; } catch { /* a new player */ }
    for (const p of profile.planes) for (const s of Object.keys(STARTER)) if (PARTS[p.fit[s]]?.slot !== s) p.fit[s] = STARTER[s];
    open.set(token, e = { profile, users: 0, dirty: false });
  }
  e.users++;
  return e.profile;
}
export function touch(token) { const e = open.get(token); if (e) e.dirty = true; }
export function release(token) { const e = open.get(token); if (e) e.users--; }
setInterval(() => {
  for (const [token, e] of open) {
    if (e.dirty) { e.dirty = false; const f = fileOf(token); writeFile(f + '.new', JSON.stringify(e.profile), (err) => (err ? console.error('save', err.message) : rename(f + '.new', f, () => {}))); }
    else if (e.users <= 0) open.delete(token);
  }
}, 4000).unref();
export function saveAll() { for (const [token, e] of open) { const f = fileOf(token); try { writeFileSync(f + '.end', JSON.stringify(e.profile)); renameSync(f + '.end', f); } catch (err) { console.error('save', err.message); } } }
