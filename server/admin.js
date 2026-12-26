import { q, user, isAdmin } from './auth.js';

export async function admin(req, res, g) {
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (!isAdmin(await user(req))) return send(403, { error: 'Admins only' });   // every call is checked on the server
  const online = name => [...g.players.values()].filter(p => p.name.toLowerCase() === String(name).toLowerCase());
  if (req.method === 'GET' && req.url === '/api/admin/state') {
    const rooms = {};
    for (const m in g.rooms) rooms[m] = [...g.players].filter(([, p]) => p.mode === m).map(([id, p]) => ({ id, name: p.name, k: p.k, d: p.d, rapid: !!p.rapid, hp: p.hp, dead: p.dead, team: p.team }));
    const accounts = await q('SELECT name, banned FROM users ORDER BY name');
    return send(200, { rooms, accounts, uptime: Math.round(process.uptime()) });
  }
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return send(405, {});
  let raw = '';
  for await (const c of req) if ((raw += c).length > 2000) return send(413, {});
  let a;
  try { a = JSON.parse(raw); } catch { return send(400, {}); }
  const target = g.players.get(a.id);
  switch (a.type) {
    case 'kick': target?.s.emit('kicked'); target?.s.disconnect(true); break;
    case 'kill': target && g.killPlayer(target, 'Admin'); break;
    case 'heal': if (target && !target.dead) { target.hp = 100; g.me(target); } break;
    case 'rapid': if (target) { target.rapid = !target.rapid; g.me(target); } break;
    case 'ammo': if (target) { target.res += 30; g.me(target); } break;
    case 'respawn': if (target && !target.dead) g.spawn(target); break;
    case 'announce': {
      const text = String(a.text || '').slice(0, 140);
      (g.rooms[a.room] ? g.io.to(a.room) : g.io).emit('announce', text); break;
    }
    case 'reset':
      if (!g.rooms[a.room]) return send(400, {});
      for (const p of g.players.values()) if (p.mode === a.room) p.k = p.d = 0;
      if (g.rooms[a.room].score) g.rooms[a.room].score = [0, 0];
      g.board(a.room); break;
    case 'ban': case 'unban': case 'delete': {
      const [row] = await q('SELECT id, name FROM users WHERE lower(name) = lower(?)', [String(a.name)]);
      if (!row) return send(404, { error: 'No such account' });
      if (isAdmin(row)) return send(400, { error: 'You cannot do that to the admin account' });
      if (a.type === 'unban') await q('UPDATE users SET banned = 0 WHERE id = ?', [row.id]);
      else {
        if (a.type === 'ban') await q('UPDATE users SET banned = 1 WHERE id = ?', [row.id]);
        else await q('DELETE FROM users WHERE id = ?', [row.id]);
        await q('DELETE FROM sessions WHERE user_id = ?', [row.id]);
        for (const p of online(row.name)) { p.s.emit('kicked'); p.s.disconnect(true); }
      }
      break;
    }
    default: return send(400, {});
  }
  send(200, {});
}
