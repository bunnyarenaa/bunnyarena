import * as THREE from 'three';
import { makePlayer } from './models.js';
import { ITEMS, XMAS } from '../shared/cosmetics.js';
let renderer, scene, camera, model;
export function preview(data) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setSize(260, 320);
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 260 / 320, 0.1, 30); camera.position.set(0, 1.6, -5); camera.lookAt(0, 1.35, 0);
    const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(2, 4, -3); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x443355, 2));
    renderer.setAnimationLoop(() => {
      if (!renderer.domElement.offsetParent || !model) return;
      const t = performance.now() / 1000; model.root.rotation.y = t * 0.8; model.root.userData.fx?.(t); renderer.render(scene, camera);
    });
  }
  if (model) scene.remove(model.root);
  model = makePlayer(' ', undefined, data.admin, data.equip); scene.add(model.root);
  renderer.domElement.style.alignSelf = 'center';
  return renderer.domElement;
}

const colors = { basic: '#4b69ff', rare: '#8847ff', legendary: '#eb4b4b', xmas: '#1e8f3e' };
// CS2-style reel: the server has already picked the item, this only reveals it
export function openCase(got, crate, sound) {
  const pool = ITEMS.filter(i => i.crate === crate && !i.secret), W = 130;
  const box = document.createElement('div'); box.style.cssText = 'inset:0;z-index:40;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px';
  const view = document.createElement('div'); view.style.cssText = `position:relative;width:min(900px,94vw);height:130px;overflow:hidden;border-block:2px solid #fff5`;
  const strip = document.createElement('div'); strip.style.cssText = 'position:absolute;display:flex;left:0;top:5px';
  for (let i = 0; i < 46; i++) {
    const it = i === 38 ? got : pool[Math.floor(Math.random() * pool.length)], c = document.createElement('div');
    c.style.cssText = `position:static;flex:0 0 ${W - 6}px;height:116px;margin:0 3px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:8px;background:#1a1228;border-bottom:6px solid ${it.secret ? '#ffd700' : colors[it.crate]}`;
    const dot = document.createElement('i'); dot.style.cssText = `width:44px;height:44px;border-radius:8px;background:#${it.color.toString(16).padStart(6, '0')}`;
    c.append(dot, `${it.name} · ${it.slot}`); strip.append(c);
  }
  const line = document.createElement('div'); line.style.cssText = 'position:absolute;left:50%;top:0;bottom:0;width:3px;background:#ffd700';
  const title = document.createElement('b'), close = document.createElement('button'); close.textContent = 'Continue'; close.hidden = true; close.onclick = () => box.remove();
  view.append(strip, line); box.append(view, title, close); document.body.append(box);
  const end = 38 * W + W / 2 - view.clientWidth / 2 + (Math.random() - 0.5) * (W - 20), start = performance.now();
  let card = 0;
  const step = now => {
    const t = Math.min(1, (now - start) / 6000), x = end * (1 - Math.pow(1 - t, 4));
    strip.style.transform = `translateX(${-x}px)`;
    const c = Math.floor((x + view.clientWidth / 2) / W); if (c !== card) { card = c; sound(1200, 0.03, 0.08); }
    if (t < 1) return requestAnimationFrame(step);
    title.textContent = `${got.secret ? '★ SECRET ★ ' : ''}${got.name} (${got.slot})`; title.style.cssText = `font-size:34px;color:${got.secret ? '#ffd700' : colors[got.crate]}`;
    if (got.secret) box.style.background = 'radial-gradient(#7a5cff,#000 70%)';
    close.hidden = false; sound(got.secret ? 2200 : 1500, 0.6, 0.2);
  };
  requestAnimationFrame(step);
}
