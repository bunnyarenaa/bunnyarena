// Soft smoke puffs from a small pool of sprites
export function createSmoke(T, scene) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, '#ffffffcc'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c), pool = [], next = new WeakMap(), tmp = new T.Vector3();
  for (let i = 0; i < 48; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xd0d0dc }));
    s.visible = false; scene.add(s); pool.push({ s, life: 0, max: 1, size: 0.1, v: new T.Vector3() });
  }
  let n = 0;
  const puff = (pos, size, life, vx, vy, vz) => {
    const p = pool[n++ % pool.length];
    p.s.position.copy(pos); p.life = p.max = life; p.size = size; p.s.visible = true;
    p.v.set(vx + (Math.random() - 0.5) * 0.1, vy, vz + (Math.random() - 0.5) * 0.1);
  };
  return {
    wisp(owner, obj, now) {   // thin smoke rising from the cigarette tip
      if ((next.get(owner) || 0) > now) return;
      next.set(owner, now + 350); obj.getWorldPosition(tmp); puff(tmp, 0.05, 1.6, 0, 0.2, 0);
    },
    exhale(pos, dir) { for (let k = 0; k < 5; k++) puff(pos, 0.1 + k * 0.02, 2.4, dir.x * 0.5, 0.12 + Math.random() * 0.1, dir.z * 0.5); },
    update(dt) {
      for (const p of pool) {
        if (!p.s.visible) continue;
        p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
        const t = 1 - p.life / p.max;
        p.s.position.addScaledVector(p.v, dt); p.s.material.opacity = 0.5 * (1 - t) * Math.min(1, t * 6); p.s.scale.setScalar(p.size * (1 + t * 5));
      }
    },
  };
}
