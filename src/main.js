import * as THREE from 'three';
import { io } from 'socket.io-client';
import { C, aim } from '../shared/config.js';
import { makeViewAWP, makeViewKnife, makePlayer, olive, steel } from './models.js';
import { buildWorld, buildHvh } from './world.js';
import { DUST, HVH, bounds, trace, slab } from '../shared/maps.js';
import { hvh, initMenu } from './menu.js';
import { ctx, master, music } from './audio.js';
import { initCheats } from './cheats.js';
import { createSmoke } from './smoke.js';
import { initExtras, opts } from './extras.js';
import { ITEMS } from '../shared/cosmetics.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 1500);
camera.rotation.order = 'YXZ'; scene.add(camera);
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const world = buildWorld(THREE, renderer, scene);
const awp = makeViewAWP(), knife = makeViewKnife(); camera.add(awp.root, knife.root);
// Own materials for the first-person weapons, so skins do not change other players
const own = (view, base) => { const m = base.clone(); view.root.traverse(o => { if (o.isMesh && o.material === base) o.material = m; }); return m; };
const skins = { awp: own(awp, olive), knife: own(knife, steel) };
const composer = new EffectComposer(renderer), blurPass = new AfterimagePass();
composer.addPass(new RenderPass(scene, camera)); composer.addPass(blurPass); composer.addPass(new OutputPass());
addEventListener('resize', () => composer.setSize(innerWidth, innerHeight)); composer.setSize(innerWidth, innerHeight);
let hvhMats, inspectAt = -1e9, slash = 1;
function applyOpts() {
  blurPass.uniforms.damp.value = opts.blur * 0.85;
  if (!hvhMats) return;
  world.tint(opts.sky);
  for (const m of Object.values(hvhMats)) m.color.set(opts.map);
}
function applySkins(p) {
  knife.kara.visible = p.equip.knife === 'knife_karambit'; knife.blade.visible = !knife.kara.visible;
  for (const [slot, m] of Object.entries(skins)) {
    const item = ITEMS.find(i => i.id === p.equip[slot]), base = slot === 'awp' ? olive : steel;
    m.copy(base); if (item) { m.map = null; m.color.set(item.color); m.metalness = item.metal; }
    m.needsUpdate = true;
  }
}
const extras = initExtras(p => { applySkins(p); socket.connected && socket.emit('look'); }, applyOpts, (f, d, v) => sound(f, d, v, 'square')); applyOpts();
const flash = new THREE.PointLight(0xffb040, 0, 12); flash.position.set(0.2, -0.1, -1.6); camera.add(flash);
let vx = 0, vz = 0, acc = 0, swayX = 0, swayY = 0, dip = 0, prevWeapon = 1;
const socket = io({ autoConnect: false }), keys = {}, others = new Map(), snaps = [];
const me = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, mag: 10, res: 30, dead: false, smoking: false };
let mode = '', walls = [], team = null, target = null, fakeAim = { yaw: 0, pitch: 0 }, name = '', weapon = 1, scoped = false, next = 0, reloadEnd = 0, swing = -1e9, shotAt = -1e9, drawAt = 0, offset = null, shownT = 0, lastSend = 0, walk = 0, audio;
const locked = () => document.pointerLockElement === renderer.domElement;

