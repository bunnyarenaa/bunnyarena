let panel, timer;
const el = (tag, parent, props = {}) => { const e = Object.assign(document.createElement(tag), props); parent?.append(e); return e; };
const call = (body) => fetch('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(refresh);

function build() {
  el('style', document.head, { textContent: `#admin{position:fixed;inset:0;z-index:25;background:#000d;display:grid;place-items:center}
#admin .box{width:min(900px,96vw);max-height:92vh;overflow:auto;background:#07030c;border:1px solid #9d00ff;box-shadow:0 0 50px #9d00ff66;text-align:left}
#admin header{padding:12px 18px;display:flex;justify-content:space-between;align-items:center;font:italic 700 22px 'Chakra Petch',system-ui;background:linear-gradient(90deg,#9d00ff,#2a0046)}
#admin section{padding:14px 18px}#admin h3{color:#c77dff;margin-bottom:6px}#admin table{width:100%;border-collapse:collapse}#admin td{padding:3px 6px;border-bottom:1px solid #2a1540}
#admin button{width:auto;font-size:13px;padding:4px 9px;margin:1px;clip-path:none;background:#2a1540;color:#fff}#admin button.on{background:#9d00ff}#admin button.x{background:#7a1020}#admin input,#admin select{width:auto;font-size:14px;padding:6px;background:#160a24;color:#fff}` });
  panel = el('div', document.body, { id: 'admin', hidden: true });
  panel.onclick = e => { if (e.target === panel) close(); };
}
const close = () => { panel.hidden = true; clearInterval(timer); };

async function refresh() {
  const r = await fetch('/api/admin/state');
  if (!r.ok) return close();
  const s = await r.json(), box = el('div', null, { className: 'box' });
  const head = el('header', box, { textContent: `Admin panel · up ${Math.floor(s.uptime / 60)} min` });
  el('button', head, { textContent: 'Close', onclick: close });
  const tools = el('section', box); el('h3', tools, { textContent: 'Announcement and rooms' });
  const text = el('input', tools, { placeholder: 'Message', maxLength: 140 }), room = el('select', tools);
  for (const m of ['all', ...Object.keys(s.rooms)]) el('option', room, { value: m, textContent: m });
  el('button', tools, { textContent: 'Send', onclick: () => text.value && call({ type: 'announce', text: text.value, room: room.value }) });
  for (const m of Object.keys(s.rooms)) el('button', tools, { textContent: `Reset ${m} scores`, onclick: () => call({ type: 'reset', room: m }) });
  for (const [m, list] of Object.entries(s.rooms)) {
    const sec = el('section', box); el('h3', sec, { textContent: `${m.toUpperCase()} · ${list.length} online` });
    const t = el('table', sec);
    for (const p of list) {
      const tr = t.insertRow();
      tr.insertCell().textContent = p.name; tr.insertCell().textContent = `${p.k} / ${p.d}`; tr.insertCell().textContent = p.dead ? 'dead' : `${p.hp} hp`;
      const c = tr.insertCell();
      for (const [label, type, cls] of [['Rapid ' + (p.rapid ? 'ON' : 'off'), 'rapid', p.rapid ? 'on' : ''], ['Heal', 'heal'], ['Ammo', 'ammo'], ['Respawn', 'respawn'], ['Kill', 'kill', 'x'], ['Kick', 'kick', 'x']])
        el('button', c, { textContent: label, className: cls || '', onclick: () => call({ type, id: p.id }) });
    }
  }
  const acc = el('section', box); el('h3', acc, { textContent: `Accounts · ${s.accounts.length}` });
  const t = el('table', acc);
  for (const a of s.accounts) {
    const tr = t.insertRow(); tr.insertCell().textContent = a.name + (a.banned ? ' (banned)' : '');
    const c = tr.insertCell();
    el('button', c, { textContent: a.banned ? 'Unban' : 'Ban', className: a.banned ? '' : 'x', onclick: () => call({ type: a.banned ? 'unban' : 'ban', name: a.name }) });
    el('button', c, { textContent: 'Delete', className: 'x', onclick: () => confirm(`Delete ${a.name}?`) && call({ type: 'delete', name: a.name }) });
  }
  const old = panel.firstChild, scroll = old?.scrollTop || 0;
  panel.replaceChildren(box); box.scrollTop = scroll;
}

export function openAdmin() {
  if (!panel) build();
  panel.hidden = false; refresh();
  clearInterval(timer); timer = setInterval(() => { if (!panel.querySelector('input:focus')) refresh(); }, 3000);
}
