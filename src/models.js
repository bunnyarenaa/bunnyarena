import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { ITEMS } from '../shared/cosmetics.js';

function speckle(base, dots) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = dots[i % dots.length]; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 1 + Math.random() * dots.length, 1 + Math.random() * 2, i, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const mat = (color, metal = 0.2, rough = 0.5, map = null) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, map });
export const olive = mat(0xffffff, 0.15, 0.55, speckle('#56702f', ['#ffffff14', '#00000030']));
const camo = mat(0xffffff, 0, 0.9, speckle('#3a4456', ['#202838', '#56627a', '#2c3546', '#465068', '#1b2130', '#616b7c']));
export const steel = mat(0xcfd6de, 0.95, 0.22);
const dark = mat(0x1a1d22, 0.75, 0.35), unused = mat(0xcfd6de, 0.95, 0.22), skin = mat(0xd9a57c);
const glove = mat(0x17191e, 0.1, 0.75), accent = mat(0x9d00ff, 0.3, 0.4);
const lens = mat(0x2a6f9c, 1, 0.05);
const hood = mat(0x0a0010, 0.2, 0.5), glow = new THREE.MeshBasicMaterial({ color: 0xb44cff });
const ownerGun = mat(0xffffff, 0.35, 0.4, speckle('#1b0630', ['#9d00ff55', '#00000080', '#c77dff30']));
const ownerSleeve = speckle('#0a0010', ['#9d00ff', '#3a0070', '#000000', '#6a00b0']);
// Black and purple look for the owner: first-person arms and rifle
export function ownerView(...views) {
  camo.map = ownerSleeve; camo.needsUpdate = true;
  for (const v of views) v.root.traverse(m => { if (m.isMesh && m.material === olive) m.material = ownerGun; });
}

function box(parent, m, w, h, d, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22), m);
  b.position.set(x, y, z); parent.add(b); return b;
}
function tube(parent, m, r, len, x, y, z, r2 = r) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, len, 20), m);
  c.rotation.x = -Math.PI / 2; c.position.set(x, y, z); parent.add(c); return c;
}
function capsule(parent, m, r, a, b) {
  const d = b.clone().sub(a), c = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 4, 12), m);
  c.position.copy(a).addScaledVector(d, 0.5);
  c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(c); return c;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Side profile given as [z, y] points, extruded across the gun's width
function profile(parent, m, width, pts, hole) {
  const path = (p, P) => { p.forEach(([z, y], i) => P[i ? 'lineTo' : 'moveTo'](-z, y)); return P; };
  const shape = path(pts, new THREE.Shape());
  if (hole) shape.holes.push(path(hole, new THREE.Path()));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
  geo.rotateY(Math.PI / 2); geo.translate(-width / 2, 0, 0);
  const mesh = new THREE.Mesh(geo, m);
  m.map && m.map.repeat.set(4, 4);
  parent.add(mesh); return mesh;
}