function sound(freq, dur, vol, type = 'sawtooth') {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(30, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}

// Custom AWP shot sound: put awp.mp3, awp.ogg or awp.wav in public/sounds. Falls back to the built-in synth.
let shotBuf;
async function loadShot() {
  for (const ext of ['mp3', 'ogg', 'wav']) {
    try {
      const r = await fetch(`/sounds/awp.${ext}`);
      if (!r.ok || r.headers.get('content-type')?.includes('text/html')) continue;
      shotBuf = await ctx.decodeAudioData(await r.arrayBuffer()); return;
    } catch {}
  }
}
function shotSound(near, far) {
  if (!shotBuf) return sound(near ? 220 : 180, 0.5, near ? 0.3 : far);
  const s = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = near ? 0.9 : Math.min(0.6, far * 3); s.buffer = shotBuf; s.connect(g).connect(master); s.start();
}
const lock = () => renderer.domElement.requestPointerLock()?.catch?.(() => {});
initMenu((user, m) => {
  audio = ctx; ctx.resume(); music(false); loadShot();
  name = user; mode = m;
  if (m === 'hvh') { walls = HVH; hvhMats = buildHvh(THREE, scene); applyOpts(); }
  else { walls = DUST; buildHvh(THREE, scene, DUST, false); }
  extras.refresh();
  socket.connect(); lock();
}, lock);
const smoke = createSmoke(THREE, scene);
let sm = 0, smokeT = 0, dragPrev = 0;
const cheats = initCheats(THREE, scene, camera, others, () => mode === 'hvh', lock, renderer.domElement, smoke);
const reverse = () => mode === 'hvh' && hvh.aa === 'reverse';
const realAim = () => reverse() ? fakeAim : me;
document.addEventListener('pointerlockchange', () => {
  $('menu').hidden = locked();
  if (!locked()) { scoped = false; for (const k in keys) keys[k] = false; }
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (!locked()) return;
  const s = 0.0022 * camera.fov / 75;
  swayX = Math.max(-0.04, Math.min(0.04, swayX - e.movementX * 0.00012));
  swayY = Math.max(-0.03, Math.min(0.03, swayY + e.movementY * 0.00012));
  fakeAim.yaw -= e.movementX * s;
  me.yaw -= e.movementX * s;
  me.pitch = Math.max(-1.55, Math.min(1.55, me.pitch - e.movementY * s));
});
addEventListener('mousedown', e => {
  if (!locked() || me.dead) return;
  if (e.button === 2 && weapon === 1 && !reloadEnd) scoped = !scoped;
  if (e.button === 0) attack();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('keydown', e => {
  if (!locked()) return;
  keys[e.code] = true;
  if (e.code === 'Digit1') equip(1);
  if (e.code === 'Digit3') equip(3);
  if (e.code === 'KeyR') reload();
  if (e.code === 'KeyV' && mode === 'hvh') hvh.third = !hvh.third;
  if (e.code === 'KeyJ' && !me.dead) { me.smoking = !me.smoking; smokeT = performance.now() - 3000; }
  if (e.code === 'KeyF' && weapon === 3) inspectAt = performance.now();
  if (e.code === 'Space') e.preventDefault();
});

function equip(w) {
  if (w === weapon || me.dead) return;
  prevWeapon = weapon; weapon = w; scoped = false; reloadEnd = 0; drawAt = performance.now();
  next = Math.max(next, drawAt + C.DRAW);
  socket.emit('weapon', w);
}
function reload() {
  if (me.dead || weapon !== 1 || reloadEnd || me.mag >= C.AWP.mag || me.res < 1) return;
  reloadEnd = performance.now() + C.AWP.reload; scoped = false;
  socket.emit('reload');
}
function visual() {
  const a = mode === 'hvh' ? hvh.aa : 'off';
  if (a === 'jitter') return { yaw: me.yaw + Math.PI + (Math.random() < 0.5 ? -1 : 1) * hvh.jitter * Math.PI / 180, pitch: -1.2 };
  if (a === 'spin') return { yaw: performance.now() / 1000 * hvh.spin % (Math.PI * 2), pitch: 0 };
  if (a === 'fake') return { yaw: me.yaw + hvh.fakeYaw * Math.PI / 180, pitch: hvh.fakePitch * Math.PI / 180 };
  if (a === 'reverse') return { yaw: me.yaw, pitch: 0 };
  return { yaw: me.yaw, pitch: me.pitch };
}
const sendMove = () => socket.emit('move', { x: me.x, y: me.y, z: me.z, c: me.c, s: me.smoking, ...visual() });
function attack() {
  const now = performance.now();
  if (now < next || reloadEnd) return;
  if (weapon === 1 && me.mag < 1 && !me.rapid) return reload();
  sendMove();
  const a = (mode === 'hvh' && hvh.silent && target) || realAim();
  socket.emit('fire', { yaw: a.yaw, pitch: a.pitch, t: shownT });
  if (weapon === 1) { if (!me.rapid) me.mag--; next = now + (me.rapid ? C.RAPID : C.AWP.cycle); shotAt = now; shotSound(true); }
  else { next = now + C.KNIFE.cycle; swing = now; slash = -slash; inspectAt = -1e9; sound(600, 0.15, 0.08); }
}

socket.on('connect', () => { if (name) socket.emit('join', mode); });
socket.on('announce', t => { const a = document.getElementById('announce'); a.textContent = t; a.hidden = false; clearTimeout(a.t); a.t = setTimeout(() => { a.hidden = true; }, 6000); });
socket.on('kicked', () => { $('msg').textContent = 'You were removed by an admin'; setTimeout(() => location.reload(), 2500); });
socket.on('connect_error', () => location.reload());
socket.on('disconnect', () => { snaps.length = 0; offset = null; $('msg').textContent = 'Connection lost. Reconnecting…'; });
socket.on('spawn', s => {
  vx = vz = acc = 0; prevWeapon = 1; me.c = false; me.smoking = false;
  fakeAim = { yaw: s.yaw + Math.PI, pitch: 0 };
  Object.assign(me, { x: s.x, y: 0, z: s.z, vy: 0, yaw: s.yaw, pitch: 0, dead: false });
  weapon = 1; scoped = false; reloadEnd = 0; next = 0; $('msg').textContent = '';
});
socket.on('correct', p => { Object.assign(me, p); vx = vz = me.vy = 0; });
socket.on('me', s => { if (s.mag > me.mag) reloadEnd = 0; Object.assign(me, s); });
socket.on('died', d => { me.dead = true; scoped = false; $('msg').textContent = `Eliminated by ${d.by}`; });
socket.on('hit', h => {
  $('mark').textContent = h.wall ? `✕ wallbang ${h.dmg}` : '✕'; $('mark').style.color = h.kill ? '#f43' : h.head ? '#fc3' : '#fff';
  const hs = mode === 'hvh' ? opts.hitsound : 'default';
  if (hs === 'click') sound(2600, 0.04, 0.2, 'square'); else if (hs === 'bell') sound(h.head ? 2100 : 1700, 0.35, 0.12, 'sine'); else if (hs === 'bass') sound(200, 0.18, 0.4, 'triangle');
  else sound(h.head ? 1400 : 900, 0.1, 0.15);
  if (mode === 'hvh') cheats.log(`Hit ${h.head ? 'head' : 'body'} for ${h.dmg}${h.wall ? ' through wall' : ''}${h.kill ? ', killed' : ''}`);
  setTimeout(() => { $('mark').textContent = ''; }, 180);
});
socket.on('reward', n => { $('mark').textContent = `+${n} coins`; setTimeout(() => { $('mark').textContent = ''; }, 700); });
socket.on('mission', m => { $('msg').textContent = `Mission done: ${m.text} (+${m.coins} coins)`; setTimeout(() => { if (!me.dead) $('msg').textContent = ''; }, 2500); });
socket.on('kill', k => {
  const p = document.createElement('p');
  p.textContent = `${k.killer}  [${k.w === 1 ? 'AWP' : 'Bayonet'}${k.head ? ', headshot' : ''}${k.wall ? ', wallbang' : ''}]  ${k.victim}`;
  $('feed').append(p); setTimeout(() => p.remove(), 5000);
});
socket.on('board', ({ list, score }) => {
  team = list.find(p => p.id === socket.id)?.team ?? null;
  const mine = list.find(p => p.id === socket.id);
  if (mine?.owner) cheats.owner = true;
  const ids = new Set(list.map(p => p.id));
  for (const [id, o] of others) if (!ids.has(id)) { scene.remove(o.root); others.delete(id); }
  const table = document.createElement('table');
  const row = cells => { const tr = table.insertRow(); for (const c of cells) tr.insertCell().textContent = c; };
  row(['Player', 'Kills', 'Deaths']);
  if (score) row([`Blue ${score[0]}`, `Red ${score[1]}`, team ? 'You: Red' : 'You: Blue']);
  for (const p of list.sort((a, b) => b.k - a.k || a.d - b.d)) {
    row([p.name + (p.owner ? ' [OWNER]' : ''), p.k, p.d]);
    const worn = JSON.stringify(p.look || {}), old = others.get(p.id);
    if (old && old.worn !== worn) { scene.remove(old.root); others.delete(p.id); }
    if (p.id !== socket.id && !others.has(p.id)) { const o = makePlayer(p.name, p.team === 0 ? 0x2878e0 : p.team === 1 ? 0xd93030 : undefined, p.owner, p.look || {}); o.worn = worn; o.team = p.team; o.name = p.name; o.root.visible = false; scene.add(o.root); others.set(p.id, o); }
  }
  $('board').replaceChildren(table);
});
socket.on('snap', s => {
  const o = s.t - performance.now();
  offset = offset === null || o > offset ? o : offset + (o - offset) * 0.02;
  s.map = new Map(s.list.map(p => [p[0], p]));
  snaps.push(s); if (snaps.length > 40) snaps.shift();
});
socket.on('shot', s => {
  let from;
  if (s.id === socket.id) from = camera.localToWorld(new THREE.Vector3(scoped ? 0 : 0.2, -0.15, -1.2));
  else {
    const o = others.get(s.id);
    if (!o) return;
    from = o.root.position.clone().setY(o.root.position.y + 1.4);
    if (s.w === 1) shotSound(false, Math.min(0.2, 4 / from.distanceTo(camera.position)));
  }
  if (s.w !== 1) return;
  world.impact(s.end); s.marks.forEach(m => world.impact(m));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(...s.end)]), new THREE.LineBasicMaterial({ color: 0xffe28a }));
  scene.add(line);
  setTimeout(() => { scene.remove(line); line.geometry.dispose(); line.material.dispose(); }, 90);
});

