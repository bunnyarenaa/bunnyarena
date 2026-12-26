import { mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';

// Postgres (Supabase) when DATABASE_URL is set, otherwise a local SQLite file
export let q;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import('pg');
  const url = process.env.DATABASE_URL, local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new pg.Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false }, max: 5 });
  q = async (sql, p = []) => { let i = 0; return (await pool.query(sql.replace(/\?/g, () => '$' + ++i), p)).rows; };
  await q('CREATE TABLE IF NOT EXISTS users(id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL)');
  await q('ALTER TABLE users ADD COLUMN IF NOT EXISTS banned INTEGER NOT NULL DEFAULT 0');
  await q('CREATE UNIQUE INDEX IF NOT EXISTS users_name ON users(lower(name))');
  await q('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires BIGINT NOT NULL)');
  console.log('Database: Postgres');
} else {
  const { default: Database } = await import('better-sqlite3');
  const dir = process.env.DATA_DIR || homedir() + '/.bunnyarena';
  mkdirSync(dir, { recursive: true });
  const file = dir + '/bunnyarena.db';
  // Carry over accounts created before the rename
  const old = (process.env.DATA_DIR || homedir() + '/.8' + 'shoot') + '/8' + 'shoot.db';
  if (!existsSync(file) && existsSync(old)) copyFileSync(old, file);
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, hash TEXT);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER)`);
  try { db.exec('ALTER TABLE sessions RENAME COLUMN "user" TO user_id'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0'); } catch {}
  q = async (sql, p = []) => { const st = db.prepare(sql); return st.reader ? st.all(...p) : (st.run(...p), []); };
  console.log('Database: SQLite at ' + file);
}

for (const c of ['email TEXT', 'kills INTEGER NOT NULL DEFAULT 0', 'coins INTEGER NOT NULL DEFAULT 0', 'data TEXT', 'daily TEXT', 'flakes INTEGER NOT NULL DEFAULT 0']) try { await q('ALTER TABLE users ADD COLUMN ' + c); } catch {}

export const isAdmin = u => !!u && u.name.toLowerCase() === (process.env.ADMIN_USER || 'bubi').toLowerCase();
const AGE = 30 * 86400, sha = t => createHash('sha256').update(t).digest('hex');
const token = req => /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export const user = async req => token(req) ? (await q('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ? AND u.banned = 0', [sha(token(req)), Date.now()]))[0] : undefined;
const tries = new Map();
setInterval(() => tries.clear(), 60000).unref();
const hosted = !!(process.env.RENDER || process.env.NODE_ENV === 'production');

export async function api(req, res) {
  const send = (code, body, cookie) => {
    const secure = hosted || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.writeHead(code, { 'Content-Type': 'application/json', ...(cookie !== undefined && { 'Set-Cookie': `sid=${cookie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${cookie ? AGE : 0}${secure}` }) });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/api/me') { const u = await user(req); return send(u ? 200 : 401, u ? { name: u.name, admin: isAdmin(u) } : {}); }
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return send(405, {});
  if (req.url === '/api/logout') { if (token(req)) await q('DELETE FROM sessions WHERE token = ?', [sha(token(req))]); return send(200, {}, ''); }
  const ip = (process.env.RENDER && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;
  tries.set(ip, (tries.get(ip) || 0) + 1);
  if (tries.get(ip) > 20) return send(429, { error: 'Too many attempts. Wait a minute.' });
  let raw = '';
  for await (const c of req) if ((raw += c).length > 1000) return send(413, {});
  let name, password, current, next;
  try { ({ name, password, current, next } = JSON.parse(raw)); } catch { return send(400, { error: 'Bad request' }); }
  if (req.url === '/api/password') {   // only for a logged-in user, and the current password must match
    const u = await user(req);
    if (!u) return send(401, { error: 'Please log in first.' });
    if (typeof current !== 'string' || typeof next !== 'string' || next.length < 6 || Buffer.byteLength(next) > 72) return send(400, { error: 'New password: 6 to 72 characters.' });
    const [me] = await q('SELECT hash FROM users WHERE id = ?', [u.id]);
    if (!me || !await bcrypt.compare(current, me.hash)) return send(401, { error: 'Your current password is wrong.' });
    if (current === next) return send(400, { error: 'Pick a different password.' });
    await q('UPDATE users SET hash = ? WHERE id = ?', [await bcrypt.hash(next, 11), u.id]);
    await q('DELETE FROM sessions WHERE user_id = ? AND token <> ?', [u.id, sha(token(req))]);   // log out other devices
    return send(200, {});
  }
  if (typeof name !== 'string' || !/^\w{3,16}$/.test(name) || typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72)
    return send(400, { error: 'Username: 3 to 16 letters, digits or _. Password: 6 to 72 characters.' });
  let [row] = await q('SELECT * FROM users WHERE lower(name) = lower(?)', [name]);
  if (req.url === '/api/register') {
    const hash = await bcrypt.hash(password, 11);
    try { row = { id: (await q('INSERT INTO users(name, hash) VALUES(?, ?) RETURNING id', [name, hash]))[0].id, name }; }
    catch (e) { if (/unique|23505/i.test(`${e.code} ${e.message}`)) return send(409, { error: 'That username is taken.' }); throw e; }
  } else if (req.url !== '/api/login' || !row || !await bcrypt.compare(password, row.hash)) return send(401, { error: 'Wrong username or password.' });
  if (row.banned) return send(403, { error: 'This account is banned.' });
  const t = randomBytes(32).toString('hex');
  await q('INSERT INTO sessions(token, user_id, expires) VALUES(?, ?, ?)', [sha(t), row.id, Date.now() + AGE * 1000]);
  send(200, { name: row.name, admin: isAdmin(row) }, t);
}
