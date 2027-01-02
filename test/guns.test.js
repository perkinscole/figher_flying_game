import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PARTS } from '../shared/parts.js';
test('every gun in the game has a sound of its own, with more than one shot', () => {
  const code = readFileSync(new URL('../client/src/guns.js', import.meta.url), 'utf8'), files = readdirSync(new URL('../client/src/audio/guns', import.meta.url));
  for (const [id, p] of Object.entries(PARTS)) { if (p.slot !== 'guns') continue; const kind = code.match(new RegExp(`${id}: '(\\w+)'`))?.[1]; assert.ok(kind, id); assert.ok(files.filter((f) => f.startsWith(kind + '-')).length > 1, kind); }
  for (const k of ['far', 'hit', 'hurt']) assert.ok(files.some((f) => f.startsWith(k + '-')), k);
});
