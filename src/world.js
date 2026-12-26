import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { C } from '../shared/config.js';
import { HVH } from '../shared/maps.js';

export function buildWorld(T, renderer, scene) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  scene.fog = new T.Fog(0xf2b98a, 110, 520);
  const dir = new T.Vector3(0.5, 0.55, 0.35).normalize();
  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: dir }, tint: { value: new T.Color(0xffffff) } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 sun,tint;varying vec3 p;
    float h(vec2 v){return fract(sin(dot(v,vec2(12.9,78.2)))*43758.5);}
    float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){vec3 d=normalize(p);float y=max(d.y,0.);
    vec3 c=mix(vec3(.9,.5,.28),vec3(.16,.33,.66),pow(y,.45));
    vec2 u=d.xz/(y+.15)*2.;float cl=smoothstep(.5,.85,n(u)*.6+n(u*2.7)*.3+n(u*7.)*.1);
    c=mix(c,vec3(1.,.82,.72),cl*smoothstep(.02,.2,y)*.8);
    float s=max(dot(d,sun),0.);c+=vec3(1.,.75,.45)*(pow(s,900.)*3.+pow(s,12.)*.25);
    gl_FragColor=vec4(c*tint,1.);
    #include <colorspace_fragment>
    }`
  }));
  scene.add(sky);
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 3 ? '#58616f' : '#646e7c'; g.fillRect(i % 2 * 256, (i >> 1) * 256, 256, 256); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? '#ffffff0d' : '#00000018'; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
  g.strokeStyle = '#2e3541'; g.lineWidth = 5;
  for (let i = 0; i <= 512; i += 256) { g.strokeRect(i, -5, 1, 530); g.strokeRect(-5, i, 530, 1); }
  const map = new T.CanvasTexture(cv);
  map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(25, 25); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 16;
  const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const std = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const flat = add(new T.PlaneGeometry(202, 202), std(0xffffff, { map }), 0, 0, 0);
  flat.rotation.x = -Math.PI / 2; flat.receiveShadow = true;
  add(new T.PlaneGeometry(1400, 1400), std(0x3b3440), 0, -0.2, 0).rotation.x = -Math.PI / 2;
  const wall = std(0x252d3d), neon = [0x9d00ff, 0xffffff].map(c => new T.MeshBasicMaterial({ color: c }));
  // Boundary walls and light pylons sit outside the playable square
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, x = Math.sin(a) * 101, z = Math.cos(a) * 101;
    add(new T.BoxGeometry(203, 3, 1), wall, x, 1.5, z).rotation.y = a;
    add(new T.BoxGeometry(203, 0.15, 1.1), neon[i % 2], x, 3.05, z).rotation.y = a;
    for (let o = -75; o <= 75; o += 50) {
      const px = x * 1.03 + Math.cos(a) * o, pz = z * 1.03 - Math.sin(a) * o;
      add(new T.BoxGeometry(2, 14, 2), wall, px, 7, pz);
      add(new T.BoxGeometry(2.1, 0.6, 2.1), neon[i % 2], px, 12, pz);
    }
  }
  for (let i = 0; i < 70; i++) {
    const a = i / 70 * Math.PI * 2, r = 180 + Math.random() * 90, h = 15 + Math.random() * 60;
    add(new T.BoxGeometry(10 + Math.random() * 14, h, 12), std(0x4a4058), Math.sin(a) * r, h / 2, Math.cos(a) * r).rotation.y = a;
  }
  for (const [x, z] of C.SPAWNS) add(new T.RingGeometry(1.3, 1.55, 40), neon[1], x, 0.012, z).rotation.x = -Math.PI / 2;
  scene.add(new T.HemisphereLight(0xbcd4ff, 0x5a4638, 1.3));
  const light = new T.DirectionalLight(0xffd9ae, 2.6);
  light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.normalBias = 0.03;
  Object.assign(light.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
  scene.add(light, light.target);
  const spark = new T.SphereGeometry(0.09, 8, 6), hot = new T.MeshBasicMaterial({ color: 0xffd060 });
  return {
    tint(c) { sky.material.uniforms.tint.value.set(c); scene.fog.color.set(0xf2b98a).multiply(new T.Color(c)); },
    follow(p) { sky.position.copy(p); light.target.position.set(p.x, 0, p.z); light.position.set(p.x, 0, p.z).addScaledVector(dir, 80); },
    impact(e) { const m = add(spark, hot, ...e); setTimeout(() => scene.remove(m), 140); },
  };
}

export function buildHvh(T, scene, walls = HVH, snow = true) {
  const tex = (base, draw, rep) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) { g.fillStyle = i % 2 ? '#ffffff10' : '#00000018'; g.fillRect(Math.random() * 256, Math.random() * 256, 4, 3); }
    g.strokeStyle = '#0005'; g.lineWidth = 4; draw(g);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep);
    return new T.MeshStandardMaterial({ map: t, roughness: 0.85 });
  };
  const mats = {
    stone: tex(snow ? '#9aa6b8' : '#b89a6c', g => { for (let y = 0; y < 256; y += 64) { g.strokeRect(0, y, 256, 1); for (let x = y % 128; x < 256; x += 128) g.strokeRect(x, y, 1, 64); } }, 2),
    plaster: tex(snow ? '#dfe8f0' : '#d8c49c', g => { g.fillStyle = '#2f7f86'; g.fillRect(0, 200, 256, 56); }, 1),
    wood: tex('#8a5a2e', g => { for (let x = 0; x < 256; x += 42) g.strokeRect(x, 0, 1, 256); g.lineWidth = 16; g.strokeRect(0, 0, 256, 256); }, 1),
    roof: tex(snow ? '#ffffff' : '#a24b2c', g => { for (let y = 0; y < 256; y += 32) g.strokeRect(0, y, 256, 1); }, 2),
    metal: tex('#56707c', g => { for (let x = 8; x < 256; x += 32) g.strokeRect(x, 0, 6, 256); }, 1),
  };
  const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  add(new T.PlaneGeometry(142, 142), tex(snow ? '#eef4fa' : '#c2a878', g => g.strokeRect(0, 0, 256, 256), 36), 0, 0.006, 0).rotation.x = -Math.PI / 2;
  for (const w of walls) {
    if (snow) add(new T.BoxGeometry(w[2] + 0.1, 0.14, w[3] + 0.1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), w[0], (w[6] || 0) + w[4], w[1]);
    add(new T.BoxGeometry(w[2], w[4], w[3]), mats[w[5]], w[0], (w[6] || 0) + w[4] / 2, w[1]);
    if (w[4] >= 6 && w[2] > 8 && w[3] > 4) {
      add(new T.BoxGeometry(w[2] + 0.8, 0.5, w[3] + 0.8), mats.roof, w[0], w[4] + 0.25, w[1]);
      for (let x = -w[2] / 2 + 2; x < w[2] / 2 - 1; x += 3.5) add(new T.BoxGeometry(1.2, 1.6, w[3] + 0.05), mats.metal, w[0] + x, 4.2, w[1]);
    }
  }
  for (const [text, x, z, size] of snow ? [['A', 50, -33, 8], ['B', -49, -36, 8], ['MID', 0, 4, 7], ['T', 0, 58, 8], ['CT', 0, -60, 8]] : [['A', 48, -28, 8], ['B', -50, -24, 8], ['MID', 0, 6, 7]]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'); g.font = 'bold 100px system-ui'; g.fillStyle = '#d9381e'; g.textAlign = 'center'; g.fillText(text, 128, 100);
    add(new T.PlaneGeometry(size * 2, size), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true }), x, 0.03 + (z < -30 && Math.abs(x) > 30 ? (x > 0 ? 1.2 : 0.6) : 0), z).rotation.x = -Math.PI / 2;
  }
  if (snow) {
    const n = 4000, pos = new Float32Array(n * 3).map((_, i) => i % 3 === 1 ? Math.random() * 30 : Math.random() * 80 - 40);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const flakes = new T.Points(geo, new T.PointsMaterial({ color: 0xffffff, size: 0.11, transparent: true, opacity: 0.85 })); flakes.frustumCulled = false; scene.add(flakes);
    let last = performance.now();
    flakes.onBeforeRender = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (let i = 0; i < n; i++) { pos[i * 3] += Math.sin(now * 0.001 + i) * dt * 0.6; if ((pos[i * 3 + 1] -= dt * (1.5 + i % 5 * 0.4)) < 0) pos[i * 3 + 1] = 30; }
      geo.attributes.position.needsUpdate = true;
    };
  }
  return mats;
}