function updateOthers(dt) {
  if (!snaps.length) return;
  shownT = performance.now() + offset - 100;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i - 1].t >= shownT) i--;
  const b = snaps[i], a = snaps[i - 1] || b;
  const f = a === b ? 1 : Math.max(0, Math.min(1, (shownT - a.t) / (b.t - a.t)));
  walk += dt * 10;
  for (const [id, o] of others) {
    const q = b.map.get(id), p = a.map.get(id) || q;
    o.root.visible = !!q && !q[7];
    o.hp = q?.[8];
    const smk = !!q?.[10];
    if (smk !== !!o.smoking) { o.smoking = smk; o.setSmoking(smk); }
    if (smk) smoke.wisp(o, o.cig.userData.tip, performance.now());
    if (o.halo) { const t = performance.now(); o.halo.position.y = 2.08 + Math.sin(t * 0.003) * 0.03; o.halo.rotation.y += dt * 2; o.halo.rotation.z = Math.sin(t * 0.002) * 0.08; }
    o.root.scale.y = q?.[9] ? C.CROUCH : 1;
    if (!o.root.visible) continue;
    o.root.userData.fx?.(performance.now() / 1000);
    const l = n => p[n] + (q[n] - p[n]) * f;
    const air = q[2] > 0.05;
    const moving = Math.hypot(q[1] - p[1], q[3] - p[3]) > 0.02;
    o.root.position.set(l(1), l(2), l(3));
    o.root.rotation.y = p[4] + Math.atan2(Math.sin(q[4] - p[4]), Math.cos(q[4] - p[4])) * f;
    o.upper.rotation.x = l(5) * 0.8;
    const blend = Math.min(1, dt * 14);
    o.legs.forEach((leg, n) => {
      const step = walk + n * Math.PI, knee = leg.userData.knee;
      const hip = air ? 0.9 - n * 0.2 : moving ? Math.sin(step) * 0.6 : 0, bend = air ? -1.5 : moving ? -Math.max(0, Math.cos(step)) * 1.1 : 0;
      leg.rotation.x += (hip - leg.rotation.x) * blend; knee.rotation.x += (bend - knee.rotation.x) * blend;
    });
    o.gun.visible = q[6] === 1; o.knife.visible = q[6] === 3;
  }
}

