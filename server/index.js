import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { C, aim } from '../shared/config.js';
import { initBots } from './bots.js';
import { progress } from './missions.js';
import { DUST, DUST_SPAWNS, HVH, HVH_SPAWNS, trace, slab, bounds } from '../shared/maps.js';
import { api, user, isAdmin } from './auth.js';
import { profile, reward, look } from './profile.js';
import { admin } from './admin.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const prod = !!(process.env.RENDER || process.env.NODE_ENV === 'production');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain' };
let vite;
async function web(req, res) {
  if (!prod) return vite.middlewares(req, res);
  if (req.url === '/healthz') return res.end('ok');
  let path = normalize(decodeURIComponent(req.url.split('?')[0]));
  let file = join(root, 'dist', path.endsWith('/') ? path + 'index.html' : path);
  if (!file.startsWith(join(root, 'dist')) || !(await stat(file).then(s => s.isFile(), () => false))) file = join(root, 'dist', 'index.html');
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  res.end(await readFile(file));
}
const http = createServer((req, res) => req.url.startsWith('/api/admin') ? admin(req, res, gm).catch(() => res.destroy()) : req.url.startsWith('/api/p/') ? profile(req, res).catch(e => { console.error(e); res.destroy(); }) : req.url.startsWith('/api/') ? api(req, res).catch(() => res.destroy()) : web(req, res));
const io = new Server(http);
if (!prod) vite = await (await import('vite')).createServer({ root, server: { middlewareMode: true, hmr: false } });

const players = new Map();
const num = Number.isFinite;
const rooms = { ffa: { walls: DUST }, hvh: { walls: HVH }, teams: { walls: DUST, score: [0, 0] } };
const inRoom = m => [...players].filter(([, p]) => p.mode === m);
const board = m => io.to(m).emit('board', { score: rooms[m].score, list: inRoom(m).map(([id, p]) => ({ id, name: p.name, k: p.k, d: p.d, team: p.team, owner: isAdmin(p.s.data.user), look: p.look })) });
function killPlayer(v, by) {
  if (v.dead) return;
  v.hp = 0; v.dead = true; v.d++; me(v);
  v.s.emit('died', { by }); board(v.mode);
  setTimeout(() => players.get(v.s.id) === v && spawn(v), C.RESPAWN);
}
io.use((s, next) => user(s.request).then(u => { s.data.user = u; next(u ? undefined : new Error('auth')); }, () => next(new Error('auth'))));
const me = p => p.s.emit('me', { hp: p.hp, mag: p.mag, res: p.res, rapid: !!p.rapid });
const gm = { players, io, rooms, board, spawn, me, killPlayer };

function spawn(p) {
  const others = [...players.values()].filter(o => o !== p && !o.dead && o.mode === p.mode && (p.team === null || o.team !== p.team));
  const points = p.mode === 'hvh' ? HVH_SPAWNS : p.mode === 'teams' ? [-18, -6, 6, 18].map(x => [x, p.team ? -62 : 62]) : DUST_SPAWNS;
  const scored = points.map(([x, z]) => [x, z, Math.min(999, ...others.map(o => Math.hypot(o.x - x, o.z - z))) + Math.random() * 20]);
  const [x, z] = scored.sort((a, b) => b[2] - a[2])[0];
  Object.assign(p, { x, y: 0, z, yaw: Math.atan2(x, z), pitch: 0, hp: 100, dead: false, w: 1, c: false, smk: false, mag: C.AWP.mag, res: C.AWP.reserve, reloadAt: 0, next: 0, hist: [], budget: 3, moved: Date.now(), bornAt: Date.now(), ground: 0, path: [], seen: null });
  p.s.emit('spawn', { x, z, yaw: p.yaw });
  me(p);
}

function finishReload(p) {
  const n = Math.min(C.AWP.mag - p.mag, p.res);
  p.mag += n; p.res -= n; p.reloadAt = 0;
  me(p);
}

// Position of a player as the shooter saw it at time t (lag compensation)
function at(p, t) {
  const h = p.hist;
  for (let i = h.length - 1; i > 0; i--) {
    const a = h[i - 1], b = h[i];
    if (a.t <= t) {
      const f = Math.min(1, (t - a.t) / (b.t - a.t || 1));
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, c: a.c };
    }
  }
  return h[0] || p;
}

