import Database from 'better-sqlite3';
import { mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';

// Kept outside the project so the web server can never serve it
const dir = process.env.DATA_DIR || homedir() + '/.bunnyarena';
mkdirSync(dir, { recursive: true });
const file = dir + '/bunnyarena.db';
// Carry over accounts created before the rename
const old = (process.env.DATA_DIR || homedir() + '/.8' + 'shoot') + '/8' + 'shoot.db';
if (!existsSync(file) && existsSync(old)) copyFileSync(old, file);
const db = new Database(file);
db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER)`);
const AGE = 30 * 86400, sha = t => createHash('sha256').update(t).digest('hex');
const token = req => /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export const user = req => token(req) && db.prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ?').get(sha(token(req)), Date.now());
const tries = new Map();
setInterval(() => tries.clear(), 60000).unref();

export async function api(req, res) {
  const send = (code, body, cookie) => {
    res.writeHead(code, { 'Content-Type': 'application/json', ...(cookie !== undefined && { 'Set-Cookie': `sid=${cookie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${cookie ? AGE : 0}` }) });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/api/me') { const u = user(req); return send(u ? 200 : 401, u || {}); }
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return send(405, {});
  if (req.url === '/api/logout') { if (token(req)) db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token(req))); return send(200, {}, ''); }
  const ip = req.socket.remoteAddress; tries.set(ip, (tries.get(ip) || 0) + 1);
  if (tries.get(ip) > 20) return send(429, { error: 'Too many attempts. Wait a minute.' });
  let raw = '';
  for await (const c of req) if ((raw += c).length > 1000) return send(413, {});
  let name, password;
  try { ({ name, password } = JSON.parse(raw)); } catch { return send(400, { error: 'Bad request' }); }
  if (!/^\w{3,16}$/.test(name) || typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72)
    return send(400, { error: 'Username: 3 to 16 letters, digits or _. Password: 6 to 72 characters.' });
  let row = db.prepare('SELECT * FROM users WHERE name = ?').get(name);
  if (req.url === '/api/register') {
    const hash = await bcrypt.hash(password, 11);
    try { row = { id: db.prepare('INSERT INTO users(name, hash) VALUES(?, ?)').run(name, hash).lastInsertRowid, name }; }
    catch { return send(409, { error: 'That username is taken.' }); }
  } else if (req.url !== '/api/login' || !row || !await bcrypt.compare(password, row.hash)) return send(401, { error: 'Wrong username or password.' });
  const t = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?, ?, ?)').run(sha(t), row.id, Date.now() + AGE * 1000);
  send(200, { name: row.name }, t);
}
