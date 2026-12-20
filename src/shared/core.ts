import type { Box, Level } from "./maps";
export const dt = 1 / 30;
export const guns = [
  {
    name: "Raptor • AR",
    damage: 28,
    mag: 30,
    reload: 1.8,
    rate: 750,
    range: 74,
    recoil: 1,
    spread: 0.009,
    speed: 0.96,
    ads: 10,
    auto: true,
    tone: 126,
  },
  {
    name: "Kite • Pistol",
    damage: 39,
    mag: 12,
    reload: 1.2,
    rate: 340,
    range: 46,
    recoil: 1.3,
    spread: 0.007,
    speed: 1.1,
    ads: 14,
    auto: false,
    tone: 182,
  },
  {
    name: "Viper • SMG",
    damage: 21,
    mag: 36,
    reload: 1.6,
    rate: 900,
    range: 40,
    recoil: 0.7,
    spread: 0.017,
    speed: 1.05,
    ads: 12,
    auto: true,
    tone: 236,
  },
  {
    name: "Atlas • Sniper",
    damage: 85,
    mag: 5,
    reload: 2.4,
    rate: 55,
    range: 100,
    recoil: 3,
    spread: 0.045,
    speed: 0.8,
    ads: 6,
    auto: false,
    tone: 75,
  },
];
export const neutral = {
  seq: 0,
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  jump: false,
  sprint: false,
  crouch: false,
  aim: false,
  fire: false,
  reload: false,
  gun: 0,
};
export type Input = typeof neutral;
export function player(id: string, name: string, team: number) {
  return {
    id,
    name,
    team,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    crouch: false,
    ground: true,
    hp: 100,
    kills: 0,
    deaths: 0,
    score: 0,
    gun: 0,
    ammo: guns.map((g) => g.mag),
    reserve: guns.map((g) => g.mag * 4),
    reload: 0,
    cool: 0,
    protect: 0,
    dead: 0,
    seq: 0,
    ping: 0,
    pressed: false,
    aim: 0,
    shots: 0,
    life: 0,
  };
}
export type Player = ReturnType<typeof player>;
export const eye = (p: Player) => (p.crouch ? 1.04 : 1.57);
export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
function overlap(p: Player, b: Box) {
  return (
    Math.abs(p.x - b.x) < b.w / 2 + 0.32 && Math.abs(p.z - b.z) < b.d / 2 + 0.32
  );
}
export function move(p: Player, i: Input, map: Level) {
  if (!p.hp) return;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  p.crouch =
    i.crouch ||
    (p.crouch &&
      map.boxes.some((b) => overlap(p, b) && b.y > p.y && b.y < p.y + 1.8));
  let speed =
    ((p.crouch ? 2.6 : i.aim ? 3.6 : i.sprint ? 8.6 : 5.8) *
      guns[p.gun].speed) /
    Math.max(1, Math.hypot(i.x, i.z));
  const c = Math.cos(i.yaw),
    s = Math.sin(i.yaw);
  p.vx += ((i.x * c + i.z * s) * speed - p.vx) * 0.42;
  p.vz += ((i.z * c - i.x * s) * speed - p.vz) * 0.42;
  if (p.ground && i.jump) p.vy = 7.4;
  const height = p.crouch ? 1.25 : 1.8;
  for (const a of ["x", "z"] as const) {
    const old = p[a];
    p[a] += dt * (a === "x" ? p.vx : p.vz);
    for (const b of map.boxes)
      if (overlap(p, b) && p.y + height > b.y && p.y < b.y + b.h) {
        if (b.y + b.h - p.y <= 0.39 && p.ground) p.y = b.y + b.h;
        else {
          p[a] = old;
          if (a === "x") p.vx = 0;
          else p.vz = 0;
          break;
        }
      }
  }
  p.vy -= 21 * dt;
  let y = p.y + p.vy * dt;
  for (const b of map.boxes)
    if (overlap(p, b)) {
      if (p.y >= b.y + b.h && y < b.y + b.h) y = b.y + b.h;
      if (p.y + height <= b.y && y + height > b.y) {
        y = b.y - height;
        p.vy = 0;
      }
    }
  p.ground = y <= 0 || (y >= p.y && p.vy < 0);
  if (p.ground) p.vy = 0;
  p.y = Math.max(0, y);
}
export type Vec = [number, number, number];
// Slab intersection, shared by cover and player hit regions.
export function ray(o: Vec, d: Vec, b: Box) {
  let near = 0,
    far = Infinity;
  const center = [b.x, b.y + b.h / 2, b.z],
    half = [b.w / 2, b.h / 2, b.d / 2];
  for (let j = 0; j < 3; j++) {
    const a = center[j] - o[j];
    if (Math.abs(d[j]) < 1e-8) {
      if (Math.abs(a) > half[j]) return Infinity;
      continue;
    }
    const t = a / d[j],
      r = Math.abs(half[j] / d[j]);
    near = Math.max(near, t - r);
    far = Math.min(far, t + r);
    if (near > far) return Infinity;
  }
  return near;
}
export function weapon(p: Player, i: Input) {
  if (!p.hp) return false;
  p.protect = Math.max(0, p.protect - dt);
  p.cool = Math.max(0, p.cool - dt);
  if (p.gun !== i.gun) {
    p.gun = i.gun;
    p.reload = 0;
    p.cool = Math.max(0.24, p.cool);
    p.aim = 0;
  }
  const n = p.gun,
    g = guns[n];
  p.aim = clamp(p.aim + (i.aim ? 1 : -1) * dt * g.ads, 0, 1);
  if (p.reload > 0) {
    p.reload = Math.max(0, p.reload - dt);
    if (!p.reload) {
      const add = Math.min(g.mag - p.ammo[n], p.reserve[n]);
      p.ammo[n] += add;
      p.reserve[n] -= add;
    }
  } else if ((i.reload || !p.ammo[n]) && p.reserve[n] && p.ammo[n] < g.mag)
    p.reload = g.reload;
  const fire =
    i.fire &&
    (g.auto || !p.pressed) &&
    !p.reload &&
    p.cool < 1e-6 &&
    p.ammo[n] > 0;
  p.pressed = i.fire;
  if (fire) {
    p.shots++;
    p.protect = 0;
    p.ammo[n]--;
    p.cool = 60 / g.rate;
  }
  return fire;
}
