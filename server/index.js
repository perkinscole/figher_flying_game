// Serves the page and runs the skies. PORT sets the port, DATA_DIR where progress is kept.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { saveAll } from './store.js';

const DIST = fileURLToPath(new URL('../dist', import.meta.url)), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', MAX_ROOMS = 60, rooms = new Map();
const vite = process.argv.includes('--dev') ? await (await import('vite')).createServer({ configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)) }) : null;

const http = createServer((req, res) => {
  let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/healthz') return res.end('ok');
  if (vite) return vite.middlewares(req, res, () => res.writeHead(404).end());
  let file = join(DIST, normalize(path)); if (!file.startsWith(DIST)) return res.writeHead(403).end();
  if (path.endsWith('/')) file = join(file, 'index.html');
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('Not here');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(file).pipe(res);
});

function roomFor(code) {
  if (code) { let r = rooms.get(code); if (!r && rooms.size < MAX_ROOMS) rooms.set(code, r = new Room(code, false)); return r; }
  // No code: the busiest open sky that has a seat.
  const open = [...rooms.values()].filter((r) => r.open && !r.full).sort((a, b) => b.people.size - a.people.size)[0]; if (open) return open;
  if (rooms.size >= MAX_ROOMS) return null;
  let c; do c = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''); while (rooms.has(c));
  const r = new Room(c, true); rooms.set(c, r); return r;
}
const wss = new WebSocketServer({ server: http, path: '/sky', maxPayload: 4096 });
wss.on('connection', (ws) => {
  let room, me, count = 0; ws.alive = true;
  const calm = setInterval(() => { count = 0; }, 1000), late = setTimeout(() => { if (!me) ws.close(); }, 8000);
  ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  ws.on('message', (raw) => {
    if (++count > 90) return ws.close(1008, 'too much');
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    try {
      if (me) return room.hear(me, m);
      if (m.k !== 'hello') return;
      const code = String(m.room || '').toUpperCase(), token = String(m.token || ''); if ((code && !/^[A-Z]{4}$/.test(code)) || token.length < 16 || token.length > 64) return ws.close(1008, 'bad hello');
      room = roomFor(code); const twin = room && [...room.people.values()].find((p) => p.token === token); // the same player again: a lost connection, or a second tab
      if (twin) { room.leave(twin); twin.ws.close(4001, 'replaced'); }
      if (!room || room.full) { ws.send(JSON.stringify({ k: 'full' })); return ws.close(); }
      me = room.join(ws, String(m.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Pilot', token);
    } catch (e) { console.error(e); }
  });
  ws.on('close', () => { clearInterval(calm); clearTimeout(late); if (me) room.leave(me); });
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [c, r] of rooms) if (!r.people.size && r.empty > 60) { r.close(); rooms.delete(c); }
}, 15000).unref();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { saveAll(); process.exit(0); });
const port = process.env.PORT || 3000; http.listen(port, () => console.log(`Scrapwing on http://localhost:${port}`));