export function makeAWP() {
  const g = new THREE.Group();
  profile(g, olive, 0.062, [[-0.46, 0.035], [0.17, 0.035], [0.25, 0.005], [0.33, 0.045], [0.52, 0.045], [0.52, -0.13], [0.45, -0.13], [0.3, -0.075], [0.19, -0.12], [0.13, -0.12], [0.09, -0.055], [-0.14, -0.055], [-0.2, -0.04], [-0.46, -0.025]],
    [[0.22, -0.035], [0.28, -0.015], [0.37, -0.035], [0.28, -0.055], [0.22, -0.085]]);
  box(g, dark, 0.075, 0.185, 0.025, 0, -0.043, 0.535);
  box(g, olive, 0.052, 0.028, 0.16, 0, 0.065, 0.39);
  box(g, dark, 0.05, 0.045, 0.34, 0, 0.055, -0.02);
  for (let i = 0; i < 9; i++) box(g, dark, 0.04, 0.012, 0.014, 0, 0.083, -0.17 + i * 0.038);
  for (let i = 0; i < 4; i++) for (const x of [-0.039, 0.039]) box(g, dark, 0.006, 0.018, 0.055, x, -0.002, -0.24 - i * 0.065);
  tube(g, dark, 0.02, 0.62, 0, 0.045, -0.76, 0.025);
  for (const x of [-0.02, 0.02]) box(g, steel, 0.005, 0.005, 0.34, x, 0.045, -0.66);
  box(g, dark, 0.062, 0.052, 0.13, 0, 0.045, -1.13);
  for (const z of [-1.1, -1.15]) box(g, glove, 0.066, 0.022, 0.022, 0, 0.045, z);
  // Scope
  tube(g, dark, 0.033, 0.3, 0, 0.15, -0.02);
  tube(g, dark, 0.058, 0.09, 0, 0.15, -0.26); tube(g, dark, 0.058, 0.07, 0, 0.15, -0.18, 0.033);
  tube(g, dark, 0.033, 0.06, 0, 0.15, 0.16, 0.046); tube(g, dark, 0.048, 0.07, 0, 0.15, 0.22);
  tube(g, lens, 0.048, 0.004, 0, 0.15, -0.306); tube(g, lens, 0.038, 0.004, 0, 0.15, 0.257);
  tube(g, accent, 0.0595, 0.01, 0, 0.15, -0.29);
  const knob = tube(g, dark, 0.022, 0.05, 0, 0.195, -0.02); knob.rotation.x = 0;
  const side = tube(g, dark, 0.022, 0.05, 0.045, 0.15, -0.02); side.rotation.set(0, 0, Math.PI / 2);
  for (const z of [-0.11, 0.08]) { box(g, dark, 0.03, 0.05, 0.025, 0, 0.1, z); tube(g, dark, 0.038, 0.025, 0, 0.15, z); }
  // Trigger, magazine, bipod
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 20, Math.PI), dark);
  guard.rotation.set(Math.PI, Math.PI / 2, 0); guard.position.set(0, -0.055, 0.07); g.add(guard);
  box(g, steel, 0.008, 0.035, 0.008, 0, -0.068, 0.07).rotation.x = -0.25;
  const mag = new THREE.Group(); g.add(mag);
  box(mag, dark, 0.048, 0.12, 0.095, 0, -0.095, -0.06); box(mag, accent, 0.052, 0.012, 0.099, 0, -0.155, -0.06);
  for (const x of [-0.028, 0.028]) capsule(g, dark, 0.009, V(x, -0.035, -0.43), V(x, -0.045, -0.2));
  // Bolt: pivots on the receiver axis
  const bolt = new THREE.Group(); bolt.position.set(0, 0.055, 0.14); g.add(bolt);
  tube(bolt, steel, 0.018, 0.1, 0, 0, 0.02);
  capsule(bolt, steel, 0.009, V(0.02, 0, 0.03), V(0.09, -0.035, 0.04));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), dark); ball.position.set(0.1, -0.04, 0.04); bolt.add(ball);
  g.userData = { mag, bolt };
  return g;
}

export function makeCig() {
  const g = new THREE.Group(), ember = new THREE.MeshBasicMaterial({ color: 0xff4a10 });
  tube(g, mat(0xf2f2ee, 0, 0.9), 0.0045, 0.06, 0, 0, -0.012);
  tube(g, mat(0xd9893a, 0, 0.8), 0.0047, 0.025, 0, 0, 0.0275);
  tube(g, ember, 0.0047, 0.008, 0, 0, -0.046);
  const tip = new THREE.Object3D(); tip.position.set(0, 0, -0.055); g.add(tip);
  g.scale.setScalar(1.5); g.userData = { ember, tip }; g.visible = false;
  return g;
}

// Gloved hand with sleeve; reach() moves the hand while the elbow stays off screen
function makeArm(elbow) {
  const root = new THREE.Group(), hand = new THREE.Group(), fore = new THREE.Group();
  root.add(hand, fore);
  box(hand, glove, 0.075, 0.06, 0.09);
  const side = elbow.x > 0 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const z = -0.033 + i * 0.022;
    capsule(hand, glove, 0.0105, V(side * 0.025, 0.028, z), V(-side * 0.03, 0.022, z));
    capsule(hand, glove, 0.01, V(-side * 0.035, 0.015, z), V(-side * 0.037, -0.022, z));
    box(hand, dark, 0.018, 0.008, 0.016, side * 0.02, 0.041, z);
  }
  capsule(hand, glove, 0.015, V(side * 0.035, 0, 0.02), V(0, 0.035, -0.05));
  capsule(fore, glove, 0.038, V(0, 0.04, 0), V(0, 0.1, 0));
  capsule(fore, dark, 0.045, V(0, 0.12, 0), V(0, 0.13, 0));
  capsule(fore, camo, 0.052, V(0, 0.17, 0), V(0, 0.62, 0));
  const reach = p => {
    hand.position.copy(p);
    fore.position.copy(p);
    fore.quaternion.setFromUnitVectors(V(0, 1, 0), elbow.clone().sub(p).normalize());
  };
  return { root, reach, hand };
}

