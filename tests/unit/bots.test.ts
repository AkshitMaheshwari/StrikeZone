import { expect, it } from "vitest";
import { arena, maps } from "../../src/shared/maps";
import { neutral, starter } from "../../src/shared/core";
import { Nav } from "../../src/shared/nav";
import { skirmish } from "../../src/shared/bots";
for (const name of maps)
  it(name + " bots move, vary their routes and fight on both sides", () => {
    const bots = skirmish(name, "me", starter, {
        count: 4,
        difficulty: "Normal",
        minutes: 30,
        target: 500,
      }),
      m = bots.match;
    expect(m.players.filter((p) => p.team === 1).length).toBe(4);
    expect(m.players.filter((p) => p.team === 2).length).toBe(4);
    const cells = new Map<string, Set<string>>();
    let finite = true;
    for (let j = 0; j < 30 * 120; j++) {
      bots.step(new Map([["me", neutral]]));
      m.events.length = 0;
      for (const p of m.players) {
        finite &&= Number.isFinite(p.x + p.y + p.z + p.yaw);
        const set = cells.get(p.id) ?? new Set();
        cells.set(
          p.id,
          set.add(Math.round(p.x / 4) + "," + Math.round(p.z / 4)),
        );
      }
    }
    expect(finite).toBe(true);
    for (const b of bots.bots)
      expect(cells.get(b.p.id)!.size, b.p.name).toBeGreaterThan(12);
    expect(m.scores[0]).toBeGreaterThan(0);
    expect(m.scores[1]).toBeGreaterThan(0);
  });
it("the same trip takes different routes", () => {
  const nav = new Nav(arena("Iron Yard"));
  const routes = new Set(
    Array.from({ length: 12 }, () => String(nav.path([-41, 4], [41, -4]))),
  );
  expect(routes.size).toBeGreaterThan(8);
});

it("bots use the stairs and open doors in the house", () => {
  const bots = skirmish("Hollow House", "me", starter, {
      count: 4,
      difficulty: "Normal",
      minutes: 30,
      target: 500,
    }),
    m = bots.match;
  let upstairs = 0,
    doors = 0;
  for (let j = 0; j < 30 * 120; j++) {
    bots.step(new Map([["me", neutral]]));
    for (const e of m.events.splice(0)) if (e.kind === "door") doors++;
    if (bots.bots.some((b) => b.p.y > 3)) upstairs++;
  }
  expect(doors).toBeGreaterThan(5);
  expect(upstairs).toBeGreaterThan(200);
});
