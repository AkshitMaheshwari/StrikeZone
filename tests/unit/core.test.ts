import { expect, it, describe } from "vitest";
import { arena, doorNear, maps } from "../../src/shared/maps";
import {
  player,
  weapon,
  move,
  neutral,
  guns,
  ray,
  dt,
  cleanLoadout,
  starter,
  held,
} from "../../src/shared/core";
import { Match, modes, defaults, damage } from "../../src/shared/match";
import {
  pack,
  unpack,
  restore,
  delta,
  validCode,
} from "../../src/shared/protocol";
import { Nav } from "../../src/shared/nav";
import { training } from "../../src/shared/match";
import { Room, code, initial, validate } from "../../src/server/room";
it("generates random join codes and enforces production limits", () => {
  const codes = new Set(Array.from({ length: 500 }, code));
  expect(codes.size).toBe(500);
  expect([...codes].every(validCode)).toBe(true);
  expect(() => validate({ limit: 12 })).toThrow();
  expect(() => validate({ mode: "bogus" as any })).toThrow();
});
it("validates input bounds and ignores arbitrary fields", () => {
  expect(unpack(pack(neutral))).toBeUndefined();
  expect(unpack([1, 2, 0, 0, 0, 0, 1])).toBeUndefined();
  expect(unpack([1, 0, 0, 4, 0, 0, 0])).toBeUndefined();
  expect(unpack([1, 0, 0, 0, 0, 4, 0])).toBeUndefined();
  expect(unpack(pack({ ...neutral, seq: 3, aim: true, jump: true }))).toEqual({
    ...neutral,
    seq: 3,
    aim: true,
    jump: true,
  });
});
for (const name of maps)
  it(name + " clear spawns, diagonal speed, gravity and walls", () => {
    const map = arena(name),
      p = player("1", "one", 1);
    for (const [x, z] of map.spawns)
      expect(
        map.boxes.some(
          (b) =>
            b.style !== "boards" &&
            b.y < 1.8 &&
            Math.abs(b.x - x) < b.w / 2 + 0.32 &&
            Math.abs(b.z - z) < b.d / 2 + 0.32,
        ),
      ).toBe(false);
    [p.x, p.z] = map.spawns[3];
    move(p, { ...neutral, jump: true }, map);
    expect(p.y).toBeGreaterThan(0);
    for (let j = 0; j < 150; j++)
      move(p, { ...neutral, z: 1, x: -1, sprint: true }, map);
    expect(p.y).toBeLessThan(0.1);
    expect(p.x).toBeGreaterThan(-map.size[0]);
    expect(p.z).toBeLessThan(map.size[1]);
    expect(Math.hypot(p.vx, p.vz)).toBeLessThanOrEqual(8.61);
  });
it("wall occlusion uses nearest positive intersection", () => {
  const b = { x: 1, y: 0, z: 0, w: 1, h: 3, d: 1, style: "" };
  expect(ray([0, 1, 0], [1, 0, 0], b)).toBe(0.5);
  expect(ray([0, 1, 0], [-1, 0, 0], b)).toBe(Infinity);
});
it("automatic fire, cooldown, reload, inventory and single shot", () => {
  const p = player("a", "A", 1),
    i = { ...neutral, fire: true };
  expect(weapon(p, i)).toBe(true);
  expect(weapon(p, i)).toBe(false);
  for (let j = 0; j < 60; j++) weapon(p, { ...neutral, reload: true });
  expect(p.ammo[0]).toBe(30);
  expect(p.reserve[0]).toBe(119);
  for (let j = 0; j < 60; j++) weapon(p, { ...neutral, gun: 1 });
  for (let j = 0; j < 90; j++) weapon(p, { ...i, gun: 1 });
  expect(p.ammo[1]).toBe(11);
  expect(damage(9, false)).toBe(110);
  expect(damage(0, true)).toBe(54);
  expect(damage(0, false, guns[0].range)).toBeLessThan(damage(0, false));
});
for (const mode of modes.slice(0, 2))
  it(mode + " hits, deaths, respawn and results", () => {
    const m = new Match({ ...defaults, mode, target: 2, delay: 1 }),
      a = m.add("a", "Ace", 1, [-4, 0]),
      b = m.add("b", "Bee", 2, [0, 0]);
    const inputs = new Map([
      [a.id, { ...neutral, yaw: -Math.PI / 2, fire: true }],
      [b.id, neutral],
    ]);
    for (let j = 0; j < 70; j++) m.step(inputs);
    expect(b.hp).toBe(0);
    expect(a.kills).toBe(1);
    expect(b.deaths).toBe(1);
    for (let j = 0; j < 35; j++) m.step(new Map());
    expect(b.hp).toBe(100);
    expect(b.protect).toBeGreaterThan(0);
    b.x = b.z = b.protect = 0;
    for (let j = 0; j < 15; j++) m.step(inputs);
    expect(m.result).toBe(mode === modes[0] ? "Alpha wins" : "Ace wins");
  });
