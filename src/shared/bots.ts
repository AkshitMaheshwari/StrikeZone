import {
  clamp,
  dt,
  eye,
  guns,
  held,
  neutral,
  type Input,
  type Player,
  type Vec,
} from "./core";
import { doorNear, type Arena, type Point } from "./maps";
import { Match, defaults } from "./match";
import { Nav, type Spot } from "./nav";
export const levels = ["Easy", "Normal", "Hard"] as const;
export type Difficulty = (typeof levels)[number];
// Seconds to react, aim error in radians, turning speed, and pause scale.
const skill = {
  Easy: { react: 0.75, error: 0.085, turn: 5, rest: 1.7 },
  Normal: { react: 0.42, error: 0.05, turn: 8, rest: 1 },
  Hard: { react: 0.22, error: 0.028, turn: 13, rest: 0.6 },
};
const names =
  "Ghost Nomad Wolf Echo Viktor Jinx Sable Rook Koda Blaze Onyx Hawk Zero Mara Dagger Frost Raven Tango Pike Saber".split(
    " ",
  );
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const chance = (p: number) => Math.random() < p;
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const randomLoadout = () => [0, 1, 2, 3].map((s) => s * 3 + pick([0, 1, 2]));

class Bot {
  life = -1;
  // Temperament, rolled again on every life.
  react = 0;
  error = 0;
  turn = 0;
  brave = 0;
  restless = 0;
  headshots = 0;
  favorite = 0;
  // Current plan.
  path: Spot[] = [];
  hold = 0;
  look = 0;
  glance = 0;
  sprint = false;
  // Current fight.
  target?: Player;
  visible = false;
  ready = 0;
  seen?: Spot;
  memory = 0;
  fleeing = 0;
  offYaw = 0;
  offPitch = 0;
  high = false;
  // Timers that keep movement and trigger use irregular.
  sense = 0;
  strafe = 0;
  push = 0;
  dodge = 0;
  crouch = 0;
  burst = 0;
  rest = 0;
  tap = 0;
  slot = 0;
  swap = 0;
  stuck = 0;
  from: Point = [0, 0];
  constructor(
    public p: Player,
    public all: Bots,
  ) {}
  reset() {
    const s = skill[this.all.difficulty];
    this.life = this.p.life;
    this.react = s.react * rand(0.7, 1.4);
    this.error = s.error * rand(0.7, 1.35);
    this.turn = s.turn * rand(0.75, 1.3);
    this.brave = rand(0.1, 1);
    this.restless = rand(0.3, 1);
    this.headshots = rand(0.05, 0.4);
    this.favorite = pick([0, 0, 0, 2, 2, 3]);
    this.slot = this.favorite;
    this.path = [];
    this.target = this.seen = undefined;
    this.visible = false;
    this.memory = this.fleeing = this.burst = this.rest = this.stuck = 0;
    this.hold = rand(0, 1.2);
    this.look = this.p.yaw;
  }
  heard(at: Spot, urgent: boolean) {
    if (this.visible) return;
    const blur = urgent ? 1.5 : 5;
    this.seen = [
      at[0] + rand(-blur, blur),
      at[1] + rand(-blur, blur),
      at[2] ?? 0,
    ];
    this.memory = rand(2, 6);
    this.look = Math.atan2(this.p.x - at[0], this.p.z - at[1]);
    this.hold = urgent ? 0 : Math.min(this.hold, 0.4);
    if (urgent || chance(this.brave * 0.6)) this.travel(this.seen);
  }
  travel(to: Spot) {
    // One route search per tick across all bots keeps frames even. The rest
    // stay put and ask again on the next tick.
    if (this.all.searches-- <= 0) return;
    this.path = this.all.nav.path([this.p.x, this.p.z, this.p.y], to);
    this.sprint = chance(0.55);
    this.stuck = 0;
  }
  scan() {
    const { p, all } = this;
    let best = Infinity,
      found: Player | undefined;
    for (const q of all.match.players) {
      if (q.team === p.team || !q.hp || q.protect > 0) continue;
      const d = dist(p, q),
        angle = Math.abs(wrap(Math.atan2(p.x - q.x, p.z - q.z) - p.yaw));
      if (angle > (q === this.target ? 2.4 : 1.15) && d > 3.5) continue;
      if (d > 80 || !all.sees(p, q)) continue;
      // Mostly nearest first, but not reliably.
      const score = d * rand(0.7, 1.3) * (q === this.target ? 0.6 : 1);
      if (score < best) {
        best = score;
        found = q;
      }
    }
    if (found && (found !== this.target || !this.visible)) {
      const same = found === this.target && this.memory > 0;
      this.ready = this.react * rand(0.7, 1.4) * (same ? 0.4 : 1);
      this.high = chance(this.headshots);
      this.offYaw = rand(-1, 1) * this.error * 3;
      this.offPitch = rand(-1, 1) * this.error * 1.5;
      this.choose(dist(p, found));
    }
    this.visible = !!found;
    if (found) {
      this.target = found;
      this.seen = [found.x, found.z, found.y];
      this.memory = rand(3, 8);
    }
  }
  choose(d: number) {
    const { p } = this,
      usable = (s: number) => p.ammo[s] + p.reserve[s] > 0;
    let want = this.favorite;
    if (d < 9 && want === 3) want = chance(0.6) ? 2 : 1;
    else if (d > 38 && want === 2 && chance(0.6)) want = 0;
    else if (chance(0.1)) want = pick([0, 1, 2]);
    this.slot = usable(want) ? want : ([0, 2, 3, 1].find(usable) ?? 1);
  }
  wander() {
    const { p, all } = this,
      { nav, match } = all,
      side = p.team === 1 ? 1 : -1;
    const kind = Math.random(),
      kits = match.map.pickups.filter(
        (k, j) =>
          !match.pickups[j] &&
          (k.kind === "med"
            ? p.hp < 75
            : p.reserve[this.favorite] < held(p).mag),
      );
    if (kits.length && chance(0.75)) {
      kits.sort(
        (a, b) =>
          Math.hypot(a.pos[0] - p.x, a.pos[1] - p.z) -
          Math.hypot(b.pos[0] - p.x, b.pos[1] - p.z),
      );
      return this.travel([...kits[0].pos, kits[0].y]);
    }
    const mates = match.players.filter(
      (q) => q !== p && q.hp && q.team === p.team,
    );
    if (kind < 0.15 && mates.length) {
      const q = pick(mates);
      return this.travel([q.x + rand(-5, 5), q.z + rand(-5, 5), q.y]);
    }
    // Sample a few spots and lean towards enemy ground, more so when brave.
    let best = -Infinity,
      goal: Spot = [0, 0];
    for (let j = 0; j < 5; j++) {
      const c = nav.center(pick(nav.cells)),
        score =
          c[0] * side * this.brave * 0.5 +
          rand(0, 45) -
          (Math.abs(c[0]) > nav.map.size[0] - 8 ? 25 : 0);
      if (score > best) {
        best = score;
        goal = c;
      }
    }
    this.travel(goal);
  }
  flee() {
    const { p, all, target } = this;
    let best = -Infinity,
      goal: Spot | undefined;
    for (let j = 0; j < 10; j++) {
      const c = all.nav.center(pick(all.nav.cells)),
        away = Math.hypot(c[0] - p.x, c[1] - p.z);
      if (away > 22 || away < 3) continue;
      const hidden =
        !target ||
        !all.open(
          [target.x, target.y + eye(target), target.z],
          [c[0], c[2] + 1, c[1]],
        );
      const score = (hidden ? 20 : 0) - away + rand(0, 8);
      if (score > best) {
        best = score;
        goal = c;
      }
    }
    if (goal) this.travel(goal);
    this.sprint = true;
  }
  think(): Input {
    const { p, all } = this,
      i: Input = { ...neutral, seq: p.seq + 1 };
    if (this.life !== p.life) this.reset();
    if ((this.sense -= dt) <= 0) {
      this.sense = rand(0.09, 0.2);
      this.scan();
    }
    const q = this.target;
    if (this.visible && (!q?.hp || q.protect > 0)) this.visible = false;
    if (!this.visible) this.memory -= dt;
    if (this.memory <= 0) this.target = undefined;
    this.fleeing -= dt;
    this.swap -= dt;
    const fight = this.visible && q,
      gap = q ? dist(p, q) : 0;
    let wx = 0,
      wz = 0,
      yaw = this.look,
      pitch = 0;

    if (fight) {
      const far = gap,
        scoped = held(p).scope;
      this.ready -= dt;
      // Aim wanders around the target and settles while tracking it.
      const drift = Math.sqrt(dt) * this.error * 1.7,
        size = this.error * (scoped ? 0.55 : 1);
      this.offYaw += rand(-1, 1) * drift * 1.7 - this.offYaw * dt * 2.6;
      this.offPitch += rand(-1, 1) * drift * 0.8 - this.offPitch * dt * 3.2;
      const height = this.high ? eye(q) + 0.02 : eye(q) * 0.62;
      yaw =
        Math.atan2(p.x - q.x, p.z - q.z) +
        clamp(this.offYaw, -4 * size, 4 * size);
      pitch =
        Math.atan2(q.y + height - p.y - eye(p), Math.max(0.5, far)) +
        clamp(this.offPitch, -2 * size, 2 * size);
      this.look = yaw;
      if (p.hp < 45 && this.fleeing < -4 && chance((1.1 - this.brave) * 0.04)) {
        this.fleeing = rand(2, 4.5);
        this.flee();
      }
      if (this.fleeing <= 0) {
        // Change footwork at irregular moments.
        if ((this.dodge -= dt) <= 0) {
          this.dodge = rand(0.18, 1.3);
          this.strafe = pick([-1, -1, 0, 1, 1]) * rand(0.5, 1);
          const ideal = [22, 9, 11, 40][p.gun];
          this.push = clamp(
            (far - ideal) / 12 + rand(-0.8, 0.5 + this.brave * 0.4),
            -1,
            1,
          );
          this.crouch = chance(0.14) ? rand(0.4, 1.4) : 0;
          if (chance(0.09 * this.restless) && far < 25) i.jump = true;
        }
        const a = Math.atan2(p.x - q.x, p.z - q.z),
          s = Math.sin(a),
          c = Math.cos(a);
        wx = this.strafe * c - this.push * s;
        wz = -this.strafe * s - this.push * c;
        if (!all.nav.free(p.x + wx * 1.1, p.z + wz * 1.1, p.y)) {
          this.strafe *= -1;
          this.push = rand(-0.4, 0.4);
          wx = wz = 0;
        }
        this.path = [];
      }
      i.aim = scoped || far > 12 + this.restless * 6;
      i.crouch = (this.crouch -= dt) > 0;
      if (p.gun !== 1 && !p.ammo[p.gun] && far < 14 && this.swap <= 0) {
        this.slot = chance(0.5) ? 1 : p.gun;
        this.swap = 2;
      }
      this.trigger(i, yaw, far);
    } else {
      this.burst = 0;
      if (this.hold > 0) {
        this.hold -= dt;
      } else if (!this.path.length) {
        if (this.seen && this.memory > 0) {
          this.travel(this.seen);
          if (this.path.length) this.seen = undefined;
        } else if (chance(0.3 * (1.2 - this.restless))) {
          this.hold = rand(0.5, 3.2);
        } else this.wander();
      }
      if ((this.glance -= dt) <= 0) {
        this.glance = rand(0.5, 2.4);
        const next = this.path[0];
        const ahead = next
          ? Math.atan2(p.x - next[0], p.z - next[1])
          : this.look;
        this.look =
          ahead + (chance(0.35) ? rand(-1.3, 1.3) : rand(-0.25, 0.25));
        if (chance(0.03)) i.jump = true;
      }
      yaw = this.look;
      const n = p.gun;
      i.reload = p.ammo[n] < held(p).mag * 0.6 && !p.reload && this.memory < 4;
      if (p.ammo[this.favorite] + p.reserve[this.favorite])
        if (this.memory <= 0) this.slot = this.favorite;
    }

    if ((!fight || this.fleeing > 0) && this.path.length && this.hold <= 0) {
      let next = this.path[0];
      if (Math.hypot(next[0] - p.x, next[1] - p.z) < 0.4) {
        this.path.shift();
        next = this.path[0];
        if (next && !fight && chance(0.7))
          this.look =
            Math.atan2(p.x - next[0], p.z - next[1]) + rand(-0.3, 0.3);
      }
      if (next) {
        const d = Math.hypot(next[0] - p.x, next[1] - p.z) || 1;
        wx = (next[0] - p.x) / d;
        wz = (next[1] - p.z) / d;
        i.sprint = this.sprint || this.fleeing > 0;
        // Open a shut door in the way. The trigger works on each new press.
        const j = doorNear(all.match.map, p);
        if (j >= 0 && all.match.map.live[j]) {
          const { box } = all.match.map.props[j];
          if (Math.hypot(box.x - p.x, box.z - p.z) < 1.5) i.use = !p.using;
        }
      }
      // Give up on a route that is not getting anywhere.
      if ((this.stuck += dt) > 0.8) {
        if (Math.hypot(p.x - this.from[0], p.z - this.from[1]) < 0.5) {
          i.jump = true;
          this.path = [];
        }
        this.from = [p.x, p.z];
        this.stuck = 0;
      }
    }

    const step = this.turn * dt,
      dy = wrap(yaw - p.yaw);
    i.yaw = wrap(p.yaw + clamp(dy * 0.42, -step, step));
    i.pitch = clamp(
      p.pitch + clamp((pitch - p.pitch) * 0.42, -step, step),
      -1.5,
      1.5,
    );
    // World direction to the input's local axes.
    const c = Math.cos(i.yaw),
      s = Math.sin(i.yaw);
    i.x = clamp(wx * c - wz * s, -1, 1);
    i.z = clamp(wx * s + wz * c, -1, 1);
    i.gun = this.slot;
    return i;
  }
  trigger(i: Input, yaw: number, far: number) {
    const { p, all } = this,
      g = held(p),
      rest = skill[all.difficulty].rest;
    this.rest -= dt;
    this.tap -= dt;
    if (
      this.ready > 0 ||
      p.gun !== this.slot ||
      far > g.range ||
      Math.abs(wrap(yaw - p.yaw)) > 0.05 + 0.4 / Math.max(2, far)
    )
      return;
    if (g.scope && p.aim < 0.92) return;
    if (all.blocked(p, far)) return;
    if (g.auto) {
      if (this.burst > 0) {
        this.burst -= dt;
        i.fire = true;
        if (this.burst <= 0) this.rest = rand(0.08, 0.35 + far * 0.012) * rest;
      } else if (this.rest <= 0)
        this.burst = far < 8 ? rand(0.4, 1.4) : rand(0.1, 0.55);
    } else if (this.tap <= 0 && !p.cool) {
      i.fire = true;
      this.tap = (g.scope ? rand(0.15, 0.9) : rand(0.04, 0.3)) * rest;
    }
  }
}

