import { Pool } from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';

if (!process.env.DATABASE_URL) {
  throw new Error('Missing DATABASE_URL environment variable');
}

const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const ready = (async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      hash TEXT NOT NULL
    )
  `);

  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_name_lower_idx
    ON users (LOWER(name))
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires BIGINT NOT NULL
    )
  `);
})();

const AGE = 30 * 86400;
const sha = t => createHash('sha256').update(t).digest('hex');

const token = req =>
  /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

export async function user(req) {
  await ready;

  const t = token(req);
  if (!t) return null;

  const result = await db.query(`
    SELECT u.id, u.name
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = $1 AND s.expires > $2
  `, [sha(t), Date.now()]);

  return result.rows[0] || null;
}

const tries = new Map();
setInterval(() => tries.clear(), 60000).unref();

export async function api(req, res) {
  const send = (code, body, cookie) => {
    const secure =
      process.env.NODE_ENV === 'production' ||
      req.headers['x-forwarded-proto'] === 'https'
        ? '; Secure'
        : '';

    res.writeHead(code, {
      'Content-Type': 'application/json',
      ...(cookie !== undefined && {
        'Set-Cookie':
          `sid=${cookie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${cookie ? AGE : 0}${secure}`
      })
    });

    res.end(JSON.stringify(body));
  };

  try {
    await ready;

    if (req.url === '/api/me') {
      const u = await user(req);
      return send(u ? 200 : 401, u || {});
    }

    if (req.method !== 'POST' ||
        !req.headers['content-type']?.startsWith('application/json')) {
      return send(405, {});
    }

    if (req.url === '/api/logout') {
      const t = token(req);

      if (t) {
        await db.query(
          'DELETE FROM sessions WHERE token = $1',
          [sha(t)]
        );
      }

      return send(200, {}, '');
    }

    const ip = req.socket.remoteAddress;
    tries.set(ip, (tries.get(ip) || 0) + 1);

    if (tries.get(ip) > 20) {
      return send(429, { error: 'Too many attempts. Wait a minute.' });
    }

    let raw = '';

    for await (const c of req) {
      raw += c;
      if (raw.length > 1000) return send(413, {});
    }

    let name, password;

    try {
      ({ name, password } = JSON.parse(raw));
    } catch {
      return send(400, { error: 'Bad request' });
    }

    if (
      typeof name !== 'string' ||
      !/^\w{3,16}$/.test(name) ||
      typeof password !== 'string' ||
      password.length < 6 ||
      Buffer.byteLength(password) > 72
    ) {
      return send(400, {
        error: 'Username: 3 to 16 letters, digits or _. Password: 6 to 72 characters.'
      });
    }

    let row;

    if (req.url === '/api/register') {
      const hash = await bcrypt.hash(password, 11);

      try {
        const result = await db.query(
          'INSERT INTO users(name, hash) VALUES($1, $2) RETURNING id, name',
          [name, hash]
        );

        row = result.rows[0];
      } catch (e) {
        if (e.code === '23505') {
          return send(409, { error: 'That username is taken.' });
        }

        throw e;
      }
    } else if (req.url === '/api/login') {
      const result = await db.query(
        'SELECT * FROM users WHERE LOWER(name) = LOWER($1)',
        [name]
      );

      row = result.rows[0];

      if (!row || !await bcrypt.compare(password, row.hash)) {
        return send(401, { error: 'Wrong username or password.' });
      }
    } else {
      return send(404, {});
    }

    const t = randomBytes(32).toString('hex');

    await db.query(
      'INSERT INTO sessions(token, user_id, expires) VALUES($1, $2, $3)',
      [sha(t), row.id, Date.now() + AGE * 1000]
    );

    return send(200, { name: row.name }, t);

  } catch (error) {
    console.error('Auth error:', error);
    return send(500, { error: 'Internal server error.' });
  }
}