it("blocks friendly fire and expires a tie at the configured timer", () => {
  const m = new Match({ ...defaults, minutes: 1 }),
    a = m.add("a", "A", 1, [-3, 0]),
    b = m.add("b", "B", 1, [0, 0]);
  b.protect = 0;
  m.shoot(a);
  expect(b.hp).toBe(100);
  for (let j = 0; j < 1800; j++) m.step(new Map());
  expect(m.result).toBe("Draw");
});
it("contested and dead players do not capture, owned zones score", () => {
  const m = new Match({ ...defaults, mode: modes[2], target: 1 });
  m.add("a", "Alice", 1, [0, 0]);
  const b = m.add("b", "Bob", 2, [1, 0]);
  m.step(new Map());
  expect(m.zones[1].contested).toBe(true);
  b.hp = 0;
  b.dead = 10;
  for (let j = 0; j < 180; j++) m.step(new Map());
  expect(m.zones[1].owner).toBe(1);
  expect(m.result).toBe("Alpha wins");
});
it("delta packets restore positions and unchanged properties", () => {
  const m = new Match(defaults),
    p = m.add("a", "A", 1),
    cache = new Map();
  const first = restore(delta(m.frame(), cache, true), []);
  p.x = 4;
  const next = delta(m.frame(), cache, false);
  expect(next.players[0]).toEqual({ id: "a", x: 4 });
  expect(restore(next, first.players).players[0].name).toBe("A");
});
it("lobby reservations, password, duplicates, capacity, access, disconnect and migration", async () => {
  const state = await initial("ABC234", {
      password: "test",
      rules: { limit: 2 },
    }),
    room = new Room(state, () => {});
  const logs: Record<string, any> = {};
  for (const id of ["a", "b", "c"])
    room.attach(id, {
      send: (t) => (logs[id] = JSON.parse(t)),
      close: () => {},
      buffer: () => 0,
    });
  const send = (id: string, type: string, extra = {}) =>
    room.receive(id, JSON.stringify({ type, ...extra }));
  await send("a", "hello", {
    name: "A",
    password: "test",
    reservation: state.reservation,
  });
  expect(logs.b).toBeUndefined();
  expect(logs.c).toBeUndefined();
  await send("b", "hello", { name: "A" });
  expect(logs.b.error).toMatch(/password/);
  await send("b", "hello", { name: "A", password: "test" });
  expect(logs.b.error).toMatch(/taken/);
  await send("b", "hello", { name: "B", password: "test" });
  await send("b", "team");
  expect(room.l.members[1].team).toBe(1);
  await send("c", "hello", { name: "C", password: "test" });
  expect(logs.c.error).toMatch(/full/);
  await send("b", "start");
  expect(logs.b.error).toMatch(/Host/);
  await send("b", "settings", { rules: { target: 1 } });
  expect(room.l.rules.target).toBe(25);
  await send("b", "ready");
  await send("a", "start");
  expect(room.match?.players.length).toBe(2);
  room.disconnect("a", true);
  expect(room.l.host).toBe("b");
  room.tick();
  expect(logs.b.playing).toBe(false);
});