export function makeViewAWP() {
  const root = new THREE.Group(), gun = makeAWP();
  const right = makeArm(V(0.22, -0.3, 0.55)), left = makeArm(V(-0.42, -0.3, 0.25));
  root.add(gun, right.root, left.root);
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  flash.scale.set(1, 1, 2.2); flash.position.set(0, 0.045, -1.27); flash.visible = false; root.add(flash);
  const cig = makeCig(); cig.position.set(0, 0.035, -0.06); cig.rotation.set(-0.35, 0.5, 0); left.hand.add(cig);
  const hold = V(-0.42, 0.05, 0.16), drag = V(-0.25, 0.13, 0.36);
  const grip = V(0.025, -0.075, 0.17), handle = V(0.11, 0.02, 0.18), fore = V(-0.02, -0.06, -0.32), magPos = V(-0.02, -0.17, -0.06);
  const animate = (grab, pull, out, sm = 0, d = 0) => {
    const { mag, bolt } = gun.userData;
    bolt.position.z = 0.14 + pull * 0.11; bolt.rotation.z = grab * 0.9;
    mag.position.y = -out * 0.28;
    right.reach(grip.clone().lerp(handle.clone().setZ(0.18 + pull * 0.11), grab));
    const base = fore.clone().lerp(magPos.clone().setY(-0.17 - out * 0.28), Math.min(1, out * 3));
    left.reach(base.lerp(hold.clone().lerp(drag, d), sm * (1 - Math.min(1, out * 3))));
    cig.visible = sm > 0.05; cig.userData.ember.color.setRGB(1, 0.25 + 0.35 * d, 0.08);
  };
  animate(0, 0, 0);
  return { root, animate, flash, cig };
}

export function makeKnife() {
  const g = new THREE.Group();
  box(g, dark, 0.045, 0.055, 0.16, 0, 0, 0.04);
  box(g, steel, 0.06, 0.12, 0.025, 0, 0, -0.05);
  box(g, steel, 0.014, 0.055, 0.34, 0, 0.008, -0.23);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0275, 0.12, 4), steel);
  tip.rotation.x = -Math.PI / 2; tip.scale.x = 0.3; tip.position.set(0, 0.008, -0.46); g.add(tip);
  return g;
}

export function makeViewKnife() {
  const root = new THREE.Group(), arm = makeArm(V(0.22, -0.3, 0.55));
  arm.reach(V(0, -0.005, 0.05)); const blade = makeKnife(); root.add(blade, arm.root);
  const left = makeArm(V(-0.42, -0.3, 0.25)), cig = makeCig(); cig.position.set(0, 0.035, -0.06); cig.rotation.set(-0.35, 0.5, 0);
  left.hand.add(cig); root.add(left.root);
  const animate = (sm, d) => {
    left.root.visible = cig.visible = sm > 0.05; left.reach(V(-0.46, 0, -0.05).lerp(V(-0.29, 0.08, 0.15), d));
    cig.userData.ember.color.setRGB(1, 0.25 + 0.35 * d, 0.08);
  };
  animate(0, 0);
  // Karambit: its origin is the finger ring, so every spin turns around the finger
  const kara = new THREE.Group(), body = new THREE.Group(), edge = mat(0x9d5cff, 1, 0.15);
  kara.position.set(0, -0.005, 0.13); body.position.z = -0.13; kara.add(body); kara.visible = false; root.add(kara);
  profile(body, edge, 0.012, [[-0.03, 0.03], [-0.11, 0.05], [-0.2, 0.035], [-0.28, -0.015], [-0.32, -0.12], [-0.25, -0.05], [-0.18, -0.022], [-0.1, -0.015], [-0.03, -0.025]]);
  box(body, dark, 0.035, 0.05, 0.14, 0, 0, 0.04);
  for (const z of [0, 0.075]) box(body, steel, 0.04, 0.055, 0.012, 0, 0, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 10, 32), steel); ring.rotation.y = Math.PI / 2; ring.position.z = 0.135; body.add(ring);
  return { root, animate, cig, blade, kara, edge };
}