// Quake-style movement: friction only on the ground, and a held jump skips it, so speed carries over
function accelerate(wx, wz, wish, accel, dt) {
  const add = wish - (vx * wx + vz * wz);
  if (add <= 0) return;
  const a = Math.min(add, accel * dt);
  vx += wx * a; vz += wz * a;
}
function move(dt) {
  const f = !!keys.KeyW - !!keys.KeyS, r = !!keys.KeyD - !!keys.KeyA;
  const [fx, , fz] = aim(me.yaw, 0), len = Math.hypot(f, r) || 1;
  const wx = (fx * f - fz * r) / len, wz = (fz * f + fx * r) / len;
  me.c = !!keys.KeyC || (!!me.c && !!hit(me.x, me.y, me.z, 1.8));
  const top = scoped ? C.SCOPED : me.c ? C.CROUCH_SPEED : C.SPEED;
  let ground = me.vy <= 0 && (me.y === 0 || !!hit(me.x, me.y - 0.02, me.z));
  if (ground && keys.Space) { me.vy = C.JUMP; ground = false; }
  if (ground && mode === 'hvh' && hvh.strafe && hvh.groundstrafe) {
    vx = wx * top; vz = wz * top;   // instant start and stop on the ground, for fast peeks
  } else if (ground) {
    const sp = Math.hypot(vx, vz), k = sp ? Math.max(0, sp - Math.max(sp, 3) * 9 * dt) / sp : 0;
    vx *= k; vz *= k;
    if (f || r) accelerate(wx, wz, top, 140, dt);
  } else if (mode === 'hvh' && hvh.strafe) {
    // Real auto strafe, no smoothing: every tick the wish direction is set to the angle that adds the most speed
    const tx = f || r ? wx : fx, tz = f || r ? wz : fz, sp = Math.hypot(vx, vz), air = hvh.strength * 18;
    if (sp < 0.5) accelerate(tx, tz, 1.3, air, dt);
    else {
      const th = Math.acos(Math.max(0, Math.min(1, (1.3 - air * dt) / sp))) * ((vx * tz - vz * tx) >= 0 ? 1 : -1);
      const dx = vx / sp, dz = vz / sp;
      accelerate(dx * Math.cos(th) - dz * Math.sin(th), dx * Math.sin(th) + dz * Math.cos(th), 1.3, air, dt);
    }
  } else if (f || r) {
    accelerate(wx, wz, 1.3, 90, dt);
    if (!r) {
      const sp = Math.hypot(vx, vz), nx = vx + wx * 14 * dt, nz = vz + wz * 14 * dt, n = Math.hypot(nx, nz);
      const keep = Math.max(sp, Math.min(top, n));
      if (n) { vx = nx / n * Math.min(n, keep); vz = nz / n * Math.min(n, keep); }
    }
  }
  const sp = Math.hypot(vx, vz), cap = scoped && ground ? C.SCOPED : C.MAXSPEED;
  if (sp > cap) { vx *= cap / sp; vz *= cap / sp; }
  const clamp = v => Math.max(-C.MAP, Math.min(C.MAP, v));
  for (const [k, v] of [['x', vx], ['z', vz]]) {
    const old = me[k]; me[k] = clamp(old + v * dt);
    const w = hit(me.x, me.y, me.z);
    if (!w) continue;
    const top = bounds(w)[1][1];
    if (top - me.y <= 0.65 && !hit(me.x, top, me.z)) me.y = top;
    else { me[k] = old; if (k === 'x') vx = 0; else vz = 0; }
  }
  me.vy -= C.GRAVITY * dt;
  const y = Math.max(0, me.y + me.vy * dt), w = hit(me.x, y, me.z);
  if (w) { if (me.vy < 0) me.y = bounds(w)[1][1]; me.vy = 0; }
  else { me.y = y; if (y === 0 && me.vy < 0) { if (me.vy < -3) dip = 0.05; me.vy = 0; } }
}
function hit(x, y, z, height = me.c ? 1.3 : 1.8) {
  return walls.find(w => { const [a, b] = bounds(w); return x + 0.35 > a[0] && x - 0.35 < b[0] && y + height > a[1] && y < b[1] - 0.001 && z + 0.35 > a[2] && z - 0.35 < b[2]; });
}

