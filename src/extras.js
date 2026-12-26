import { preview, openCase } from './preview.js';
import { CRATES, ITEMS, XMAS, MISSIONS } from '../shared/cosmetics.js';
export const opts = { blur: 0, sky: '#ffffff', map: '#ffffff', hitsound: 'default' };
try { Object.assign(opts, JSON.parse(localStorage.getItem('extras'))); } catch {}

export function initExtras(onProfile, onOpts, beep) {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const small = 'width:auto;font-size:15px;padding:6px 14px;';
  const panel = el('div', { hidden: true, className: 'panel' });
  panel.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:16px;max-width:560px';
  const btn = (text, click) => el('button', { type: 'button', textContent: text, onclick: click, style: small });
  let data, msg = '';
  const timer = el('b'), tick = () => {
    const s = Math.max(0, Math.floor((XMAS.ends - Date.now()) / 1000)), two = n => String(n).padStart(2, '0');
    timer.textContent = s ? `Ends in ${Math.floor(s / 86400)}d ${two(Math.floor(s / 3600) % 24)}h ${two(Math.floor(s / 60) % 60)}m ${two(s % 60)}s` : 'Christmas crate ended';
  };
  tick(); setInterval(tick, 1000);
  async function call(path, body) {
    const r = await fetch('/api/p/' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      data = j; msg = j.message || ''; onProfile(j);
      const got = ITEMS.find(i => i.id === j.got); if (got) { msg = ''; openCase(got, got.crate, beep); }
    } else msg = j.error || 'Something went wrong.';
    draw();
  }
  const set = (k, v) => { opts[k] = v; try { localStorage.setItem('extras', JSON.stringify(opts)); } catch {} onOpts(); };
  const row = (text, input) => el('label', {}, text, input);
  const input = (props, key) => el('input', { ...props, value: opts[key], oninput: e => set(key, props.type === 'range' ? +e.target.value : e.target.value) });
  function draw() {
    if (!data) return;
    const email = el('input', { type: 'email', value: data.email, placeholder: 'E-mail (optional)' });
    const sound = el('select', { onchange: e => set('hitsound', e.target.value) }, ...['default', 'click', 'bell', 'bass'].map(v => el('option', { textContent: v })));
    sound.value = opts.hitsound;
    panel.replaceChildren(
      el('b', { textContent: `${data.coins} coins · ${data.kills} kills · ${data.luck}x luck` }), el('p', { textContent: msg }),
      preview(data),
      el('b', { textContent: 'Daily missions' }), ...MISSIONS.map(m => { const n = Math.min(m.goal, data.daily[m.type] || 0); return el('div', { textContent: `${n >= m.goal ? '✓ ' : ''}${m.text}: ${n}/${m.goal} (+${m.coins} coins)` }); }),
      ...Object.entries(CRATES).map(([id, c]) => {
        const left = Math.floor(data.kills / c.kills) - (data.opened[id] || 0);
        return btn(left > 0 ? `Open ${c.name} crate (${left})` : `${c.name} crate: ${c.kills - data.kills % c.kills} kills to go`, () => call('crate', { crate: id }));
      }),
      ...(Date.now() < XMAS.ends ? [el('div', {}, `Christmas crate · ${data.flakes} snowflakes · `, timer, ' ',
        btn(`1 snowflake (${XMAS.rate} coins)`, () => call('flakes', { n: 1 })), btn(`10 snowflakes (${XMAS.rate * 10} coins)`, () => call('flakes', { n: 10 })),
        btn(`Open Christmas crate (${XMAS.price} snowflakes)`, () => call('xmas', {})))] : []),
      ...['hat', 'face', 'body', 'back', 'awp', 'knife'].map(slot => el('div', {}, `${slot.toUpperCase()}: `, btn(`${data.equip[slot] ? '' : '✓ '}Default`, () => call('equip', { slot, id: null })),
        ...ITEMS.filter(i => i.slot === slot && data.items.includes(i.id)).map(i => btn(`${data.equip[slot] === i.id ? '✓ ' : ''}${i.name}`, () => call('equip', { slot, id: i.id }))))),
      email, btn('Save e-mail', () => call('email', { email: email.value })),
      row('Motion blur (may cause motion sickness)', input({ type: 'range', min: 0, max: 1, step: 0.05 }, 'blur')),
      row('HvH sky color', input({ type: 'color' }, 'sky')), row('HvH map color', input({ type: 'color' }, 'map')), row('HvH hitsound', sound));
    if (data.admin) {
      const f = ['Username', 'Kills', 'Coins'].map(p => el('input', { placeholder: p }));
      const item = el('select', {}, el('option', { value: '', textContent: 'No item' }), ...ITEMS.map(i => el('option', { value: i.id, textContent: `${i.slot} ${i.name}` })));
      const lk = el('input', { type: 'number', min: 0, step: 'any', value: data.luck });
      panel.append(el('b', { textContent: 'Luck for everyone (admin)' }), lk, btn('Set luck', () => call('luck', { luck: lk.value })));
      const pick = list => el('select', {}, ...list.map(v => el('option', { textContent: v })));
      const bm = pick(['hvh', 'ffa', 'teams']), bl = pick(['easy', 'medium', 'hacker']), bn = el('input', { type: 'number', min: 0, max: 12, value: 3 });
      panel.append(el('b', { textContent: 'Bots (admin): mode, level, how many (0 removes)' }), bm, bl, bn, btn('Set bots', () => call('bots', { mode: bm.value, level: bl.value, count: bn.value })));
      panel.append(el('b', { textContent: 'Give (admin)' }), ...f, item, btn('Give', () => call('give', { name: f[0].value, kills: f[1].value, coins: f[2].value, item: item.value })));
    }
  }
  const toggle = () => { panel.hidden = !panel.hidden; if (!panel.hidden) { msg = ''; call('me'); } };
  for (const id of ['modes', 'pause']) document.getElementById(id).append(btn('Locker & settings', toggle));
  document.getElementById('pause').after(panel);
  return { refresh: () => call('me') };
}