function wear(root, upper, look) {
  const item = id => ITEMS.find(i => i.id === id), hat = item(look.hat), back = item(look.back);
  if (hat) {
    const m = mat(hat.color, hat.metal, 0.4); m.emissive.set(hat.color).multiplyScalar(hat.glow);
    const n = hat.name, horn = (x, y, h, tilt) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.05, h, 10), m); c.position.set(x, y, 0); c.rotation.z = tilt; upper.add(c); };
    if (n === 'Beanie') { box(upper, m, 0.46, 0.2, 0.46, 0, 0.5, 0); box(upper, m, 0.12, 0.12, 0.12, 0, 0.65, 0); }
    if (n === 'Headphones') { box(upper, m, 0.52, 0.05, 0.08, 0, 0.48, 0); for (const x of [-0.25, 0.25]) box(upper, m, 0.1, 0.2, 0.18, x, 0.25, 0); }
    if (n === 'Horns' || n === 'Demon') for (const s of [-1, 1]) horn(s * 0.17, 0.56, n === 'Demon' ? 0.42 : 0.24, -s * 0.45);
    if (n === 'Viking') { box(upper, m, 0.48, 0.16, 0.48, 0, 0.47, 0); for (const s of [-1, 1]) horn(s * 0.33, 0.56, 0.32, -s * 0.9); }
    if (n === 'Visor') box(upper, m, 0.48, 0.1, 0.1, 0, 0.29, -0.22);
    if (n === 'Halo') { const r = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 10, 32), m); r.position.y = 0.62; r.rotation.x = Math.PI / 2; upper.add(r); }
    if (hat.name === 'Cap') { box(upper, m, 0.46, 0.13, 0.46, 0, 0.49, 0); box(upper, m, 0.34, 0.035, 0.22, 0, 0.45, -0.32); }
    if (hat.name === 'Tophat') { box(upper, m, 0.58, 0.04, 0.58, 0, 0.46, 0); box(upper, m, 0.34, 0.34, 0.34, 0, 0.64, 0); box(upper, accent, 0.36, 0.06, 0.36, 0, 0.52, 0); }
    if (hat.name === 'Bunny') for (const x of [-0.11, 0.11]) { box(upper, m, 0.1, 0.44, 0.07, x, 0.65, 0).rotation.z = -x; box(upper, accent, 0.045, 0.3, 0.02, x, 0.65, -0.04).rotation.z = -x; }
    if (hat.name === 'Crown') { box(upper, m, 0.44, 0.1, 0.44, 0, 0.48, 0); for (const x of [-0.18, 0, 0.18]) for (const z of [-0.18, 0.18]) box(upper, m, 0.06, 0.14, 0.06, x, 0.58, z); }
  }
  for (const it of [item(look.face), item(look.body)]) {
    if (!it) continue;
    const m = mat(it.color, it.metal, 0.4); m.emissive.set(it.color).multiplyScalar(it.glow);
    const n = it.name, f = (w, h, d, x, y, z = -0.23, mm = m) => box(upper, mm, w, h, d, x, y, z), b = (w, h, d, x, y, z, mm = m) => box(root, mm, w, h, d, x, y, z);
    if (n === 'Glasses') { for (const x of [-0.1, 0.1]) f(0.16, 0.1, 0.03, x, 0.28); f(0.06, 0.02, 0.03, 0, 0.3); }
    if (n === 'Mask') f(0.36, 0.18, 0.04, 0, 0.13);
    if (n === 'Mustache') for (const x of [-0.07, 0.07]) f(0.14, 0.05, 0.04, x, 0.14).rotation.z = x * 3;
    if (n === 'Gasmask') { f(0.4, 0.3, 0.06, 0, 0.19); tube(upper, dark, 0.09, 0.14, 0, 0.11, -0.3); }
    if (n === 'Monocle') { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), m); r.position.set(0.1, 0.28, -0.25); upper.add(r); f(0.01, 0.24, 0.01, 0.17, 0.15); }
    if (n === 'Skull') { f(0.38, 0.32, 0.05, 0, 0.23); for (const x of [-0.09, 0.09]) f(0.1, 0.1, 0.02, x, 0.28, -0.26, dark); for (const x of [-0.08, 0, 0.08]) f(0.025, 0.07, 0.02, x, 0.11, -0.26, dark); }
    if (n === 'Lasereyes') for (const x of [-0.1, 0.1]) { f(0.09, 0.05, 0.04, x, 0.29); f(0.025, 0.025, 1.6, x, 0.29, -1.05); }
    if (n === 'Scarf') { b(0.5, 0.13, 0.48, 0, 1.45, 0); b(0.14, 0.4, 0.05, 0.14, 1.24, -0.25); }
    if (n === 'Belt') { b(0.7, 0.11, 0.45, 0, 0.8, 0); b(0.14, 0.13, 0.04, 0, 0.8, -0.23, steel); }
    if (n === 'Pads') for (const x of [-0.39, 0.39]) b(0.22, 0.14, 0.42, x, 1.45, 0);
    if (n === 'Chain') { const r = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 32), m); r.position.set(0, 1.3, -0.23); r.scale.y = 1.2; root.add(r); b(0.11, 0.11, 0.03, 0, 1.08, -0.24); }
    if (n === 'Armor') { b(0.72, 0.5, 0.48, 0, 1.16, 0); for (const x of [-0.42, 0.42]) b(0.22, 0.2, 0.4, x, 1.4, 0); }
    if (n === 'Tie') { b(0.1, 0.08, 0.03, 0, 1.4, -0.23); b(0.13, 0.46, 0.02, 0, 1.13, -0.23); }
    if (n === 'Tail') for (let i = 0; i < 7; i++) b(0.2 - i * 0.022, 0.2 - i * 0.022, 0.18, 0, 0.82 - i * 0.09 + i * i * 0.01, 0.27 + i * 0.14);
    if (n === 'Flames' || n === 'Crystals') {
      const g = new THREE.Group(); root.add(g);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, s = new THREE.Mesh(n === 'Flames' ? new THREE.ConeGeometry(0.09, 0.4, 8) : new THREE.OctahedronGeometry(0.1), m); s.position.set(Math.cos(a) * 0.7, n === 'Flames' ? 0.2 : 1.15 + (i % 2) * 0.25, Math.sin(a) * 0.7); g.add(s); }
      const last = root.userData.fx;
      root.userData.fx = t => { last?.(t); g.rotation.y = t * 1.4; if (n === 'Flames') g.children.forEach((s, i) => { s.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.35; }); };
    }
  }
  const paint = c => mat(c, 0.1, 0.6), put = (p, c, w, h, d, x, y, z) => box(p, paint(c), w, h, d, x, y, z);
  if (hat?.name === 'Santa' || hat?.name === 'Elf') {
    put(upper, hat.name === 'Santa' ? 0xffffff : 0xd9001b, 0.48, 0.09, 0.48, 0, 0.45, 0);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 16), paint(hat.color)); c.position.set(0.04, 0.71, 0); c.rotation.z = -0.3; upper.add(c);
    put(upper, hat.name === 'Santa' ? 0xffffff : 0xffc53d, 0.1, 0.1, 0.1, 0.12, 0.93, 0);
  }
  if (hat?.name === 'Antlers') for (const s of [-1, 1]) { put(upper, hat.color, 0.05, 0.36, 0.05, s * 0.16, 0.6, 0).rotation.z = -s * 0.3; put(upper, hat.color, 0.18, 0.045, 0.045, s * 0.27, 0.66, 0).rotation.z = s * 0.5; }
  if (look.face === 'face_beard') { put(upper, 0xf7f7f7, 0.38, 0.22, 0.09, 0, 0.05, -0.23); put(upper, 0xf7f7f7, 0.22, 0.16, 0.07, 0, -0.1, -0.23); }
  if (look.face === 'face_rednose') { const n = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff1a1a })); n.position.set(0, 0.2, -0.26); upper.add(n); }
  if (look.body === 'body_lights') for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, l = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: [0xff2020, 0x20ff40, 0x2080ff, 0xffd020][i % 4] })); l.position.set(Math.cos(a) * 0.38, 1.1 + Math.sin(a * 3) * 0.12, Math.sin(a) * 0.25); root.add(l); }
  if (back?.name === 'Present') { put(root, 0xc8102e, 0.46, 0.46, 0.3, 0, 1.12, 0.37); put(root, 0xffc53d, 0.08, 0.48, 0.32, 0, 1.12, 0.37); put(root, 0xffc53d, 0.48, 0.08, 0.32, 0, 1.12, 0.37); }
  if (back?.name === 'Candycane') { for (let i = 0; i < 8; i++) put(root, i % 2 ? 0xffffff : 0xd9001b, 0.09, 0.12, 0.09, 0, 0.65 + i * 0.12, 0.27); for (let i = 1; i < 4; i++) put(root, i % 2 ? 0xd9001b : 0xffffff, 0.12, 0.09, 0.09, i * 0.11, 1.5 + (i === 3 ? -0.08 : 0), 0.27); }
  if (back) {
    const m = mat(back.color, back.metal, 0.5); m.emissive.set(back.color).multiplyScalar(back.glow);
    if (back.name === 'Cape') box(root, m, 0.6, 0.95, 0.04, 0, 0.93, 0.28).rotation.x = -0.12;
    if (back.name === 'Shield') { tube(root, m, 0.32, 0.07, 0, 1.12, 0.27).rotation.x = Math.PI / 2; tube(root, steel, 0.09, 0.1, 0, 1.12, 0.29).rotation.x = Math.PI / 2; }
    if (back.name === 'Jetpack') for (const x of [-0.15, 0.15]) { capsule(root, m, 0.11, V(x, 0.95, 0.33), V(x, 1.3, 0.33)); box(root, glow, 0.09, 0.1, 0.09, x, 0.77, 0.33); }
    if (back.name === 'Balloon') { box(root, steel, 0.01, 1, 0.01, 0.2, 1.75, 0.28); const b = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 14), m); b.position.set(0.2, 2.5, 0.28); root.add(b); }
    if (back.name === 'Phoenix') for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(root, m, 0.95 - i * 0.11, 0.09, 0.03, s * (0.55 - i * 0.055), 1.6 - i * 0.13, 0.28).rotation.z = s * (0.65 - i * 0.18);
    if (back.name === 'Cyberblades') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(root, m, 0.07, 0.85, 0.02, s * (0.28 + i * 0.16), 1.45 - i * 0.12, 0.3).rotation.z = -s * (0.5 + i * 0.35);
    if (back.name === 'Singularity') {   // secret: black hole, three gyro rings and orbiting shards
      const g = new THREE.Group(); g.position.set(0, 1.45, 0.62); root.add(g);
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshBasicMaterial({ color: 0x000000 })));
      const rings = [0xb44cff, 0x00e5ff, 0xffffff].map((c, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.33 + i * 0.13, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true })); g.add(r); return r; });
      const orbit = new THREE.Group(); g.add(orbit);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(orbit, m, 0.05, 0.13, 0.05, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0).rotation.z = a; }
      const prev = root.userData.fx;
      root.userData.fx = t => { prev?.(t); rings.forEach((r, i) => r.rotation.set(t * (0.8 + i * 0.5), t * (1.3 - i * 0.4), 0)); orbit.rotation.z = t * 0.9; };
    }
    if (back.name === 'Backpack') { box(root, m, 0.46, 0.52, 0.22, 0, 1.12, 0.32); box(root, dark, 0.3, 0.18, 0.06, 0, 1.0, 0.45); }
    if (back.name === 'Katana') { const k = new THREE.Group(); k.position.set(0, 1.18, 0.25); k.rotation.z = 0.7; root.add(k); box(k, dark, 0.08, 0.9, 0.05, 0, -0.1, 0); box(k, steel, 0.16, 0.035, 0.08, 0, 0.36, 0); box(k, m, 0.055, 0.28, 0.055, 0, 0.51, 0); }
    if (back.name === 'Wings') for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const f = box(root, m, 0.62 - i * 0.1, 0.11, 0.03, s * (0.42 - i * 0.05), 1.4 - i * 0.13, 0.27); f.rotation.z = s * (0.45 - i * 0.2); }
  }
}