// HvH only: pick a target, steer the real aim (or a hidden one when silent), then optionally fire
function aimbot(dt) {
  target = null;
  if (mode !== 'hvh' || !hvh.aimbot || me.dead) return;
  const cur = realAim(), eye = [me.x, me.y + C.EYE * (me.c ? C.CROUCH : 1), me.z];
  let best = Infinity, pick;
  for (const o of others.values()) {
    if (!o.root.visible) continue;
    const head = hvh.hitbox === 'head';
    const p = o.root.position, x = p.x - eye[0], y = p.y + (head ? 1.7 : 1.1) * o.root.scale.y - eye[1], z = p.z - eye[2];
    const dist = Math.hypot(x, y, z), yaw = Math.atan2(-x, -z), pitch = Math.asin(y / dist);
    const dy = Math.atan2(Math.sin(yaw - cur.yaw), Math.cos(yaw - cur.yaw)), dp = pitch - cur.pitch;
    const angle = Math.hypot(dy * Math.cos(pitch), dp) * 180 / Math.PI;
    const t = trace(walls, eye, [x / dist, y / dist, z / dist], dist);
    const dmg = (weapon === 3 ? C.KNIFE.dmg : head ? C.AWP.head : C.AWP.body) * t.mult;
    if (angle > hvh.fov / 2 || dmg < hvh.mindmg || (!hvh.autowall && t.marks.length) || (weapon === 3 && dist > C.KNIFE.range)) continue;
    const rank = hvh.select === 'distance' ? dist : hvh.select === 'health' ? o.hp : angle;
    if (rank < best) { best = rank; pick = { yaw, pitch, dy, dp }; }
  }
  if (!pick) return;
  target = pick;
  let left = 0;
  if (!hvh.silent) {
    const a = hvh.smooth <= 1 ? 1 : 1 - Math.pow(1 - 1 / hvh.smooth, dt * 60);
    cur.yaw += pick.dy * a; cur.pitch += pick.dp * a;
    left = Math.hypot(pick.dy, pick.dp) * (1 - a);
  }
  if (!hvh.autofire || !locked()) return;
  if (hvh.autoscope && weapon === 1 && !reloadEnd) scoped = true;
  if (left < 0.006) attack();
}

