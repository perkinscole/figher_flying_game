import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { Radio, side } from '../client/src/radio.js';
import { WRECKS, CAMPS } from '../shared/world.js';

const at = (p) => new URL(`../client/src/audio/${p}`, import.meta.url), calls = JSON.parse(readFileSync(at('calls.json')));
test('every call has been spoken, and no file is left over', () => {
  const want = Object.entries(calls).flatMap(([k, c]) => c.lines.map((_, i) => `${k}-${i}.mp3`)); for (const f of want) assert.ok(existsSync(at(`radio/${f}`)), f); assert.equal(readdirSync(at('radio')).length, want.length);
});
test('every pirate, wreck and camp in the game has its calls', () => {
  const names = readFileSync(new URL('../server/room.js', import.meta.url), 'utf8').match(/PIRATES = \[(.*?)\]/)[1].match(/'[^']+'/g).map((n) => n.slice(1, -1)); assert.ok(names.length > 3);
  for (const n of names) for (const end of ['', '.down']) assert.ok(calls[`pirate.${n.toLowerCase().replace(/ /g, '-')}${end}`], n + end);
  for (const w of WRECKS) assert.ok(calls[`go.${w.id}`].lines[0].toLowerCase().includes(w.name.toLowerCase().replace('’', "'")), w.name); for (const c of CAMPS) assert.ok(calls[`go.camp.${c.id}`].lines[0].includes(c.name));
});
const C = { low: { pri: 1, gap: 0, lines: ['a', 'b'] }, mid: { pri: 2, gap: 10, lines: ['c'] }, mid2: { pri: 2, gap: 0, lines: ['d'] }, top: { pri: 3, gap: 0, lines: ['e'] } };
const set = () => { const said = [], r = new Radio(C, (k) => { said.push(k); return 2; }, () => said.push('cut')); return [r, said]; };
test('one voice at a time: news waits, chatter is dropped, danger breaks in', () => {
  const [r, said] = set(); r.call('mid', 0); r.call('low', 0.5); r.call('mid2', 1); assert.deepEqual(said, ['mid']); r.tick(2); r.tick(2.5); assert.deepEqual(said, ['mid', 'mid2']);
  r.call('top', 3); assert.deepEqual(said.slice(2), ['cut', 'top']); r.call('top', 3.5); assert.equal(said.at(-1), 'top'); assert.equal(said.length, 4);
});
test('a call is not repeated too soon, old news is dropped, and off is off', () => {
  const [r, said] = set(); r.call('mid', 0); r.tick(3); assert.equal(r.call('mid', 5), false); assert.equal(r.call('mid', 11), true); r.call('mid2', 11.1); r.air.end = 20; r.tick(20); r.tick(21); assert.deepEqual(said, ['mid', 'mid']); r.on = false; assert.equal(r.call('top', 40), false);
});
test('the same words never come twice running', () => { const heard = [], r = new Radio(C, (k, i) => { heard.push(i); return 0.1; }); for (let t = 0; t < 40; t += 2) { r.tick(t); r.call('low', t); r.tick(t + 1); } assert.ok(heard.length > 15); heard.forEach((v, i) => i && assert.notEqual(v, heard[i - 1])); });
test('a bandit is called from the right side', () => { assert.equal(side([0, 0, -9]), 'ahead'); assert.equal(side([0, 3, 9]), 'six'); assert.equal(side([-9, 0, 0]), 'left'); assert.equal(side([9, 0, 1]), 'right'); });
