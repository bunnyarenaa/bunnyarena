// Box: [x, z, width, depth, height, material, baseY]
const b = (...a) => a;
export const HVH = [
  b(0,-46,94,2,8,'stone'), b(0,46,94,2,8,'stone'), b(-46,0,2,94,8,'stone'), b(46,0,2,94,8,'stone'),
  // mid corridor with connectors, arch and doors
  b(-9,16,2,20,5,'plaster'), b(-9,-6,2,12,5,'plaster'), b(9,18,2,16,5,'plaster'), b(9,-3,2,14,5,'plaster'),
  b(0,-6,16,1.5,1.5,'stone',4), b(-3.5,-14,5,.6,3,'wood'), b(3.5,-14,3,.6,3,'wood'), b(0,12,3,3,1.5,'wood'),
  // buildings
  b(-28,14,18,14,7,'stone'), b(28,14,18,14,7,'stone'), b(-18,34,12,6,6,'plaster'), b(18,34,12,6,6,'plaster'),
  // A site, catwalk and stairs
  b(34,-33,16,14,1.2,'stone'), b(34,-25,8,2,.6,'stone'), b(27,-19,3,3,2,'wood'), b(31,-22,2,2,1.4,'wood'), b(20,-29,4,2,2.5,'metal'),
  b(12.5,-8,1.5,5,.5,'stone'), b(14,-8,1.5,5,1,'stone'), b(15.5,-8,1.5,5,1.5,'stone'), b(21,-8,9.5,5,2,'stone'), b(27,-1,14,.5,3,'plaster'),
  // B site
  b(-36,-34,14,12,.6,'stone'), b(-30,-23,4,3,2,'wood'), b(-22,-19,2.2,5,1.7,'metal'), b(-35,-14,6,.6,3,'wood'), b(-24,-4,12,.8,3.5,'plaster'),
  // CT side dividers
  b(14,-36,.8,14,4,'wood'), b(-14,-36,.5,14,4,'metal'), b(0,-28,6,2,2.2,'stone'),
];
export const HVH_SPAWNS = [[0,40],[0,-40],[38,30],[-38,30],[39,-10],[-39,-10],[22,-40],[-22,-40]];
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
