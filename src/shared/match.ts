import { arena, doorNear, setLive, type Arena, type Point } from "./maps";
import {
  player,
  neutral,
  move,
  ray,
  weapon,
  guns,
  held,
  eye,
  dt,
  type Player,
  type Input,
  type Vec,
} from "./core";
export const modes = ["Team Deathmatch", "Free for All", "Conquest"] as const;
export const defaults = {
  name: "Squad room",
  mode: modes[0] as (typeof modes)[number],
  map: "Iron Yard" as Arena,
  limit: 8,
  minutes: 5,
  target: 25,
  teamSize: 4,
  friendly: false,
  delay: 3,
};
export type Rules = typeof defaults;
export type Event = {
  kind: string;
  id: string;
  other?: string;
  head?: boolean;
  pos?: Vec;
  gun?: number;
  // What caused it, when that was not a gun.
  cause?: string;
};
export type Frame = {
  tick: number;
  remaining: number;
  players: Player[];
  scores: number[];
  zones: Zone[];
  events: Event[];
  result: string;
  // Ticks until each map pickup returns. Zero means it is available.
  pickups: number[];
  // One digit per map prop: 1 is shut or intact, 0 is open or destroyed.
  props: string;
};
type Zone = { pos: Point; owner: number; value: number; contested: boolean };
export function damage(gun: number, head: boolean, dist = 0) {
  const g = guns[gun],
    t = Math.max(0, Math.min(1, (dist / g.range - 0.4) / 0.6));
  return Math.round(g.damage * (1 - (1 - g.far) * t) * (head ? 2 : 1));
}
// Seconds before a door shuts, glass is replaced or a barrel returns.
const restore = { door: 12, glass: 45, barrel: 40 };
export class Match implements Omit<Frame, "props"> {
  tick = 0;
  remaining: number;
  players: Player[] = [];
  scores = [0, 0];
  zones: Zone[];
  events: Event[] = [];
  result = "";
  map;
  history: Player[][] = [];
  pickups: number[];
  timers: number[];
  // Offline matches have no network delay to compensate for.
  local = false;
  constructor(
    public rules: Rules,
    public practice = false,
  ) {
    this.map = arena(rules.map);
    this.local = practice;
    this.pickups = this.map.pickups.map(() => 0);
    this.timers = this.map.props.map(() => 0);
    this.remaining = rules.minutes * 60;
    this.zones = this.map.zones.map((pos) => ({
      pos,
      value: 0,
      owner: 0,
      contested: false,
    }));
  }
  add(id: string, name: string, team: number, pos?: Point, loadout?: number[]) {
    const p = player(id, name, team, loadout);
    this.players.push(p);
    this.spawn(p, pos);
    return p;
  }
  spawn(p: Player, pos?: Point) {
    let best = -Infinity,
      chosen = this.map.spawns[0];
    for (const spot of this.map.spawns) {
      if (this.rules.mode !== modes[1] && p.team !== (spot[0] < 0 ? 1 : 2))
        continue;
      const separation = Math.min(
        30,
        ...this.players
          .filter((q) => q !== p && q.hp)
          .map((q) => Math.hypot(q.x - spot[0], q.z - spot[1])),
      );
      const score = separation + Math.random() * 6;
      if (score > best) {
        best = score;
        chosen = spot;
      }
    }
    const [x, z] = pos || chosen;
    Object.assign(p, player(p.id, p.name, p.team, p.loadout), {
      x,
      z,
      yaw: x < 0 ? -Math.PI / 2 : Math.PI / 2,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      protect: this.practice ? 0 : 2,
      seq: p.seq,
      life: p.life + 1,
      shots: p.shots,
      ping: p.ping,
    });
  }
  shoot(p: Player) {
    const id = p.loadout[p.gun],
      g = held(p),
      spread = g.spread * (1 - 0.96 * p.aim) * (p.crouch ? 0.7 : 1);
    const yaw = p.yaw + (Math.random() - 0.5) * spread,
      pitch = p.pitch + (Math.random() - 0.5) * spread;
    const o: Vec = [p.x, p.y + eye(p), p.z],
      d: Vec = [
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      ];
    let dist = g.range,
      victim: Player | undefined,
      head = false;
    for (const b of this.map.solid)
      if (b.style !== "wire" && b.style !== "glass")
        dist = Math.min(dist, ray(o, d, b));
    const past =
      this.history.at(
        this.local ? -1 : -Math.min(6, Math.round(p.ping / 67) + 2),
      ) || this.players;
    for (const q of past) {
      const current = this.players.find((v) => v.id === q.id);
      if (
        !current ||
        current === p ||
        current.life !== q.life ||
        !current.hp ||
        !q.hp ||
        current.protect > 0
      )
        continue;
      const h = eye(q) - 0.16;
      for (const top of [false, true]) {
        const size = top ? 0.42 : 0.64;
        const t = ray(o, d, {
          x: q.x,
          y: q.y + (top ? h : 0),
          z: q.z,
          w: size,
          d: size,
          h: top ? 0.41 : h,
          style: "",
        });
        if (t < dist) {
          victim = current;
          dist = t;
          head = top;
        }
      }
    }
    this.events.push({
      kind: "shot",
      gun: id,
      id: p.id,
      pos: o.map((v, j) => v + d[j] * dist) as Vec,
    });
    // Bullets pass through glass and set off barrels.
    for (const [j, { kind, box }] of this.map.props.entries()) {
      if (!this.map.live[j] || kind === "door") continue;
      const t = ray(o, d, box);
      if (kind === "glass" && t < dist) {
        this.toggle(j, 0);
        this.events.push({
          kind: "glass",
          id: p.id,
          pos: [box.x, box.y + box.h / 2, box.z],
        });
      }
      if (kind === "barrel" && !victim && t <= dist + 1e-6 && t < g.range)
        this.explode(j, p);
    }
    if (victim) this.hurt(p, victim, damage(id, head, dist), { head, gun: id });
  }
  toggle(j: number, on: number) {
    const live = [...this.map.live];
    live[j] = on;
    setLive(this.map, live);
    this.timers[j] = on ? 0 : restore[this.map.props[j].kind] * 30;
  }
  explode(j: number, by: Player) {
    const { box } = this.map.props[j],
      at: Vec = [box.x, box.y + 0.8, box.z];
    this.toggle(j, 0);
    this.events.push({ kind: "boom", id: by.id, pos: at });
    for (const q of this.players) {
      if (!q.hp || q.protect > 0) continue;
      const to: Vec = [q.x - at[0], q.y + 0.9 - at[1], q.z - at[2]],
        far = Math.hypot(...to);
      if (far > 5.5) continue;
      const dir = to.map((v) => v / (far || 1)) as Vec;
      if (
        this.map.solid.some(
          (b) =>
            b.style !== "wire" && b.style !== "glass" && ray(at, dir, b) < far,
        )
      )
        continue;
      this.hurt(by, q, Math.round(130 * (1 - far / 6.5)), { cause: "Barrel" });
    }
    for (const [k, { kind, box: near }] of this.map.props.entries())
      if (
        this.map.live[k] &&
        kind !== "door" &&
        Math.hypot(near.x - box.x, near.y - box.y, near.z - box.z) < 4
      ) {
        if (kind === "barrel") this.explode(k, by);
        else this.toggle(k, 0);
      }
  }
  hurt(p: Player, victim: Player, amount: number, how: Partial<Event>) {
    if (!victim.hp) return;
    const own = p === victim,
      mates = p.team === victim.team && this.rules.mode !== modes[1];
    if (mates && !own && !this.rules.friendly) return;
    victim.hp = Math.max(0, victim.hp - amount);
    this.events.push({
      ...how,
      kind: victim.hp ? "hit" : "kill",
      id: p.id,
      other: victim.id,
    });
    if (victim.hp) return;
    victim.deaths++;
    victim.dead = this.rules.delay;
    victim.vx = victim.vy = victim.vz = 0;
    // Blowing yourself up costs a death but no points.
    if (own) return;
    const points = mates ? -1 : 1;
    p.kills += points;
    p.score += 100 * points;
    if (this.rules.mode === modes[0]) this.scores[p.team - 1] += points;
  }
  use(p: Player) {
    const j = doorNear(this.map, p);
    if (j < 0) return;
    const on = this.map.live[j] ? 0 : 1;
    if (on && this.occupied(j)) return;
    this.toggle(j, on);
    const { box } = this.map.props[j];
    this.events.push({ kind: "door", id: p.id, pos: [box.x, 1, box.z] });
  }
  occupied(j: number) {
    const { box: b } = this.map.props[j];
    return this.players.some(
      (p) =>
        p.hp &&
        Math.abs(p.x - b.x) < b.w / 2 + 0.4 &&
        Math.abs(p.z - b.z) < b.d / 2 + 0.4 &&
        p.y < b.y + b.h &&
        p.y + 1.8 > b.y,
    );
  }
  step(inputs: Map<string, Input>) {
    if (this.result) return;
    this.tick++;
    for (const p of this.players) {
      if (!p.hp) {
        p.dead -= dt;
        if (p.dead <= 0) {
          this.spawn(p, this.practice ? [p.x, p.z] : undefined);
          this.events.push({ kind: "spawn", id: p.id });
        }
        continue;
      }
      const i = inputs.get(p.id);
      if (!i) continue;
      p.seq = i.seq;
      if (i.use && !p.using) this.use(p);
      p.using = i.use;
      move(p, i, this.map);
      const was = p.reload;
      if (weapon(p, i)) this.shoot(p);
      if (!was && p.reload)
        this.events.push({
          kind: "reload",
          id: p.id,
          gun: p.loadout[p.gun],
        });
    }
    this.collect();
    for (let j = 0; j < this.timers.length; j++)
      if (this.timers[j] > 0 && --this.timers[j] <= 0) {
        // Wait for whoever is standing there.
        if (this.occupied(j)) this.timers[j] = 15;
        else this.toggle(j, 1);
      }
    this.history.push(this.players.map((p) => ({ ...p })));
    if (this.history.length > 7) this.history.shift();
    if (this.practice) return;
    this.remaining = Math.max(0, this.rules.minutes * 60 - this.tick * dt);
    if (this.rules.mode === modes[2]) this.capture();
    const solo = this.rules.mode === modes[1];
    const scores = solo ? this.players.map((p) => p.kills) : this.scores;
    const high = Math.max(...scores);
    if (!this.remaining || high >= this.rules.target) {
      const idx = scores.indexOf(high);
      this.result =
        idx !== scores.lastIndexOf(high)
          ? "Draw"
          : solo
            ? this.players[idx].name + " wins"
            : (idx ? "Bravo" : "Alpha") + " wins";
    }
  }
  collect() {
    for (const [j, k] of this.map.pickups.entries()) {
      if (this.pickups[j]) {
        this.pickups[j]--;
        continue;
      }
      const p = this.players.find(
        (p) =>
          p.hp &&
          Math.abs(p.y - k.y) < 1 &&
          Math.hypot(p.x - k.pos[0], p.z - k.pos[1]) < 1.1 &&
          (k.kind === "med"
            ? p.hp < 100
            : p.loadout.some((n, i) => p.reserve[i] < guns[n].mag * 4)),
      );
      if (!p) continue;
      if (k.kind === "med") p.hp = Math.min(100, p.hp + 50);
      else p.reserve = p.loadout.map((n) => guns[n].mag * 4);
      this.pickups[j] = (k.kind === "med" ? 20 : 15) * 30;
      this.events.push({ kind: "pickup", id: p.id, other: k.kind });
    }
  }
  capture() {
    for (const [j, z] of this.zones.entries()) {
      const inside = this.players.filter(
        (p) =>
          p.hp && Math.hypot(p.x - z.pos[0], p.z - z.pos[1]) < 3.5 && p.y < 3,
      );
      const teams = new Set(inside.map((p) => p.team));
      z.contested = teams.size === 2;
      if (teams.size === 1) {
        const team = inside[0].team;
        z.value = Math.max(
          -120,
          Math.min(120, z.value + (team === 1 ? 1 : -1)),
        );
        if (!z.value) z.owner = 0;
        if (Math.abs(z.value) === 120 && z.owner !== team) {
          z.owner = team;
          inside.forEach((p) => (p.score += 150));
          this.events.push({ kind: "capture", id: "ABC"[j] });
        }
      }
      if (z.owner && !z.contested && this.tick % 60 === 0)
        this.scores[z.owner - 1]++;
    }
  }
  frame(): Frame {
    return {
      players: this.players,
      scores: this.scores,
      remaining: this.remaining,
      tick: this.tick,
      result: this.result,
      zones: this.zones,
      pickups: [...this.pickups],
      props: this.map.live.join(""),
      events: this.events.splice(0),
    };
  }
}
export function training(map: Arena, name: string, loadout?: number[]) {
  const m = new Match({ ...defaults, map, delay: 2 }, true);
  const [x, z] = m.map.start;
  m.add("me", name || "Operator", 1, [x, z], loadout);
  (
    [
      [x + 10, z],
      [x + 15, z - 2],
      [x + 7, z + 3],
      [x + 26, z - 1],
      [x + 5, z - 3],
      [0, 17],
      [0, -17],
    ] as Point[]
  )
    .filter(
      ([x, z]) =>
        !m.map.solid.some(
          (b) =>
            b.y < 1.8 &&
            Math.abs(x - b.x) < b.w / 2 + 0.4 &&
            Math.abs(z - b.z) < b.d / 2 + 0.4,
        ),
    )
    .forEach((pos, j) => m.add("bot" + j, "Target " + (j + 1), 2, pos));
  return m;
}
