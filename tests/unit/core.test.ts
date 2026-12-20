import { expect, it, describe } from "vitest";
import { arena, maps } from "../../src/shared/maps";
import {
  player,
  weapon,
  move,
  neutral,
  guns,
  ray,
  dt,
} from "../../src/shared/core";
import { Match, modes, defaults, damage } from "../../src/shared/match";
import {
  pack,
  unpack,
  restore,
  delta,
  validCode,
} from "../../src/shared/protocol";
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
            b.y < 1.8 &&
            Math.abs(b.x - x) < b.w / 2 + 0.32 &&
            Math.abs(b.z - z) < b.d / 2 + 0.32,
        ),
      ).toBe(false);
    p.x = -28;
    move(p, { ...neutral, jump: true }, map);
    expect(p.y).toBeGreaterThan(0);
    for (let j = 0; j < 150; j++)
      move(p, { ...neutral, z: 1, x: -1, sprint: true }, map);
    expect(p.y).toBe(0);
    expect(p.x).toBeGreaterThan(-32);
    expect(p.z).toBeLessThan(24);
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
  expect(damage(3, true)).toBe(170);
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