function attack(id, p, yaw, pitch, t) {
  const gun = p.w === 1, W = gun ? C.AWP : C.KNIFE, now = Date.now();
  const o = [p.x, p.y + C.EYE * (p.c ? C.CROUCH : 1), p.z], d = aim(yaw, pitch), pad = gun ? 0 : 0.25;
  const when = Math.max(now - 500, Math.min(now, t));
  const walls = rooms[p.mode].walls;
  let dist = W.range, victim = null, dmg = 0, head = false;
  for (const [vid, v] of players) {
    if (vid === id || v.dead || v.mode !== p.mode || (p.team !== null && v.team === p.team)) continue;
    const q = at(v, when), k = q.c ? C.CROUCH : 1;
    const box = (w, y0, y1) => slab(o, d, [q.x - w - pad, q.y + y0 * k - pad, q.z - w - pad], [q.x + w + pad, q.y + y1 * k + pad, q.z + w + pad])?.[0] ?? Infinity;
    const hBody = box(0.38, 0, 1.45), hHead = box(0.24, 1.45, 1.95), h = Math.min(hBody, hHead);
    if (h < dist) {
      dist = h; victim = v; head = hHead <= hBody;
      dmg = !gun ? W.dmg : head ? W.head : o[1] + d[1] * h - q.y < 0.7 * k ? W.legs : W.body;
    }
  }
  if (!victim && d[1] < 0) dist = Math.min(dist, -o[1] / d[1]);
  const t2 = trace(walls, o, d, dist), point = n => o.map((c, i) => c + d[i] * n);
  const wall = t2.marks.length > 0;
  if (wall && (!gun || !t2.mult)) victim = null;
  dmg = Math.round(dmg * t2.mult);
  io.to(p.mode).emit('shot', { id, w: p.w, end: point(Math.min(dist, t2.stop)), marks: gun ? t2.marks.map(point) : [] });
  if (!victim) return;
  victim.hp = Math.max(0, victim.hp - dmg);
  p.s.emit('hit', { head, kill: victim.hp === 0, wall, dmg });
  me(victim);
  if (victim.hp > 0) return;
  victim.dead = true; victim.d++; p.k++;
  if (!p.bot && !victim.bot && p.s.data.user.id !== victim.s.data.user.id) { reward(p.s); progress(p.s, head, !gun); }
  if (p.team !== null) rooms.teams.score[p.team]++;
  io.to(p.mode).emit('kill', { killer: p.name, victim: victim.name, w: p.w, head, wall });
  victim.s.emit('died', { by: p.name });
  board(p.mode);
  setTimeout(() => players.get(victim.s.id) === victim && spawn(victim), C.RESPAWN);
}

io.on('connection', s => {
  let p;
  s.on('join', mode => {
    if (p || !Object.hasOwn(rooms, mode)) return;
    if (mode === 'teams' && !inRoom(mode).length) rooms.teams.score = [0, 0];
    const count = t => inRoom(mode).filter(([, o]) => o.team === t).length;
    p = { s, name: s.data.user.name, mode, team: mode === 'teams' ? +(count(1) < count(0)) : null, k: 0, d: 0 };
    players.set(s.id, p); s.join(mode);
    spawn(p); board(mode);
  });
  const dress = () => p && look(s.data.user.id).then(l => { p.look = l; if (players.has(s.id)) board(p.mode); }).catch(console.error);
  s.on('join', dress);
  s.on('look', dress);
  s.on('move', m => {
    if (!p || p.dead || !m || ![m.x, m.y, m.z, m.yaw, m.pitch].every(num)) return;
    const now = Date.now();
    p.budget = Math.min(10, p.budget + (now - p.moved) / 1000 * C.MAXSPEED * 1.2);
    p.moved = now;
    const dist = Math.hypot(m.x - p.x, m.z - p.z);
    if (dist > p.budget || Math.abs(m.x) > C.MAP || Math.abs(m.z) > C.MAP || m.y < 0 || m.y > 9 || rooms[p.mode].walls.some(w => { const [a, c] = bounds(w); return [m.x, m.y + 0.6, m.z].every((v, i) => v > a[i] && v < c[i]); })) return s.emit('correct', { x: p.x, y: p.y, z: p.z });
    p.budget -= dist;
    Object.assign(p, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch, c: !!m.c, smk: !!m.s });
  });
  s.on('weapon', w => {
    if (!p || (w !== 1 && w !== 3) || w === p.w) return;
    p.w = w; p.reloadAt = 0; p.next = Math.max(p.next, Date.now() + C.DRAW);
  });
  s.on('reload', () => {
    if (p && !p.dead && p.w === 1 && !p.reloadAt && p.mag < C.AWP.mag && p.res > 0) p.reloadAt = Date.now() + C.AWP.reload;
  });
  s.on('fire', f => {
    if (!p || p.dead || !f || ![f.yaw, f.pitch, f.t].every(num)) return;
    const now = Date.now();
    if (p.reloadAt && now >= p.reloadAt - 120) finishReload(p);
    const fast = p.rapid && p.w === 1;   // set only from the admin panel
    if (now < p.next - (fast ? 20 : 120) || (p.w === 1 && !fast && (p.reloadAt || p.mag < 1))) return me(p);
    p.next = now + (fast ? C.RAPID : p.w === 1 ? C.AWP.cycle : C.KNIFE.cycle);
    if (p.w === 1 && !fast) p.mag--;
    me(p);
    attack(s.id, p, f.yaw, f.pitch, f.t);
  });
  s.on('disconnect', () => { if (players.delete(s.id)) board(p.mode); });
});

initBots(gm, attack, spawn);

setInterval(() => {
  const t = Date.now();
  for (const m in rooms) {
  const list = [];
  for (const [id, p] of inRoom(m)) {
    if (p.reloadAt && t >= p.reloadAt) finishReload(p);
    p.hist.push({ t, x: p.x, y: p.y, z: p.z, c: p.c });
    if (p.hist.length > 30) p.hist.shift();
    list.push([id, p.x, p.y, p.z, p.yaw, p.pitch, p.w, p.dead ? 1 : 0, p.hp, p.c ? 1 : 0, p.smk ? 1 : 0]);
  }
  io.to(m).volatile.emit('snap', { t, list: list });
  }
}, 33);

const port = process.env.PORT || 3000;
http.listen(port, '0.0.0.0', () => console.log(`BunnyArena running at http://localhost:${port}`));