export class Bots {
  nav: Nav;
  bots: Bot[] = [];
  searches = 1;
  constructor(
    public match: Match,
    public difficulty: Difficulty,
  ) {
    this.nav = new Nav(match.map);
  }
  add(id: string, name: string, team: number) {
    const p = this.match.add(id, name, team, undefined, randomLoadout());
    this.bots.push(new Bot(p, this));
  }
  // True when no solid piece lies between two points. Runs many times per
  // tick, so it avoids allocating.
  open(a: Vec, b: Vec) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    for (const k of this.match.map.solid) {
      if (k.style === "wire" || k.style === "glass") continue;
      let near = 0,
        far = 1;
      const hw = k.w / 2,
        hd = k.d / 2;
      let t1 = (k.x - hw - a[0]) / (dx || 1e-9),
        t2 = (k.x + hw - a[0]) / (dx || 1e-9);
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near > far) continue;
      t1 = (k.z - hd - a[2]) / (dz || 1e-9);
      t2 = (k.z + hd - a[2]) / (dz || 1e-9);
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near > far) continue;
      t1 = (k.y - a[1]) / (dy || 1e-9);
      t2 = (k.y + k.h - a[1]) / (dy || 1e-9);
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near <= far) return false;
    }
    return true;
  }
  sees(p: Player, q: Player) {
    const from: Vec = [p.x, p.y + eye(p), p.z];
    return (
      this.open(from, [q.x, q.y + eye(q), q.z]) ||
      this.open(from, [q.x, q.y + 0.8, q.z])
    );
  }
  // A teammate is standing in the line of fire.
  blocked(p: Player, far: number) {
    const x = -Math.sin(p.yaw),
      z = -Math.cos(p.yaw);
    return this.match.players.some((q) => {
      if (q === p || !q.hp || q.team !== p.team || Math.abs(q.y - p.y) > 1.8)
        return false;
      const t = (q.x - p.x) * x + (q.z - p.z) * z;
      return (
        t > 0 &&
        t < far &&
        Math.hypot(q.x - p.x - t * x, q.z - p.z - t * z) < 0.55
      );
    });
  }
  step(inputs: Map<string, Input>) {
    const m = this.match;
    if (m.result) return;
    this.searches = 1;
    for (const b of this.bots) {
      if (b.p.hp) inputs.set(b.p.id, b.think());
      // A fresh set of guns for the next life.
      else if (b.life === b.p.life) {
        b.p.loadout = randomLoadout();
        b.life = -1;
      }
    }
    const before = m.events.length;
    m.step(inputs);
    for (const e of m.events.slice(before)) {
      const q = m.players.find((v) => v.id === e.id);
      if (!q) continue;
      if (e.kind === "hit")
        this.bots.find((b) => b.p.id === e.other)?.heard([q.x, q.z, q.y], true);
      if (e.kind !== "shot") continue;
      const reach = guns[e.gun!].quiet ? 9 : 32;
      for (const b of this.bots)
        if (
          b.p.hp &&
          b.p.team !== q.team &&
          b.memory <= 0 &&
          dist(b.p, q) < reach &&
          chance(0.2)
        )
          b.heard([q.x, q.z, q.y], false);
    }
  }
}

/** You and `count - 1` allies against `count` enemies. */
export function skirmish(
  map: Arena,
  name: string,
  loadout: number[],
  options: {
    count: number;
    difficulty: Difficulty;
    minutes: number;
    target: number;
  },
) {
  const { count, difficulty, minutes, target } = options;
  const m = new Match({ ...defaults, map, minutes, target });
  m.local = true;
  m.add("me", name || "Operator", 1, undefined, loadout);
  const bots = new Bots(m, difficulty),
    pool = names
      .filter((n) => n.toLowerCase() !== name.toLowerCase())
      .map((n) => [Math.random(), n] as const)
      .sort((a, b) => a[0] - b[0]);
  for (let j = 0; j < count * 2 - 1; j++)
    bots.add("bot" + j, pool[j][1], j < count - 1 ? 1 : 2);
  return bots;
}
