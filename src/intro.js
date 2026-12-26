import { ctx, voice, music } from './audio.js';
const intro = document.getElementById('intro'), replay = document.getElementById('sound');
const canvas = intro.querySelector('canvas'), g = canvas.getContext('2d');
let timer, frame, done = false;

function sounds() {
  voice('noise', 100, 2500, 1, 0.25);                    // riser
  voice('sine', 160, 28, 1.3, 0.7, 0.9);                 // logo impact
  voice('noise', 900, 80, 0.6, 0.5, 0.9);
  voice('noise', 300, 5000, 0.7, 0.35, 1.75);            // ears
  voice('sawtooth', 110, 440, 0.6, 0.08, 1.8);
  for (const [i, f] of [440, 659, 880, 1319].entries()) voice('triangle', f, f, 1.8, 0.09, 2.4 + i * 0.06);
}
const dots = Array.from({ length: 90 }, () => [Math.random(), Math.random(), Math.random()]);
function particles() {
  canvas.width = innerWidth; canvas.height = innerHeight;
  g.fillStyle = '#b44cff';
  for (const d of dots) {
    d[1] = (d[1] - 0.0004 - d[2] * 0.0012 + 1) % 1;
    g.globalAlpha = 0.15 + d[2] * 0.5;
    g.beginPath(); g.arc(d[0] * canvas.width, d[1] * canvas.height, 0.6 + d[2] * 2, 0, 7); g.fill();
  }
  frame = requestAnimationFrame(particles);
}
function finish() {
  if (done) return;
  done = true; clearTimeout(timer); replay.hidden = true;
  intro.classList.add('out'); music(true);
  try { sessionStorage.setItem('intro', '1'); } catch {}
  setTimeout(() => { cancelAnimationFrame(frame); intro.remove(); }, 700);
}
let seen = false;
try { seen = sessionStorage.getItem('intro') === '1'; } catch {}
if (seen) { intro.remove(); music(true); }
else {
  particles();
  timer = setTimeout(finish, 6000);
  // Browsers block sound until the first interaction, so offer a replay with it
  setTimeout(() => {
    if (ctx.state === 'running') sounds(); else if (!done) replay.hidden = false;
  }, 100);
  replay.onclick = async () => {
    await ctx.resume(); replay.hidden = true; clearTimeout(timer);
    for (const a of intro.getAnimations({ subtree: true })) { a.currentTime = 0; a.play(); }
    sounds(); timer = setTimeout(finish, 6000);
  };
  intro.addEventListener('click', finish);
  addEventListener('keydown', e => { if (!done && !e.target.closest?.('button')) { e.preventDefault(); finish(); } }, true);
}
addEventListener('pointerdown', () => ctx.resume());
addEventListener('keydown', () => ctx.resume());
