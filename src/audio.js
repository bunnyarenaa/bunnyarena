export const ctx = new AudioContext();
export const master = ctx.createGain();
master.connect(ctx.destination);
let muted = false;
try { muted = localStorage.getItem('muted') === '1'; } catch {}
const button = document.getElementById('mute');
const apply = () => { master.gain.value = muted ? 0 : 1; button.textContent = muted ? 'Sound off' : 'Sound on'; };
apply();
button.onclick = () => { muted = !muted; apply(); ctx.resume(); try { localStorage.setItem('muted', muted ? '1' : '0'); } catch {} };

// One enveloped voice: oscillator, or filtered noise when type is 'noise'
export function voice(type, from, to, dur, vol, delay = 0, out = master) {
  const t = ctx.currentTime + delay, g = ctx.createGain();
  let src, node;
  if (type === 'noise') {
    src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    node = ctx.createBiquadFilter(); node.type = 'bandpass'; node.Q.value = 1.2; src.connect(node);
  } else { src = node = ctx.createOscillator(); src.type = type; }
  node.frequency.setValueAtTime(from, t); node.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(dur * 0.3, 0.4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(out); src.start(t); src.stop(t + dur);
}

let timer, bus, step = 0;
export function music(on) {
  if (!on) { clearInterval(timer); timer = null; bus?.disconnect(); bus = null; return; }
  if (timer) return;
  bus = ctx.createGain(); bus.gain.value = 0.5; bus.connect(master);
  timer = setInterval(() => {
    if (ctx.state !== 'running') return;
    const root = [55, 55, 43.65, 49][(step >> 3) % 4];
    voice('sine', 110, 40, 0.25, step % 2 ? 0.001 : 0.18, 0, bus);
    voice('triangle', root * 2, root * 2, 0.28, 0.08, 0, bus);
    if (step % 8 === 0) for (const m of [4, 4.75, 6]) voice('sine', root * m, root * m, 2.4, 0.035, 0, bus);
    step++;
  }, 300);
}