it("loadouts accept one gun per slot and reject anything else", () => {
  expect(cleanLoadout([1, 5, 8, 10])).toEqual([1, 5, 8, 10]);
  expect(cleanLoadout([9, 5, 0, 10])).toEqual([0, 5, 6, 10]);
  expect(cleanLoadout("x")).toEqual(starter);
  expect(cleanLoadout([0.5, -1, 99, null])).toEqual(starter);
  const p = player("a", "A", 1, [1, 5, 8, 10]);
  p.gun = 1;
  expect(held(p).name).toBe("Desert Eagle");
  expect(p.ammo).toEqual([30, 7, 50, 5]);
});
it("no gun is at least as good as another in its slot at everything", () => {
  const better = (a: (typeof guns)[0], b: (typeof guns)[0]) =>
    a.damage >= b.damage &&
    a.rate >= b.rate &&
    a.mag >= b.mag &&
    a.speed >= b.speed &&
    a.range >= b.range &&
    a.spread <= b.spread &&
    a.recoil <= b.recoil &&
    a.reload <= b.reload;
  guns.forEach((a, i) =>
    guns.forEach((b, j) => {
      if (i !== j && Math.floor(i / 3) === Math.floor(j / 3))
        expect(better(a, b), a.name + " over " + b.name).toBe(false);
    }),
  );
});
for (const name of maps) {
  it(name + " spawns, zones, pads and pickups are all reachable", () => {
    const map = arena(name),
      nav = new Nav(map);
    for (const [x, z] of [...map.spawns, ...map.pads, map.start])
      expect(nav.free(x, z), x + "," + z).toBe(true);
    for (const { pos, y } of map.pickups)
      expect(nav.free(...pos, y), pos + " at " + y).toBe(true);
    // No door may be walled off: both of its sides are walkable.
    for (const { kind, box: b } of map.props)
      if (kind === "door")
        for (const side of [-0.6, 0.6])
          expect(
            nav.free(
              b.x + (b.w < b.d ? side : 0),
              b.z + (b.w < b.d ? 0 : side),
              b.y,
            ),
            "door " + b.x + "," + b.z,
          ).toBe(true);
    // Nobody can get trapped: every node leads back to the first spawn.
    const back: number[][] = nav.cells.map(() => []),
      home = new Set([0]);
    nav.links.forEach((l, a) => l.forEach((b) => back[b].push(a)));
    for (const c of home) back[c].forEach((n) => home.add(n));
    expect(home.size).toBe(nav.cells.length);
    for (const [x, z] of map.zones)
      expect(
        nav.cells.some((c) => {
          const [a, b] = nav.center(c);
          return Math.hypot(a - x, b - z) < 2.5;
        }),
      ).toBe(true);
  });
  it(name + " practice opens facing a target in plain sight", () => {
    const m = training(name, "me"),
      [me, first] = m.players;
    m.shoot(me);
    expect(first.name).toBe("Target 1");
    expect(first.hp).toBeLessThan(100);
  });
  it(name + " jump pad launches onto something a jump cannot reach", () => {
    const map = arena(name),
      p = player("a", "A", 1);
    [p.x, p.z] = map.pads[0];
    let top = 0;
    for (let j = 0; j < 40; j++) {
      move(p, neutral, map);
      top = Math.max(top, p.y);
    }
    expect(top).toBeGreaterThan(3.4);
  });
}
it("pickups heal, refill ammunition and go away for a while", () => {
  const m = new Match(defaults),
    med = m.map.pickups.findIndex((k) => k.kind === "med"),
    ammo = m.map.pickups.findIndex((k) => k.kind === "ammo"),
    p = m.add("a", "A", 1, m.map.pickups[med].pos);
  m.step(new Map());
  expect(m.pickups[med]).toBe(0);
  p.hp = 30;
  m.step(new Map());
  expect(p.hp).toBe(80);
  m.step(new Map());
  expect(p.hp).toBe(80);
  expect(m.pickups[med]).toBeGreaterThan(0);
  [p.x, p.z] = m.map.pickups[ammo].pos;
  p.y = m.map.pickups[ammo].y;
  p.reserve[0] = 0;
  m.step(new Map());
  expect(p.reserve[0]).toBe(120);
});

it("doors block, open with a press, and shut again on their own", () => {
  const m = new Match({ ...defaults, map: "Hollow House" }),
    j = m.map.props.findIndex((p) => p.kind === "door"),
    { box } = m.map.props[j],
    p = m.add("a", "A", 1, [box.x, box.z + 1.2]);
  p.yaw = 0;
  expect(doorNear(m.map, p)).toBe(j);
  const go = (extra: object, ticks: number) => {
    for (let k = 0; k < ticks; k++)
      m.step(new Map([["a", { ...neutral, ...extra }]]));
  };
  go({ z: -1 }, 30);
  expect(p.z).toBeGreaterThan(box.z);
  go({ use: true }, 5);
  expect(m.map.live[j]).toBe(0);
  go({ z: -1 }, 30);
  expect(p.z).toBeLessThan(box.z - 0.5);
  go({}, 30 * 13);
  expect(m.map.live[j]).toBe(1);
});
it("barrels explode, hurt enemies but not teammates, and credit the shooter", () => {
  const m = new Match(defaults),
    { box } = m.map.props.find((p) => p.kind === "barrel")!,
    a = m.add("a", "A", 1, [box.x - 5.9, box.z]),
    mate = m.add("b", "B", 1, [box.x, box.z + 1]),
    foe = m.add("c", "C", 2, [box.x, box.z - 1]);
  m.map.boxes = [];
  mate.protect = foe.protect = a.protect = 0;
  foe.hp = 60;
  m.explode(
    m.map.props.findIndex((p) => p.box === box),
    a,
  );
  expect(foe.hp).toBe(0);
  expect(mate.hp).toBe(100);
  expect(a.kills).toBe(1);
  expect(m.frame().props).toContain("0");
});
it("bullets break glass and carry on", () => {
  const m = new Match({ ...defaults, map: "Hollow House" }),
    j = m.map.props.findIndex((p) => p.kind === "glass"),
    { box } = m.map.props[j],
    a = m.add("a", "A", 1, [box.x, box.z + 2]),
    b = m.add("b", "B", 2, [box.x, box.z - 1.5]);
  a.yaw = 0;
  a.aim = 1;
  b.protect = 0;
  m.shoot(a);
  expect(m.map.live[j]).toBe(0);
  expect(b.hp).toBeLessThan(100);
});
