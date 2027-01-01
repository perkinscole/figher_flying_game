// Who gets to talk on the radio, and when. Knows nothing of sound or screen, so it can be tested.
const STALE = { 1: 1.5, 2: 5, 3: 2.5 }; // seconds a call may wait before it is old news
export class Radio {
  /** `calls` is calls.json. `say(key, line, call)` starts a call and answers how long it lasts; `cut()` breaks it off. */
  constructor(calls, say, cut = () => {}, rand = Math.random) { Object.assign(this, { calls, say, cut, rand, on: true, air: null, next: null, last: {}, line: {}, free: 0 }); }
  /** Ask for a call. Urgent ones break in; the rest wait their turn or are dropped. */
  call(key, t) {
    const c = this.calls[key]; if (!c || !this.on || t - (this.last[key] ?? -1e9) < c.gap) return false;
    if (this.next && this.next.c.pri > c.pri && t - this.next.at < STALE[this.next.c.pri]) return false;
    if (this.air && c.pri === 1) return false;
    this.last[key] = t; this.next = { key, c, at: t }; if (this.air && c.pri === 3 && this.air.c.pri < 3) { this.cut(); this.air = null; this.free = t; } this.tick(t); return true;
  }
  tick(t) {
    if (this.air && t >= this.air.end) { this.air = null; this.free = t + 0.3; }
    if (this.air || !this.next || t < this.free) return; const n = this.next; this.next = null; if (t - n.at > STALE[n.c.pri]) return;
    // Never the same words twice running.
    const k = n.c.lines.length; let i = Math.floor(this.rand() * k); if (k > 1 && i === this.line[n.key]) i = (i + 1) % k; this.line[n.key] = i;
    this.air = { ...n, end: Infinity }; this.air.end = t + this.say(n.key, i, n.c); this.quiet = this.air.end;
  }
  hush() { if (this.air) this.cut(); this.air = this.next = null; }
}
/** Where something is, seen from the cockpit. `l` is its place in the plane's own axes. */
export function side(l) { const a = Math.atan2(l[0], -l[2]); return Math.abs(a) < 0.7 ? 'ahead' : Math.abs(a) > 2.25 ? 'six' : a < 0 ? 'left' : 'right'; }