export function makePlayer(name, color = 0xd9541e, owner = false, look = {}) {
  const root = new THREE.Group(), suit = mat(owner ? 0x140022 : color), pants = mat(owner ? 0x07000d : 0x232a36);
  if (owner) suit.emissive.set(0x3a0070);
  const legs = [-0.17, 0.17].map(x => {
    const hip = new THREE.Group(); hip.position.set(x, 0.75, 0); root.add(hip);
    box(hip, pants, 0.24, 0.4, 0.28, 0, -0.19, 0);
    const knee = new THREE.Group(); knee.position.y = -0.37; hip.add(knee); box(knee, pants, 0.22, 0.4, 0.26, 0, -0.18, 0);
    hip.userData.knee = knee; return hip;
  });
  box(root, suit, 0.64, 0.7, 0.36, 0, 1.1, 0);
  box(root, dark, 0.68, 0.42, 0.42, 0, 1.14, 0);
  box(root, steel, 0.2, 0.08, 0.02, 0, 1.24, -0.22);
  const upper = new THREE.Group(); upper.position.y = 1.45; root.add(upper);
  box(upper, owner ? hood : skin, 0.42, 0.42, 0.42, 0, 0.23, 0);
  box(upper, owner ? glow : dark, 0.44, 0.12, 0.08, 0, 0.28, -0.2);
  if (owner) { box(root, glow, 0.5, 0.05, 0.38, 0, 1.0, 0); box(root, glow, 0.06, 0.6, 0.38, 0.2, 1.1, 0); box(root, glow, 0.06, 0.6, 0.38, -0.2, 1.1, 0); }
  box(upper, suit, 0.14, 0.14, 0.5, 0.32, -0.17, -0.18);
  const larm = box(upper, suit, 0.14, 0.14, 0.62, -0.25, -0.2, -0.27); larm.rotation.y = -0.45;
  const gun = makeAWP(); gun.position.set(0.2, -0.14, -0.4); upper.add(gun);
  const knife = makeKnife(); knife.position.set(0.32, -0.16, -0.48); upper.add(knife);

  if (owner) gun.traverse(m => { if (m.isMesh && m.material === olive) m.material = ownerGun; });
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = owner ? 92 : 48;
  const c = cv.getContext('2d'), y = owner ? 68 : 24;
  if (owner) {   // OWNER pill with a black to purple gradient
    const g = c.createLinearGradient(66, 0, 190, 0); g.addColorStop(0, '#000000'); g.addColorStop(1, '#a020ff');
    c.fillStyle = g; c.beginPath(); c.roundRect(66, 4, 124, 38, 10); c.fill();
    c.lineWidth = 2; c.strokeStyle = '#d9a8ff'; c.stroke();
    c.font = 'bold 24px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('OWNER', 128, 24);
  }
  c.font = 'bold 30px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 6; c.strokeStyle = '#000'; c.fillStyle = '#fff';
  c.strokeText(name, 128, y); c.fillText(name, 128, y);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  tag.scale.set(1.6, owner ? 0.575 : 0.3, 1); tag.position.y = owner ? 2.55 : 2.3; root.add(tag);
  let halo = null;
  if (owner) {
    halo = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 12, 40), new THREE.MeshBasicMaterial({ color: 0xc77dff }));
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 12, 40), new THREE.MeshBasicMaterial({ color: 0x9d00ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = aura.rotation.x = Math.PI / 2; halo.add(ring, aura); halo.position.y = 2.08; root.add(halo);
  }
  const cig = makeCig(); cig.position.set(-0.28, 0.25, -0.58); cig.rotation.set(0.6, 0.2, 0); cig.scale.setScalar(2.4); upper.add(cig);
  const setSmoking = on => {   // raise the left hand to the face with a cigarette
    cig.visible = on;
    if (on) { larm.rotation.set(0.6, 0, 0); larm.position.set(-0.28, 0.055, -0.306); }
    else { larm.rotation.set(0, -0.45, 0); larm.position.set(-0.25, -0.2, -0.27); }
  };
  wear(root, upper, look);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { root, legs, upper, gun, knife, halo, cig, setSmoking };
}
