// Talking to the sky we are in. Loses the line, and it dials again and comes back to the same room.
const store = { get(k) { try { return localStorage.getItem('scrapwing.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('scrapwing.' + k, v); } catch { /* private browsing */ } } };
export { store };
function token() { let t = store.get('token'); if (!t || t.length < 16) { t = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); store.set('token', t); } return t; }
const id = token();
export class Net {
  constructor(name, room, hear, lost) { Object.assign(this, { name, room, hear, lost, tries: 0 }); this.dial(); }
  dial() {
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/sky`);
    ws.onopen = () => this.say({ k: 'hello', name: this.name, room: this.room, token: id });
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.k === 'hi') { this.tries = 0; this.room = m.code; } if (m.k === 'full') this.over = true; this.hear(m); };
    ws.onclose = (e) => { if (this.over) return; if (e.code === 4001) { this.over = true; return this.lost('You opened the game somewhere else.', true); } this.lost('Signal lost. Calling again…'); setTimeout(() => this.dial(), Math.min(8000, 600 * 2 ** this.tries++)); };
  }
  say(m) { if (this.ws.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(JSON.stringify(m)); }
}
