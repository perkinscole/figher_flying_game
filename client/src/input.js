// Thumbs, keys and mouse, all turned into the same few wishes.
import { clamp } from '../../shared/math.js';
const $ = (s) => document.querySelector(s);
export const input = { x: 0, y: 0, fire: false, throttle: 0, brake: false, gear: true, invert: false, touch: false };
/** The stick and the buttons are for fingers. A computer has keys and a mouse, until somebody touches its screen. */
const fingers = () => { input.touch = true; document.body.classList.add('touch'); }; if (matchMedia('(pointer: coarse)').matches) fingers(); addEventListener('touchstart', fingers, { passive: true, capture: true });
/** Where the throttle stands, 0 to 1. It stays there until it is moved. */
const lever = $('#throttle'), grip = lever.querySelector('i'); let shown = -1;
const slide = (e) => { const q = lever.getBoundingClientRect(), v = clamp(1 - (e.clientY - q.top - 20) / (q.height - 40), 0, 1); input.throttle = v > 0.95 ? 1 : v < 0.05 ? 0 : v; };
addEventListener('wheel', (e) => { if (document.body.classList.contains('shopping') || e.target.closest?.('.screen')) return; input.throttle = clamp(input.throttle - Math.sign(e.deltaY) * 0.05, 0, 1); }, { passive: true });
const keys = new Set(), held = new Map(), stick = { id: null, x: 0, y: 0 }, mouse = { x: 0, y: 0, used: false, down: false };
const pads = $('#pads'), ring = $('#stick'), nub = ring.firstElementChild, REACH = 52;

function rest() { stick.id = null; stick.x = stick.y = 0; ring.style.left = ring.style.top = ''; nub.style.transform = ''; }
pads.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (e.pointerType === 'mouse') { const b = e.target.closest('.pad'); if (b) { if (b.id === 'gear') input.gear = !input.gear; held.set(e.pointerId, b.id); b.classList.add('on'); } else mouse.down = true; pads.setPointerCapture(e.pointerId); return; }
  document.body.classList.remove('mouse'); mouse.used = false;
  const b = e.target.closest('.pad'); pads.setPointerCapture(e.pointerId); if (b === lever) slide(e);
  if (b) { if (b.id === 'gear') input.gear = !input.gear; held.set(e.pointerId, b.id); b.classList.add('on'); navigator.vibrate?.(8); }
  else if (stick.id === null && e.clientX < innerWidth * 0.55) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px'; }
});
pads.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) { mouse.used = true; document.body.classList.add('mouse'); } return; }
  if (held.get(e.pointerId) === 'throttle') return slide(e);
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy); if (l > REACH) { dx *= REACH / l; dy *= REACH / l; }
  stick.x = dx / REACH; stick.y = -dy / REACH; nub.style.transform = `translate(${dx}px,${dy}px)`;
});
const up = (e) => { if (e.pointerType === 'mouse') mouse.down = false; if (e.pointerId === stick.id) rest(); const b = held.get(e.pointerId); if (b) { held.delete(e.pointerId); if (![...held.values()].includes(b)) $('#' + b).classList.remove('on'); } };
pads.addEventListener('pointerup', up); pads.addEventListener('pointercancel', up);
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.code === 'KeyG' && !e.repeat) input.gear = !input.gear; keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); rest(); held.clear(); mouse.down = false; document.querySelectorAll('.pad.on').forEach((b) => b.classList.remove('on')); });
// iPhones zoom in on a double tap and ignore the page when it says not to. Cancelling the touch does stop it.
const still = { passive: false };
pads.addEventListener('touchstart', (e) => e.preventDefault(), still); // thumbs: pointer events still arrive
let tapAt = 0; addEventListener('touchend', (e) => {
  const quick = e.timeStamp - tapAt < 400; tapAt = e.timeStamp; if (!quick || !e.cancelable || e.target.closest('input, #pads')) return;
  e.preventDefault(); const b = e.target.closest('button'), t = e.changedTouches[0]; // a cancelled touch makes no click, so a quick second press is passed on by hand
  if (b && !b.disabled && b.contains(document.elementFromPoint(t.clientX, t.clientY))) b.click();
}, still);
addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, still); addEventListener('dblclick', (e) => e.preventDefault());
addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('gesturestart', (e) => e.preventDefault());

const soft = (v) => { const a = Math.max(0, Math.abs(v) - 0.09) / 0.91; return Math.sign(v) * Math.pow(Math.min(1, a), 1.45); };
export function read(dt) {
  const k = (...c) => c.some((q) => keys.has(q)), has = (b) => [...held.values()].includes(b);
  let x = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), y = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS');
  if (!x && !y) { if (stick.id !== null) { x = soft(stick.x); y = soft(stick.y); } else if (mouse.used) { x = soft(clamp(mouse.x * 1.5, -1, 1)); y = soft(clamp(mouse.y * 1.5, -1, 1)); } }
  if (input.invert) y = -y; const e = 1 - Math.exp(-14 * dt); input.x += (x - input.x) * e; input.y += (y - input.y) * e;
  input.fire = k('Space') || has('fire') || mouse.down; input.throttle = clamp(input.throttle + (k('KeyE', 'ShiftLeft', 'ShiftRight') - k('KeyQ', 'KeyZ')) * dt * 0.8, 0, 1); input.brake = k('KeyB', 'KeyX') || has('brake');
  if (input.throttle !== shown) { shown = input.throttle; const n = Math.round(shown * 100); lever.style.setProperty('--at', shown); grip.textContent = n; lever.setAttribute('aria-valuenow', n); }
  return input;
}
export const pressed = (fn) => addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && !e.repeat) fn(e.code); });
