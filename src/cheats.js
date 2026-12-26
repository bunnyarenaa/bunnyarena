import { hvh } from './menu.js';
import { makePlayer } from './models.js';

const tabs = {
  Rage: [['aimbot', 'Aimbot'], ['silent', 'Silent aim'], ['autofire', 'Auto fire'], ['autowall', 'Autowall'], ['autoscope', 'Auto scope'],
    ['select', 'Target', { crosshair: 'Closest to crosshair', distance: 'Nearest', health: 'Lowest health' }], ['hitbox', 'Hitbox', { head: 'Head', body: 'Body' }],
    ['fov', 'Aim FOV', 5, 360], ['smooth', 'Smoothing', 1, 30], ['mindmg', 'Minimum damage', 1, 100]],
  'Anti-aim': [['aa', 'Mode', { off: 'Off', spin: 'Spin', jitter: 'Jitter', fake: 'Fake yaw and pitch', reverse: 'Look down, shoot back' }],
    ['spin', 'Spin speed', 2, 30], ['jitter', 'Jitter angle', 5, 90], ['fakeYaw', 'Fake yaw', -180, 180], ['fakePitch', 'Fake pitch', -89, 89]],
  Visuals: [['esp', 'ESP'], ['box', 'Boxes'], ['names', 'Names'], ['health', 'Health bars'], ['distance', 'Distance'], ['lines', 'Snaplines'], ['chams', 'Chams'],
    ['third', 'Third person (V)'], ['thirddist', 'Camera distance', 2, 8], ['viewfov', 'View FOV', 60, 120]],
  Misc: [['strafe', 'Auto strafe (instant)'], ['groundstrafe', 'Instant ground strafe'], ['strength', 'Strafe strength', 1, 10], ['watermark', 'Watermark'], ['hitlog', 'Hit log']],
};
const el = (tag, parent, props) => { const e = Object.assign(document.createElement(tag), props); parent.append(e); return e; };
const save = () => { try { localStorage.setItem('hvh', JSON.stringify(hvh)); } catch {} };

