import type { Box, Level } from "./maps";
export const dt = 1 / 30;
export const slots = ["Rifle", "Pistol", "SMG", "Sniper"] as const;
type Gun = {
  name: string;
  about: string;
  damage: number;
  mag: number;
  reload: number;
  rate: number;
  range: number;
  // Damage kept at maximum range. Falloff starts at 40% of the range.
  far: number;
  recoil: number;
  spread: number;
  speed: number;
  ads: number;
  zoom: number;
  auto: boolean;
  scope: boolean;
  // Low-power rifle scope: a lens view without the sniper's blackout.
  optic: boolean;
  quiet: boolean;
  tone: number;
};
function gun(
  name: string,
  about: string,
  [damage, rate, mag, reload]: number[],
  [range, far, spread, recoil]: number[],
  [speed, ads, tone]: number[],
  extra: Partial<Gun> = {},
): Gun {
  return {
    name,
    about,
    damage,
    rate,
    mag,
    reload,
    range,
    far,
    spread,
    recoil,
    speed,
    ads,
    tone,
    zoom: 0.19,
    auto: true,
    scope: false,
    optic: false,
    quiet: false,
    ...extra,
  };
}
// Three guns per slot, in slot order. A gun's slot is floor(id / 3).
export const guns = [
  gun(
    "M4A1",
    "Balanced all-rounder. Easy to control at any range.",
    [27, 780, 30, 1.8],
    [90, 0.65, 0.01, 1],
    [0.96, 10, 126],
    { zoom: 0.42, optic: true },
  ),
  gun(
    "AK-47",
    "Three hits to kill. Kicks hard, sprays wide and slows you down.",
    [34, 600, 30, 2.2],
    [90, 0.75, 0.017, 2],
    [0.91, 8.5, 98],
    { zoom: 0.38, optic: true },
  ),
  gun(
    "AUG",
    "Strongest rifle scope and tight spread. Slower to kill up close.",
    [25, 700, 30, 2.4],
    [105, 0.85, 0.006, 0.8],
    [0.93, 7.5, 142],
    { zoom: 0.52, optic: true },
  ),
  gun(
    "USP-S",
    "Suppressed. Bots notice its shots from far less distance.",
    [34, 340, 12, 1.4],
    [55, 0.65, 0.006, 1.1],
    [1.08, 14, 210],
    { auto: false, quiet: true },
  ),
  gun(
    "Glock 17",
    "Lightest gun here. Fast trigger, weak hits.",
    [25, 460, 17, 1.2],
    [46, 0.55, 0.01, 0.8],
    [1.14, 16, 188],
    { auto: false },
  ),
  gun(
    "Desert Eagle",
    "Two hits to kill. Heavy recoil and only seven rounds.",
    [55, 190, 7, 1.9],
    [65, 0.8, 0.013, 3],
    [1, 10, 88],
    { auto: false },
  ),
  gun(
    "MP5",
    "The accurate SMG. Steady damage with little kick.",
    [23, 800, 30, 1.7],
    [52, 0.6, 0.013, 0.6],
    [1.05, 12, 222],
  ),
  gun(
    "UZI",
    "Fastest fire rate and quick on foot. Useless at a distance.",
    [18, 1050, 32, 1.5],
    [38, 0.45, 0.028, 0.9],
    [1.1, 14, 252],
  ),
  gun(
    "P90",
    "Fifty-round magazine for long sprays. Slow to reload.",
    [20, 900, 50, 2.6],
    [48, 0.6, 0.018, 0.7],
    [1.01, 11, 238],
  ),
  gun(
    "AWM",
    "One hit anywhere kills. The slowest gun in every other way.",
    [110, 42, 5, 3.2],
    [150, 1, 0.055, 4],
    [0.76, 5, 62],
    { zoom: 0.74, auto: false, scope: true },
  ),
  gun(
    "Kar98k",
    "Light bolt-action. Headshots kill, body shots do not.",
    [84, 58, 5, 2.6],
    [140, 1, 0.045, 3],
    [0.9, 7, 78],
    { zoom: 0.62, auto: false, scope: true },
  ),
  gun(
    "SVD Dragunov",
    "Semi-automatic. Two quick hits, with room to miss.",
    [55, 170, 10, 2.8],
    [130, 0.95, 0.05, 2.2],
    [0.83, 6, 84],
    { zoom: 0.66, auto: false, scope: true },
  ),
];
export const starter = [0, 3, 6, 9];
// One gun per slot. Anything unexpected falls back to the starter gun.
export function cleanLoadout(v: unknown): number[] {
  return starter.map((n, slot) => {
    const id = Array.isArray(v) ? v[slot] : n;
    return Number.isInteger(id) && Math.floor(id / 3) === slot ? id : n;
  });
}
export const held = (p: { gun: number; loadout: number[] }) =>
  guns[p.loadout[p.gun]];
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
  use: false,
  gun: 0,
};
export type Input = typeof neutral;
export function player(
  id: string,
  name: string,
  team: number,
  loadout = starter,
) {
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
    loadout,
    ammo: loadout.map((n) => guns[n].mag),
    reserve: loadout.map((n) => guns[n].mag * 4),
    reload: 0,
    cool: 0,
    protect: 0,
    dead: 0,
    seq: 0,
    ping: 0,
    pressed: false,
    using: false,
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
      map.solid.some((b) => overlap(p, b) && b.y > p.y && b.y < p.y + 1.8));
  let speed =
    ((p.crouch ? 2.6 : i.aim ? 3.6 : i.sprint ? 8.6 : 5.8) * held(p).speed) /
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
    for (const b of map.solid)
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
  for (const b of map.solid)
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
  const [w, d] = map.size;
  p.x = clamp(p.x, 0.32 - w, w - 0.32);
  p.z = clamp(p.z, 0.32 - d, d - 0.32);
  // Jump pads throw you high enough to reach a roof.
  if (
    p.ground &&
    p.y < 0.2 &&
    map.pads.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 0.95)
  ) {
    p.vy = 13;
    p.ground = false;
  }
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
    g = held(p);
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
