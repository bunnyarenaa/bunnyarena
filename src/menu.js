import { openAdmin } from './admin.js';
const $ = id => document.getElementById(id);
export const hvh = { aimbot: false, autofire: false, autowall: true, select: 'crosshair', hitbox: 'head', fov: 60, smooth: 5, strafe: false, groundstrafe: true, strength: 5, aa: 'off', spin: 15, silent: false, mindmg: 1, autoscope: false, jitter: 40, esp: false, box: true, names: true, health: true, distance: true, lines: false, chams: false, third: false, thirddist: 4, viewfov: 90, watermark: true, hitlog: true, fakeYaw: 90, fakePitch: 45 };
try { Object.assign(hvh, JSON.parse(localStorage.getItem('hvh'))); } catch {}
const post = (path, body = {}) => fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function initMenu(play, resume) {
  let user = '';
  const signedIn = u => { user = u.name; $('adminbtn').hidden = !u.admin; $('pwbtn').hidden = false; $('who').textContent = u.name; $('auth').hidden = true; $('modes').hidden = $('logout').hidden = false; };
  fetch('/api/me').then(async r => ($('loading').hidden = true) && r.ok ? signedIn(await r.json()) : ($('auth').hidden = false));
  $('auth').onsubmit = async e => {
    e.preventDefault();
    const r = await post(e.submitter?.value || 'login', { name: $('user').value, password: $('pass').value });
    const body = await r.json();
    if (r.ok) { $('pass').value = ''; signedIn(body); } else $('err').textContent = body.error;
  };
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => {
    const mode = b.dataset.mode;
    $('modes').hidden = true; $('pause').hidden = false;
    play(user, mode);
  };
  $('adminbtn').onclick = openAdmin;
  $('pwbtn').onclick = () => { $('pwform').hidden = !$('pwform').hidden; $('pwmsg').textContent = ''; };
  $('pwcancel').onclick = () => { $('pwform').hidden = true; $('pwform').reset(); };
  $('pwform').onsubmit = async e => {
    e.preventDefault();
    if ($('pwnew').value !== $('pwnew2').value) return ($('pwmsg').textContent = 'The new passwords do not match.');
    const r = await post('password', { current: $('pwcur').value, next: $('pwnew').value });
    const b = await r.json().catch(() => ({}));
    $('pwmsg').textContent = r.ok ? 'Password changed. Other devices were logged out.' : b.error || 'Something went wrong.';
    if (r.ok) $('pwform').reset();
  };
  $('resume').onclick = resume;
  $('change').onclick = () => location.reload();
  $('logout').onclick = async () => { await post('logout'); location.reload(); };
}
