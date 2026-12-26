import { q, user, isAdmin } from './auth.js';
import { setBots } from './bots.js';
import { daily } from './missions.js';
import { CRATES, ITEMS, XMAS } from '../shared/cosmetics.js';
await q('CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT)');
let luck = Number((await q("SELECT v FROM settings WHERE k = 'luck'"))[0]?.v ?? 1);
const COINS = 10, DUPE = 50, busy = new Set();
async function load(id) {
  const [r] = await q('SELECT name, email, kills, coins, flakes, data FROM users WHERE id = ?', [id]);
  const d = { items: [], opened: {}, equip: {}, ...JSON.parse(r.data || '{}') };
  return { name: r.name, email: r.email || '', kills: Number(r.kills), coins: Number(r.coins), flakes: Number(r.flakes), ...d };
}
const store = (id, p) => q('UPDATE users SET data = ? WHERE id = ?', [JSON.stringify({ items: p.items, opened: p.opened, equip: p.equip }), id]);
export const look = async id => { const { equip } = await load(id); return { hat: equip.hat, back: equip.back, face: equip.face, body: equip.body }; };
export async function award(id, kills, coins) {
  await q('UPDATE users SET kills = kills + ?, coins = coins + ? WHERE id = ?', [kills, coins, id]);
}
export const reward = s => award(s.data.user.id, 1, COINS).then(() => s.emit('reward', COINS)).catch(console.error);
export async function profile(req, res) {
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  const u = await user(req);
  if (!u) return send(401, { error: 'Please log in.' });
  const full = async extra => send(200, { ...await load(u.id), admin: isAdmin(u), luck, daily: (await daily(u.id)).n, ...extra });
  if (req.method === 'GET') return full();
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return send(405, {});
  let raw = '', a;
  for await (const c of req) if ((raw += c).length > 1000) return send(413, {});
  try { a = { ...JSON.parse(raw) }; } catch { return send(400, { error: 'Bad request' }); }
  if (busy.has(u.id)) return send(429, { error: 'Slow down.' });
  busy.add(u.id);
  try {
    const p = await load(u.id);
    if (req.url === '/api/p/email') {
      const email = String(a.email || '').trim();
      if (email && (email.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return send(400, { error: 'That e-mail looks wrong.' });
      await q('UPDATE users SET email = ? WHERE id = ?', [email, u.id]);
    } else if (req.url === '/api/p/crate') {
      const c = Object.hasOwn(CRATES, a.crate) && CRATES[a.crate];
      if (!c || Math.floor(p.kills / c.kills) <= (p.opened[a.crate] || 0)) return send(400, { error: 'No crate available yet.' });
      const secret = Math.random() < ({ basic: 1e-9, legendary: 0.0001 }[a.crate] || 0) * luck;   // karambit is 100% at 1,000,000,000 luck
      const pool = ITEMS.filter(i => i.crate === a.crate && !!i.secret === secret), got = pool[Math.floor(Math.random() * pool.length)];
      p.opened[a.crate] = (p.opened[a.crate] || 0) + 1;
      const dupe = p.items.includes(got.id);
      if (dupe) await award(u.id, 0, DUPE); else p.items.push(got.id);
      await store(u.id, p);
      return full({ got: got.id, message: dupe ? `Duplicate ${got.name}: +${DUPE} coins` : `You got ${got.name} (${got.slot.toUpperCase()})!` });
    } else if (req.url === '/api/p/flakes') {
      const n = Math.floor(Number(a.n));
      if (!(n >= 1 && n <= 10000) || p.coins < n * XMAS.rate) return send(400, { error: 'Not enough coins.' });
      await q('UPDATE users SET coins = coins - ?, flakes = flakes + ? WHERE id = ?', [n * XMAS.rate, n, u.id]);
      return full({ message: `+${n} snowflakes` });
    } else if (req.url === '/api/p/xmas') {
      if (Date.now() >= XMAS.ends) return send(400, { error: 'The Christmas crate is gone.' });
      if (p.flakes < XMAS.price) return send(400, { error: 'You need more snowflakes.' });
      const pool = ITEMS.filter(i => i.crate === 'xmas'), got = pool[Math.floor(Math.random() * pool.length)];
      const dupe = p.items.includes(got.id);
      await q('UPDATE users SET flakes = flakes - ?, coins = coins + ? WHERE id = ?', [XMAS.price, dupe ? DUPE : 0, u.id]);
      if (!dupe) { p.items.push(got.id); await store(u.id, p); }
      return full({ got: got.id, message: dupe ? `Duplicate ${got.name}: +${DUPE} coins` : `You got ${got.name}!` });
    } else if (req.url === '/api/p/equip') {
      if (!['awp', 'knife', 'hat', 'back', 'face', 'body'].includes(a.slot) || (a.id && !(p.items.includes(a.id) && a.id.startsWith(a.slot + '_')))) return send(400, { error: 'You do not own that.' });
      p.equip[a.slot] = a.id || null;
      await store(u.id, p);
    } else if (req.url === '/api/p/luck') {
      if (!isAdmin(u)) return send(403, { error: 'Admins only' });
      const v = Number(a.luck);
      if (!Number.isFinite(v) || v < 0 || v > 1e9) return send(400, { error: 'Luck must be 0 to 1000000000.' });
      luck = v;
      await q("INSERT INTO settings(k, v) VALUES('luck', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [String(v)]);
      return full({ message: `Luck for everyone is now ${v}x.` });
    } else if (req.url === '/api/p/bots') {
      if (!isAdmin(u)) return send(403, { error: 'Admins only' });
      if (!setBots(a.mode, Math.floor(Number(a.count)), a.level)) return send(400, { error: 'Bots: 0 to 12.' });
      return full({ message: 'Bots updated.' });
    } else if (req.url === '/api/p/give') {
      if (!isAdmin(u)) return send(403, { error: 'Admins only' });
      const [row] = await q('SELECT id FROM users WHERE lower(name) = lower(?)', [String(a.name)]);
      if (!row) return send(404, { error: 'No such account' });
      const n = v => Math.max(0, Math.min(100000, Math.floor(+v || 0)));
      await award(row.id, n(a.kills), n(a.coins));
      if (ITEMS.some(i => i.id === a.item)) {
        const t = await load(row.id);
        if (!t.items.includes(a.item)) t.items.push(a.item);
        await store(row.id, t);
      }
      return full({ message: 'Given.' });
    } else return send(404, {});
    return full({ message: 'Saved.' });
  } finally { busy.delete(u.id); }
}
