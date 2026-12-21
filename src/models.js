import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function speckle(base, dots) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = dots[i % dots.length]; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 1 + Math.random() * dots.length, 1 + Math.random() * 2, i, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const mat = (color, metal = 0.2, rough = 0.5, map = null) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, map });
const olive = mat(0xffffff, 0.15, 0.55, speckle('#56702f', ['#ffffff14', '#00000030']));
const camo = mat(0xffffff, 0, 0.9, speckle('#3a4456', ['#202838', '#56627a', '#2c3546', '#465068', '#1b2130', '#616b7c']));
const dark = mat(0x1a1d22, 0.75, 0.35), steel = mat(0xcfd6de, 0.95, 0.22), skin = mat(0xd9a57c);
const glove = mat(0x17191e, 0.1, 0.75), accent = mat(0x9d00ff, 0.3, 0.4);
const lens = mat(0x2a6f9c, 1, 0.05);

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
    box(hand, accent, 0.018, 0.008, 0.016, side * 0.02, 0.041, z);
  }
  capsule(hand, glove, 0.015, V(side * 0.035, 0, 0.02), V(0, 0.035, -0.05));
  capsule(fore, glove, 0.038, V(0, 0.04, 0), V(0, 0.1, 0));
  capsule(fore, accent, 0.045, V(0, 0.12, 0), V(0, 0.13, 0));
  capsule(fore, camo, 0.052, V(0, 0.17, 0), V(0, 0.62, 0));
  const reach = p => {
    hand.position.copy(p);
    fore.position.copy(p);
    fore.quaternion.setFromUnitVectors(V(0, 1, 0), elbow.clone().sub(p).normalize());
  };
  return { root, reach };
}

export function makeViewAWP() {
  const root = new THREE.Group(), gun = makeAWP();
  const right = makeArm(V(0.22, -0.3, 0.55)), left = makeArm(V(-0.42, -0.3, 0.25));
  root.add(gun, right.root, left.root);
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  flash.scale.set(1, 1, 2.2); flash.position.set(0, 0.045, -1.27); flash.visible = false; root.add(flash);
  const grip = V(0.025, -0.075, 0.17), handle = V(0.11, 0.02, 0.18), fore = V(-0.02, -0.06, -0.32), magPos = V(-0.02, -0.17, -0.06);
  const animate = (grab, pull, out) => {
    const { mag, bolt } = gun.userData;
    bolt.position.z = 0.14 + pull * 0.11; bolt.rotation.z = grab * 0.9;
    mag.position.y = -out * 0.28;
    right.reach(grip.clone().lerp(handle.clone().setZ(0.18 + pull * 0.11), grab));
    left.reach(fore.clone().lerp(magPos.clone().setY(-0.17 - out * 0.28), Math.min(1, out * 3)));
  };
  animate(0, 0, 0);
  return { root, animate, flash };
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
  arm.reach(V(0, -0.005, 0.05)); root.add(makeKnife(), arm.root);
  return { root };
}

export function makePlayer(name, color = 0xd9541e) {
  const root = new THREE.Group(), suit = mat(color), pants = mat(0x232a36);
  const legs = [-0.17, 0.17].map(x => {
    const hip = new THREE.Group(); hip.position.set(x, 0.75, 0); root.add(hip);
    box(hip, pants, 0.24, 0.75, 0.28, 0, -0.375, 0); return hip;
  });
  box(root, suit, 0.64, 0.7, 0.36, 0, 1.1, 0);
  box(root, dark, 0.68, 0.42, 0.42, 0, 1.14, 0);
  box(root, steel, 0.2, 0.08, 0.02, 0, 1.24, -0.22);
  const upper = new THREE.Group(); upper.position.y = 1.45; root.add(upper);
  box(upper, skin, 0.42, 0.42, 0.42, 0, 0.23, 0);
  box(upper, dark, 0.44, 0.12, 0.08, 0, 0.28, -0.2);
  box(upper, suit, 0.14, 0.14, 0.5, 0.32, -0.17, -0.18);
  box(upper, suit, 0.14, 0.14, 0.62, -0.25, -0.2, -0.27).rotation.y = -0.45;
  const gun = makeAWP(); gun.position.set(0.2, -0.14, -0.4); upper.add(gun);
  const knife = makeKnife(); knife.position.set(0.32, -0.16, -0.48); upper.add(knife);

  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48;
  const c = cv.getContext('2d');
  c.font = 'bold 30px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 6; c.strokeStyle = '#000'; c.fillStyle = '#fff';
  c.strokeText(name, 128, 24); c.fillText(name, 128, 24);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  tag.scale.set(1.6, 0.3, 1); tag.position.y = 2.3; root.add(tag);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { root, legs, upper, gun, knife };
}