export function initCheats(T, scene, camera, others, active, lock, game, smoke) {
  el('style', document.head, { textContent: `#rage{position:fixed;z-index:15;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,94vw);max-height:90vh;overflow:auto;background:#07030cf5;border:1px solid #9d00ff;box-shadow:0 0 50px #9d00ff66;text-align:left}
#rage header{padding:12px 18px;font-style:italic;font-weight:700;font-size:22px;background:linear-gradient(90deg,#9d00ff,#2a0046)}#rage nav{display:flex}
#rage nav button{width:auto;flex:1;clip-path:none;font-size:15px;padding:9px;background:#12081c;border-bottom:2px solid #2a1540}#rage nav button.on{border-color:#9d00ff;color:#c77dff}
#rage section{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px 26px;padding:18px}#rage input,#rage select{width:130px;padding:0;accent-color:#9d00ff;background:#160a24;color:#fff}#rage input[type=checkbox]{width:18px;height:18px}
body.rage #menu,body.rage #mute{display:none}#esp{position:fixed;inset:0;pointer-events:none}
#water{position:fixed;right:18px;bottom:130px;padding:6px 12px;background:#07030cdd;border-top:2px solid #9d00ff}#log{position:fixed;left:18px;top:55%;color:#d9a8ff;white-space:pre;text-shadow:0 1px 3px #000}` });
  const canvas = el('canvas', document.body, { id: 'esp' }), g = canvas.getContext('2d');
  const water = el('div', document.body, { id: 'water', hidden: true }), log = el('div', document.body, { id: 'log' });
  const menu = el('div', document.body, { id: 'rage', hidden: true });
  el('header', menu, { textContent: 'BunnyArena HvH' });
  const nav = el('nav', menu), body = el('section', menu);
  function show(tab) {
    body.replaceChildren();
    for (const b of nav.children) b.className = b.textContent === tab ? 'on' : '';
    for (const [key, text, a, z] of tabs[tab]) {
      const row = el('label', body, { textContent: text });
      let input;
      if (typeof a === 'object') { input = el('select', row); for (const [value, t] of Object.entries(a)) el('option', input, { value, textContent: t }); input.value = hvh[key]; }
      else if (a === undefined) input = el('input', row, { type: 'checkbox', checked: hvh[key] });
      else input = el('input', row, { type: 'range', min: a, max: z, value: hvh[key] });
      input.oninput = () => { hvh[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? +input.value : input.value; save(); };
    }
  }
  for (const t of Object.keys(tabs)) el('button', nav, { textContent: t }).onclick = () => show(t);
  const open = on => { menu.hidden = !on; document.body.classList.toggle('rage', on); };
  addEventListener('keydown', e => {
    if (e.code !== 'ShiftRight' || e.repeat || !active()) return;
    if (menu.hidden) { open(true); show('Rage'); document.exitPointerLock(); }
    else { open(false); lock(); }
  });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === game) open(false); });

  const cham = new T.MeshBasicMaterial({ color: 0xb44cff, depthTest: false, transparent: true, opacity: 0.6 });
  let self, last = performance.now(), fps = 60;
  const project = (p, y) => { const v = new T.Vector3(p.x, p.y + y, p.z).project(camera); return v.z < 1 && [(v.x + 1) / 2 * canvas.width, (1 - v.y) / 2 * canvas.height]; };

  const api = {
    owner: false,
    log(text) {
      if (!hvh.hitlog) return;
      const line = el('p', log, { textContent: text }); setTimeout(() => line.remove(), 3500);
    },
    update(me, third, visual, weapon) {
      if (!active()) return;
      if (self && self.owner !== api.owner) { scene.remove(self.root); self = null; }   // rebuild once we know we are the owner
      if (!self) {
        self = makePlayer('', 0xd9541e, api.owner); self.owner = api.owner; scene.add(self.root);
        const seen = new Map();
        self.root.traverse(o => { if (o.isMesh) { if (!seen.has(o.material)) seen.set(o.material, Object.assign(o.material.clone(), { transparent: true, opacity: 0.35, depthWrite: false })); o.material = seen.get(o.material); } });
      }
      if (self.halo) { const t = performance.now(); self.halo.position.y = 2.08 + Math.sin(t * 0.003) * 0.03; self.halo.rotation.y += 0.03; }
      if (!!self.smoking !== !!me.smoking) { self.smoking = !!me.smoking; self.setSmoking(self.smoking); }
      if (third && self.smoking) smoke.wisp(self, self.cig.userData.tip, performance.now());
      self.root.visible = third; self.root.scale.y = me.c ? 0.72 : 1;
      self.root.position.set(me.x, me.y, me.z); self.root.rotation.y = visual.yaw; self.upper.rotation.x = visual.pitch * 0.8;
      self.gun.visible = weapon === 1; self.knife.visible = weapon === 3;

      const now = performance.now(); fps += (1000 / Math.max(1, now - last) - fps) * 0.05; last = now;
      water.hidden = !hvh.watermark; water.textContent = `BunnyArena | HvH | ${Math.round(fps)} fps`;
      canvas.width = innerWidth; canvas.height = innerHeight;
      camera.updateMatrixWorld();
      g.font = '600 12px system-ui'; g.textAlign = 'center'; g.lineWidth = 1.5;
      for (const o of others.values()) {
        o.root.traverse(m => {
          if (!m.isMesh) return;
          m.userData.orig ??= m.material;
          m.material = hvh.chams ? cham : m.userData.orig;
        });
        if (!hvh.esp || !o.root.visible) continue;
        const p = o.root.position, feet = project(p, 0), head = project(p, 2 * o.root.scale.y);
        if (!feet || !head) continue;
        const h = feet[1] - head[1], w = h * 0.45, x = head[0] - w / 2, y = head[1];
        g.strokeStyle = '#b44cff'; g.fillStyle = '#fff';
        if (hvh.box) g.strokeRect(x, y, w, h);
        if (hvh.names) g.fillText(o.name, head[0], y - 5);
        if (hvh.distance) g.fillText(`${Math.round(Math.hypot(p.x - me.x, p.z - me.z))} m`, head[0], feet[1] + 14);
        if (hvh.health) { g.fillStyle = '#000a'; g.fillRect(x - 7, y, 4, h); g.fillStyle = '#5f8'; g.fillRect(x - 7, y + h * (1 - o.hp / 100), 4, h * o.hp / 100); }
        if (hvh.lines) { g.beginPath(); g.moveTo(canvas.width / 2, canvas.height); g.lineTo(feet[0], feet[1]); g.stroke(); }
      }
    },
  };
  return api;
}
