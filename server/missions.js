import { q } from './auth.js';
import { MISSIONS } from '../shared/cosmetics.js';
const queue = new Map();
export async function daily(id) {
  const [r] = await q('SELECT daily FROM users WHERE id = ?', [id]);
  const day = new Date().toISOString().slice(0, 10), d = JSON.parse(r.daily || '{}');
  return d.day === day ? d : { day, n: {} };
}
// One update at a time per player, so quick kills are not lost
export function progress(s, head, knife) {
  const id = s.data.user.id;
  const next = (queue.get(id) || Promise.resolve()).then(async () => {
    const d = await daily(id);
    for (const m of MISSIONS) {
      if (!{ kill: true, head, knife }[m.type]) continue;
      d.n[m.type] = (d.n[m.type] || 0) + 1;
      if (d.n[m.type] !== m.goal) continue;
      await q('UPDATE users SET coins = coins + ? WHERE id = ?', [m.coins, id]);
      s.emit('mission', m);
    }
    await q('UPDATE users SET daily = ? WHERE id = ?', [JSON.stringify(d), id]);
  }).catch(console.error);
  queue.set(id, next);
}
