export const C = {
  MAP: 99, EYE: 1.65, CROUCH: 0.72, CROUCH_SPEED: 5, SPEED: 11, SCOPED: 5, MAXSPEED: 22, JUMP: 7.4, GRAVITY: 20,
  AWP: { mag: 10, reserve: 30, cycle: 1450, reload: 2500, range: 500, head: 200, body: 100, legs: 80 },
  KNIFE: { cycle: 600, range: 2.6, dmg: 40 },
  DRAW: 400, RAPID: 120, RESPAWN: 3000,
  SPAWNS: [[0,70],[0,-70],[70,0],[-70,0],[50,50],[-50,50],[50,-50],[-50,-50]],
};
export const aim = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