// Purely visual: the camera is never kicked, so the AWP has no recoil
function viewmodel(now, dt) {
  const swap = Math.min(1, (now - drawAt) / C.DRAW);
  const shown = swap < 0.4 ? prevWeapon : weapon;
  const lower = swap < 0.4 ? swap / 0.4 : 1 - (swap - 0.4) / 0.6;
  awp.root.visible = !me.dead && shown === 1 && !scoped;
  knife.root.visible = !me.dead && shown === 3;
  const ease = Math.min(1, dt * 12), sp = Math.hypot(vx, vz);
  swayX += (0 - swayX) * ease; swayY += (0 - swayY) * ease; dip *= 1 - ease;
  const bobbing = me.vy === 0 ? Math.min(1, sp / C.SPEED) : 0;
  const bx = Math.sin(now * 0.011) * 0.012 * bobbing, by = -Math.abs(Math.cos(now * 0.011)) * 0.012 * bobbing;
  const t = (now - shotAt) / C.AWP.cycle;
  const kick = t < 0.35 ? Math.sin(Math.min(1, t / 0.35) * Math.PI) * (1 - t) : 0;
  const cyc = t > 0.2 && t < 0.9 ? (t - 0.2) / 0.7 : 0;
  const grab = Math.min(1, Math.sin(cyc * Math.PI) * 2.5), pull = Math.sin(Math.max(0, Math.min(1, (cyc - 0.2) / 0.6)) * Math.PI);
  const rp = reloadEnd ? Math.max(0, Math.min(1, 1 - (reloadEnd - now) / C.AWP.reload)) : 0;
  const rl = Math.sin(rp * Math.PI), out = Math.sin(Math.max(0, Math.min(1, (rp - 0.15) / 0.7)) * Math.PI);
  const breathe = Math.sin(now * 0.002) * 0.003;
  const y = -lower * 0.45 - dip + by + swayY + breathe - Math.max(-0.03, Math.min(0.03, me.vy * 0.004)), x = bx + swayX;
  awp.root.position.set(0.2 + x, -0.25 + y - rl * 0.05, -0.66 + kick * 0.09);
  awp.root.rotation.set(kick * 0.09 - lower * 0.6 + rl * 0.25 + swayY, 0.1 + swayX, cyc ? grab * 0.18 : rl * 0.5);
  const wantSmoke = me.smoking && !scoped && !me.dead;
  sm += ((wantSmoke ? 1 : 0) - sm) * Math.min(1, dt * 6);
  const ph = me.smoking ? Math.max(0, Math.min(1, (((now - smokeT) / 1000) % 5 - 3.6) / 1.2)) : 0, dr = Math.sin(ph * Math.PI);
  awp.animate(grab, pull, out, shown === 1 ? sm : 0, dr); knife.animate(shown === 3 ? sm : 0, dr);
  if (sm > 0.5 && (awp.root.visible || knife.root.visible)) {
    smoke.wisp(me, (shown === 1 ? awp : knife).cig.userData.tip, now);
    if (dragPrev < 0.85 && ph >= 0.85) {
      const f = camera.getWorldDirection(new THREE.Vector3()), p = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(f, 0.35); p.y -= 0.1;
      smoke.exhale(p, f); sound(1800, 0.5, 0.03);
    }
  }
  dragPrev = ph;
  const s = Math.min(1, (now - swing) / 350), arc = Math.sin(s * Math.PI);
  knife.root.position.set(0.24 + x - arc * 0.3, -0.2 + y, -0.45 - arc * 0.25);
  knife.root.rotation.set(0.2 - arc * 0.7 - lower * 0.6, 0.3 + arc, -arc * 0.9);
  knife.root.rotation.z *= slash; knife.root.position.x += slash < 0 ? arc * 0.25 : 0;
  // Spin around the grip: one flip on draw, two on inspect (F)
  const ease01 = v => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
  const look = (now - inspectAt) / 1600, show = look < 1 ? Math.sin(Math.max(0, look) * Math.PI) : 0;
  knife.blade.rotation.x = ease01((now - drawAt - C.DRAW * 0.4) / 550) * Math.PI * 2 + (look < 1 ? ease01((look - 0.15) / 0.7) * Math.PI * 4 : 0);
  knife.blade.rotation.z = show * 1.2;
  knife.root.position.y += show * 0.05;
  if (knife.kara.visible) {
    const TAU = Math.PI * 2, draw = ease01((now - drawAt - C.DRAW * 0.4) / 900), v = (now - inspectAt) / 3200;
    let spin = draw * TAU * 3, toss = 0, roll = 0;
    if (v < 1) {   // inspect: fast spins, show the blade, toss and catch, final flip
      spin += ease01(v / 0.3) * TAU * 4 + ease01((v - 0.78) / 0.22) * TAU * 2;
      roll = Math.sin(ease01((v - 0.3) / 0.22) * Math.PI) * 1.5;
      const air = Math.max(0, Math.min(1, (v - 0.52) / 0.26));
      toss = Math.sin(air * Math.PI); spin += ease01(air) * TAU * 3;
    }
    spin += ease01((now - swing) / 350) * TAU;
    knife.kara.rotation.set(spin, 0, roll);
    knife.kara.position.set(0, -0.005 + toss * 0.22, 0.13 - toss * 0.08);
    knife.edge.emissive.setHSL((now * 0.00015) % 1, 1, 0.28); knife.edge.color.copy(knife.edge.emissive);
  }
  flash.intensity = now - shotAt < 60 ? 8 : 0;
  awp.flash.visible = now - shotAt < 60;
}

