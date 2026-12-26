// Box: [x, z, width, depth, height, material, baseY]
const b = (...a) => a;
const blk = (...a) => a;
const seg = (x1, z1, x2, z2, h, m, t = 1.5) => x1 === x2 ? [x1, (z1 + z2) / 2, t, Math.abs(z2 - z1), h, m] : [(x1 + x2) / 2, z1, Math.abs(x2 - x1), t, h, m];
// Sandstone: 140 x 140. T spawn south, CT spawn north, A site north-east, B site north-west, mid in the centre.
export const HVH = [
  blk(0,-70,142,2,8,'stone'), blk(0,70,142,2,8,'stone'), blk(-70,0,2,142,8,'stone'), blk(70,0,2,142,8,'stone'),
  // mid corridor: walls with connectors, an arch and a wooden barrier
  seg(-8,48,-8,34,5,'plaster'), seg(-8,28,-8,14,5,'plaster'), seg(-8,8,-8,-12,5,'plaster'),
  seg(8,48,8,34,5,'plaster'), seg(8,28,8,14,5,'plaster'), seg(8,8,8,-12,5,'plaster'),
  blk(0,-6,16,2,1.6,'stone',4.4), seg(-14,-22,-3,-22,3.2,'wood',1), seg(3,-22,14,-22,3.2,'wood',1),
  blk(0,24,3,3,1.5,'wood'), blk(-3,38,2,2,1.2,'wood'), blk(0,-30,10,1.2,1.2,'stone'),
  // east: palace, booths, catwalk with stairs
  blk(33,31,22,22,7,'stone'), blk(51,3,22,18,7,'plaster'), blk(62,40,12,14,6,'stone'),
  blk(12.5,-16,2,6,.5,'stone'), blk(14.5,-16,2,6,1,'stone'), blk(16.5,-16,2,6,1.5,'stone'), blk(18.5,-16,2,6,2,'stone'), blk(27,-16,16,6,2,'stone'),
  blk(24,-8,1,12,3.2,'wood'), blk(30,-2,2.5,2.5,1.4,'wood'), blk(24,10,2,6,1.8,'plaster'),
  // west: apartments, kitchen, ledge
  blk(-34,28,18,24,7,'plaster'), blk(-52,-6,20,16,8,'stone'), blk(-62,26,10,10,6,'stone'),
  seg(-36,-26,-36,-14,4,'plaster',1), blk(-24,-26,12,1,3.2,'wood'), blk(-22,-20,10,2,1.5,'stone',3.6),
  blk(-20,-14,10,8,1.2,'stone'), blk(-20,-8.5,10,1,.6,'stone'), blk(-30,0,3,3,1.6,'wood'),
  // A site: stepped platform, crates, booth
  blk(50,-26.5,24,2,.4,'stone'), blk(50,-28.5,24,2,.8,'stone'), blk(50,-41,26,22,1.2,'stone'),
  blk(50,-54.7,14,1.8,.4,'stone'), blk(50,-52.9,14,1.8,.8,'stone'),
  blk(44,-38,3,3,2,'wood',1.2), blk(53,-35,2.2,2.2,1.5,'wood',1.2), blk(58,-46,4,3,2.5,'metal',1.2), blk(46,-47,2.5,2.5,1.6,'wood',1.2),
  blk(62,-24,7,7,3.5,'stone'),
  // B site: low platform, van, crates
  blk(-49,-42,26,20,.6,'stone'), blk(-50,-40,5,2.4,2.2,'metal',.6), blk(-42,-36,3,3,2,'wood',.6),
  blk(-58,-46,3,3,1.6,'wood',.6), blk(-46,-48,4,3,3,'stone',.6),
  // CT spawn and cover around the map
  seg(-16,-68,-16,-62,5,'plaster'), seg(-16,-56,-16,-52,5,'plaster'), seg(16,-68,16,-62,5,'plaster'), seg(16,-56,16,-52,5,'plaster'),
  seg(-16,-52,-9,-52,3.2,'wood',1), seg(9,-52,16,-52,3.2,'wood',1),
  blk(16,40,2.5,2.5,1.3,'wood'), blk(-16,44,2.5,2.5,1.3,'wood'), blk(36,52,3,3,2,'metal'), blk(-36,52,3,3,2,'metal'),
];
export const HVH_SPAWNS = [[-22,62],[0,64],[22,62],[-36,58],[36,58],[12,55],[-12,55],[-48,60],[-8,-64],[8,-64],[0,-60],[-12,-58],[12,-58],[0,-66],[-4,-56],[4,-56]];
export const PEN = { wood: [4, .8], plaster: [2.2, .65], metal: [1.2, .5], stone: [0, 0] };
export const bounds = w => [[w[0]-w[2]/2, w[6]||0, w[1]-w[3]/2], [w[0]+w[2]/2, (w[6]||0)+w[4], w[1]+w[3]/2]];
export function slab(o, d, min, max) {
  let near = 0, far = Infinity;
  for (let i = 0; i < 3; i++) {
    let a = (min[i]-o[i])/d[i], c = (max[i]-o[i])/d[i];
    if (a > c) [a, c] = [c, a];
    near = Math.max(near, a); far = Math.min(far, c);
    if (near > far) return null;
  }
  return [near, far];
}
// What survives of a bullet after the walls in front of distance `dist`
export function trace(walls, o, d, dist) {
  const hits = walls.map(w => [w[5], slab(o, d, ...bounds(w))]).filter(h => h[1] && h[1][0] < dist).sort((a, c) => a[1][0]-c[1][0]);
  let mult = 1; const marks = [];
  for (const [m, [near, far]] of hits) {
    marks.push(near);
    const [max, keep] = PEN[m], t = far - near;
    if (t >= max) return { mult: 0, stop: near, marks };
    mult *= keep * (1 - .5 * t / max);
  }
  return { mult, stop: Infinity, marks };
}
// Dust: original desert three-lane map for FFA and Teams. Teams spawn south and north.
export const DUST = [
  blk(0,-70,142,2,9,'stone'), blk(0,70,142,2,9,'stone'), blk(-70,0,2,142,9,'stone'), blk(70,0,2,142,9,'stone'),
  seg(-24,40,-24,8,6,'plaster'), seg(-24,0,-24,-30,6,'plaster'), seg(24,40,24,-6,6,'plaster'), seg(24,-14,24,-30,6,'plaster'),
  // mid doors
  seg(-24,-18,-3,-18,5,'stone'), seg(3,-18,24,-18,5,'stone'), blk(0,-18,6,1.5,1,'stone',4), blk(5,12,3,3,1.6,'wood'), blk(-9,-2,2.5,2.5,1.2,'wood'),
  // tunnels (west)
  blk(-58,15,22,20,4,'stone'), blk(-35.5,15,23,20,1,'stone',4), blk(-30,22,2,2,1.3,'wood'), blk(-55,-12,4,4,2,'wood'),
  // long (east)
  seg(24,34,42,34,6,'stone'), seg(50,34,70,34,6,'stone'), blk(46,34,8,1.5,1,'wood',4), blk(40,10,14,16,7,'plaster'), blk(64,-4,4,8,2,'metal'),
  // A site, north east
  blk(48,-33.75,28,1.5,.4,'stone'), blk(48,-35.25,28,1.5,.8,'stone'), blk(48,-46,28,20,1.2,'stone'),
  blk(42,-44,3,3,2,'wood',1.2), blk(55,-49,4,3,2.4,'metal',1.2), blk(58,-40,2.5,2.5,1.5,'wood',1.2),
  // B site, north west
  blk(-50,-46,24,18,.6,'stone'), blk(-54,-44,3,3,2,'wood',.6), blk(-44,-50,5,2.4,2,'metal',.6), seg(-36,-30,-58,-30,5,'plaster'),
  // spawn cover
  blk(-12,48,4,2,1.4,'wood'), blk(14,48,3,3,2,'wood'), blk(-12,-48,3,3,2,'wood'), blk(14,-48,4,2,1.4,'wood'),
];
export const DUST_SPAWNS = [[0,62],[0,-62],[-50,55],[50,55],[-55,-20],[55,-15],[-40,-62],[58,-62],[12,0],[-60,40]];
