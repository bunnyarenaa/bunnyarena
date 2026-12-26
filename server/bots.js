import { C, aim } from '../shared/config.js';
import { trace, bounds } from '../shared/maps.js';

const LEVELS = { easy: { react: 800, error: 0.05, speed: 6 }, medium: { react: 400, error: 0.022, speed: 8 }, hacker: { react: 90, error: 0, speed: 11 } };
const CELL = 2, N = 70, at = v => Math.max(0, Math.min(N - 1, Math.floor((v + 70) / CELL))), pos = i => i * CELL - 69;
let g, attack, spawn, serial = 0;

// Height of the floor at a point, or null if something too tall is in the way
function floor(walls, x, z) {
  let y = 0;
  for (const w of walls) {
    const [a, b] = bounds(w);
    if (x + 0.4 <= a[0] || x - 0.4 >= b[0] || z + 0.4 <= a[2] || z - 0.4 >= b[2] || a[1] >= 1.8) continue;
    if (b[1] > 1.25) return null;
    y = Math.max(y, b[1]);
  }
  return y;
}
// Shortest route on a grid, so bots walk around walls and through doors
function route(walls, p, t) {
  const start = at(p.x) + at(p.z) * N, goal = at(t.x) + at(t.z) * N, from = new Map([[start, start]]), queue = [start];
  for (let i = 0; i < queue.length && !from.has(goal); i++) {
    const c = queue[i], x = c % N, z = c / N | 0;
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      const n = nx + nz * N;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N || from.has(n) || floor(walls, pos(nx), pos(nz)) === null) continue;
      from.set(n, c); queue.push(n);
    }
  }
  const path = [];
  for (let c = from.has(goal) ? goal : start; c !== start; c = from.get(c)) path.unshift([pos(c % N), pos(c / N | 0)]);
  return path;
}

function think(p, now, dt) {
  const L = LEVELS[p.level], walls = g.rooms[p.mode].walls, cheat = p.mode === 'hvh';
  const enemies = [...g.players.values()].filter(e => e !== p && !e.dead && e.mode === p.mode && (p.team === null || e.team !== p.team));
  enemies.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  const eye = [p.x, p.y + C.EYE, p.z];
  let shot;
  for (const e of enemies) {
    const x = e.x - p.x, y = e.y + (p.level === 'hacker' ? 1.7 : 1.1) * (e.c ? C.CROUCH : 1) - eye[1], z = e.z - p.z, d = Math.hypot(x, y, z);
    const t = trace(walls, eye, [x / d, y / d, z / d], d);
    if (t.marks.length && !(cheat && p.level === 'hacker' && t.mult > 0.3)) continue;   // only the hacker wallbangs
    shot = { e, yaw: Math.atan2(-x, -z), pitch: Math.asin(y / d) }; break;
  }
  if (shot?.e !== p.seen) { p.seen = shot?.e; p.seenAt = now; }
  // Walk towards the nearest enemy; keep still to aim unless this is a cheating hacker
  if (enemies[0] && !(shot && !(cheat && p.level === 'hacker'))) {
    if (now > p.repath) { p.path = route(walls, p, enemies[0]); p.repath = now + 700 + Math.random() * 500; }
    const n = p.path[0];
    if (n) {
      const dx = n[0] - p.x, dz = n[1] - p.z, d = Math.hypot(dx, dz), step = Math.min(d, L.speed * dt);
      if (d < 0.4) p.path.shift();
      else {
        const x = p.x + dx / d * step, z = p.z + dz / d * step, f = floor(walls, x, z);
        if (f !== null) { p.x = x; p.z = z; p.ground = f; } else p.repath = 0;
        p.yaw = Math.atan2(-dx, -dz); p.pitch = 0;
      }
    }
  }
  p.y = (p.ground || 0) + (cheat && p.level === 'hacker' ? Math.abs(Math.sin(now * 0.006 + p.phase)) * 1.1 : 0);
  if (shot) { p.yaw = shot.yaw; p.pitch = shot.pitch; }
  // Fire; new spawns get 1.5 seconds of peace
  if (shot && now - p.seenAt >= L.react && now >= p.next && now - (shot.e.bornAt || 0) > 1500) {
    p.next = now + C.AWP.cycle;
    const miss = () => (Math.random() - 0.5) * 2 * L.error;
    attack(p.s.id, p, shot.yaw + miss(), shot.pitch + miss(), now);
  }
  if (cheat && p.level !== 'easy') { p.yaw = now / 70 + p.phase; p.pitch = -1.2; }   // anti-aim
}

export function initBots(game, fire, respawn) {
  g = game; attack = fire; spawn = respawn;
  setInterval(() => {
    const now = Date.now(), humans = new Set([...g.players.values()].filter(p => !p.bot).map(p => p.mode));
    for (const p of g.players.values()) if (p.bot && !p.dead && humans.has(p.mode)) think(p, now, 0.05);
  }, 50);
}

export function setBots(mode, count, level) {
  if (!Object.hasOwn(g.rooms, mode) || !Object.hasOwn(LEVELS, level) || !(count >= 0 && count <= 12)) return false;
  for (const [id, p] of g.players) if (p.bot && p.mode === mode) g.players.delete(id);
  for (let i = 0; i < count; i++) {
    const id = 'bot' + ++serial, name = `BOT ${level} ${i + 1}`;
    const team = mode === 'teams' ? +([...g.players.values()].filter(p => p.mode === mode && p.team === 1).length < [...g.players.values()].filter(p => p.mode === mode && p.team === 0).length) : null;
    const p = { bot: true, level, mode, team, name, k: 0, d: 0, path: [], repath: 0, phase: Math.random() * 7,
      s: { id, data: { user: { id: null, name } }, emit() {}, disconnect() { g.players.delete(id); g.board(mode); } } };
    g.players.set(id, p); spawn(p);
  }
  g.board(mode);
  return true;
}