let last = performance.now();
renderer.setAnimationLoop(() => {
  if (document.getElementById('intro')) return; // nothing to draw behind the intro
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (name && !me.dead) {
    for (acc += dt; acc >= 1 / 120; acc -= 1 / 120) move(1 / 120);
    if (now - lastSend > 33) { sendMove(); lastSend = now; }
  }
  if (reloadEnd && now > reloadEnd + 1000) reloadEnd = 0;
  camera.position.set(me.x, me.y + C.EYE * (me.c ? C.CROUCH : 1), me.z);
  camera.rotation.set(reverse() ? -Math.PI / 2 : me.pitch, me.yaw, 0);
  const fov = scoped ? 20 : mode === 'hvh' ? hvh.viewfov : 75;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  updateOthers(dt); aimbot(dt); viewmodel(now, dt); smoke.update(dt);
  if (!name) { camera.position.set(Math.sin(now * 0.00006) * 45, 9, Math.cos(now * 0.00006) * 45); camera.lookAt(0, 4, 0); awp.root.visible = false; }
  world.follow(camera.position);
  const third = mode === 'hvh' && hvh.third && !scoped && !me.dead;
  if (third) {
    // Straight back along the view line, so the crosshair stays exactly on the bullet path
    const d = camera.getWorldDirection(new THREE.Vector3()).negate();
    let back = hvh.thirddist;
    for (const w of walls) { const h = slab(camera.position.toArray(), d.toArray(), ...bounds(w)); if (h) back = Math.min(back, Math.max(0, h[0] - 0.2)); }
    if (d.y < 0) back = Math.min(back, (camera.position.y - 0.2) / -d.y);
    camera.position.addScaledVector(d, back);
    awp.root.visible = knife.root.visible = false;
  }
  cheats.update(me, third, visual(), weapon, scoped);
  $('scope').hidden = !scoped; $('cross').hidden = scoped || me.dead;
  $('hpn').textContent = me.hp; $('hpb').style.width = me.hp + '%';
  $('speed').textContent = `${Math.hypot(vx, vz).toFixed(1)} m/s`;
  $('s1').className = weapon === 1 ? 'on' : ''; $('s3').className = weapon === 3 ? 'on' : '';
  $('hud').hidden = !name;
  $('ammo').textContent = weapon === 3 ? '—' : reloadEnd ? 'Reloading' : `${me.mag} / ${me.res}`;
  if (opts.blur > 0) composer.render(); else renderer.render(scene, camera);
});
