export const maps = ["Iron Yard", "Dust Harbor", "Outpost Zero"] as const;
export type Arena = (typeof maps)[number];
export type Point = [number, number];
export type Box = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  y: number;
  style: string;
};
export type Pickup = { pos: Point; kind: "med" | "ammo" };
// Half extents of the playable floor.
const W = 44,
  D = 32;
export function arena(name: Arena) {
  const boxes: Box[] = [],
    pads: Point[] = [],
    pickups: Pickup[] = [],
    spawns: Point[] = [];
  function block(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    style = "crate",
    y = 0,
  ) {
    boxes.push({ x, z, w, d, h, y, style });
  }
  // Drawn as one cylinder. Two unseen boxes round off the collision.
  function tank(x: number, z: number, r: number, h: number, style = "tank") {
    block(x, z, r * 1.42, r * 1.42, h, style);
    block(x, z, r * 1.9, r * 0.8, h, "");
    block(x, z, r * 0.8, r * 1.9, h, "");
  }
  const zone = name === "Iron Yard" ? 22 : 21;
  const zones: Point[] = [
    [0, -zone],
    [0, 0],
    [0, zone],
  ];
  const low = name === "Dust Harbor";
  // Every piece is placed twice, rotated half a turn, so sides are equal.
  for (const s of [-1, 1]) {
    const edge = low ? 3.4 : 7;
    block(s * (W + 0.5), 0, 1, D * 2 + 2, edge, "wall");
    block(0, s * (D + 0.5), W * 2, 1, edge, "wall");
    for (const z of [-27, -19, -11, -4, 4, 11, 19, 27])
      spawns.push([s * 41, z]);
    const pad = (x: number, z: number) => pads.push([x * s, z * s]);
    const item = (kind: Pickup["kind"], x: number, z: number) =>
      pickups.push({ kind, pos: [x * s, z * s] });
    // Shed with open ends, a side door, and outside stairs to its roof.
    function shed(x: number, z: number, w: number, d: number) {
      x *= s;
      z *= s;
      block(x, z + s * (d / 2), w, 0.4, 3, "wall");
      const door = z - s * (d / 2),
        side = (w - 2.6) / 2;
      for (const j of [-1, 1])
        block(x + j * (1.3 + side / 2), door, side, 0.4, 3, "wall");
      block(x, door, 2.6, 0.4, 0.7, "wall", 2.3);
      block(x, z, w, d + 0.5, 0.25, "roof", 3);
      for (let i = 0; i < 9; i++)
        block(
          x + s * (i * 0.9 + 0.5 - w / 2),
          z + s * (d / 2 + 1),
          0.91,
          1.6,
          (i + 1) * 0.36,
          "step",
        );
    }
    if (name === "Iron Yard") {
      // Two freight trains form a canyon with a footbridge over it.
      block(-4 * s, 7.5 * s, 11, 2.6, 3.2, "cargo");
      block(10 * s, 7.5 * s, 11, 2.6, 3.2, "blue");
      block(22 * s, 7.5 * s, 7, 2.6, 1.2, "flat");
      if (s === 1) block(0, 0, 2.2, 12.4, 0.25, "roof", 3);
      pad(-11.5, 7.5);
      shed(27, 20, 14, 10);
      shed(-22, 21, 12, 9);
      // Container stacks and fuel storage.
      block(8 * s, 16 * s, 3, 8, 2.8, "blue");
      block(8 * s, 14.5 * s, 3, 5, 2.6, "cargo", 2.8);
      block(-8 * s, 23 * s, 3, 7, 2.8, "cargo");
      block(13 * s, 26 * s, 3, 6, 2.8, "blue");
      tank(4 * s, 28.5 * s, 1.8, 4.4);
      tank(-12 * s, 14 * s, 1.5, 3.6);
      block(29 * s, -4 * s, 6, 2.6, 2.8, "blue");
      block(17 * s, -2.8 * s, 2.4, 4.5, 2.6, "cargo");
      block(5 * s, -3.6 * s, 2, 1.8, 1.4);
      block(26 * s, 17 * s, 2, 2, 1.4);
      block(-23 * s, 20 * s, 1.6, 1.6, 1.5);
      block(35 * s, 7 * s, 1, 6, 1.15, "barrier");
      block(35 * s, -12 * s, 1, 5, 1.15, "barrier");
      block(11 * s, 2.5 * s, 3.2, 0.8, 1.1, "barrier");
      for (const [x, z] of [
        [31.5, -1.8],
        [32.4, -2.4],
        [-3, 12],
        [15.6, 21],
      ])
        block(x * s, z * s, 0.8, 0.8, 1.15, "barrel");
      item("med", 0, 13);
      item("ammo", 22, 21);
      item("med", 30, 11);
      item("ammo", -14, 3);
    } else if (name === "Dust Harbor") {
      // Fountain plaza ringed by houses, joined at roof level by planks.
      if (s === 1) {
        block(0, 0, 5, 5, 0.36, "stone");
        block(0, 0, 1.3, 1.3, 4.6, "stone");
      }
      shed(14, -12, 11, 8);
      shed(13, 15, 9, 7);
      block(0, -13 * s, 17, 1.8, 0.25, "roof", 3);
      block(28 * s, -21 * s, 8, 9, 5, "house");
      block(27 * s, 9 * s, 7, 8, 5.6, "house");
      block(26 * s, 23 * s, 9, 6, 4.4, "house");
      block(24 * s, -4 * s, 1, 7, 2.6, "house");
      pad(6.5, -17);
      // Market stalls: a counter below a cloth awning.
      for (const [x, z] of [
        [-6, 7.6],
        [5.5, 8.6],
        [32, -8],
      ]) {
        block(x * s, z * s, 3.6, 1.3, 1.1, "barrier");
        block(x * s, z * s, 4.4, 2.6, 0.1, "awning", 2.6);
      }
      block(-3 * s, 27 * s, 9, 2.8, 1.3, "boat");
      block(18 * s, 28 * s, 1.2, 4, 1.3, "crate");
      block(20 * s, 3 * s, 2, 2, 1.7);
      block(13 * s, -13 * s, 2, 1.4, 1.2);
      block(12 * s, 16 * s, 1.4, 1.4, 1.2);
      block(35 * s, 3 * s, 1, 5, 1.2, "barrier");
      block(35 * s, 16 * s, 1, 5, 1.2, "barrier");
      for (const [x, z] of [
        [-9, 3],
        [9.5, 6],
        [33, -15],
        [21, 18],
        [-6, 23.5],
      ])
        block(x * s, z * s, 0.45, 0.45, 5, "palm");
      for (const [x, z] of [
        [21, -17.5],
        [21.8, -18.2],
        [6.8, 26],
      ])
        block(x * s, z * s, 0.8, 0.8, 1.1, "barrel");
      item("med", 14, -10);
      item("ammo", 14, 13.5);
      item("med", 4, 17);
      item("ammo", 31, 1);
    } else {
      // Reactor deck in the middle, bridged to a control room each side.
      if (s === 1) {
        block(0, 0, 12, 12, 0.3, "roof", 3);
        block(0, 0, 1.5, 1.5, 6.5, "core");
      }
      block(5.4 * s, 5.4 * s, 0.7, 0.7, 3, "wall");
      block(5.4 * s, -5.4 * s, 0.7, 0.7, 3, "wall");
      block(5.7 * s, 3.4 * s, 0.4, 4, 0.9, "barrier", 3.3);
      block(-2 * s, 5.7 * s, 5, 0.4, 0.9, "barrier", 3.3);
      block(11 * s, 0, 10, 2, 0.3, "roof", 3);
      shed(23, 0, 14, 8);
      shed(18, 20, 12, 8);
      pad(8, -5);
      pad(-14, 24);
      // Fuel domes, ice and sensor masts outside.
      tank(-16 * s, 17 * s, 3, 4.6);
      tank(-24 * s, 21 * s, 2.2, 3.4);
      block(-28 * s, 12 * s, 4, 3.4, 2.2, "ice");
      block(-9 * s, 27 * s, 4.6, 2.6, 1.8, "ice");
      block(33 * s, 10 * s, 2.4, 3.4, 1.7, "ice");
      block(5 * s, 13 * s, 5, 0.9, 1.15, "barrier");
      block(-6 * s, 16 * s, 0.9, 5, 1.15, "barrier");
      block(9 * s, 9.5 * s, 2.4, 2.4, 2.4, "blue");
      block(7 * s, 26 * s, 6, 2.6, 2.8, "blue");
      block(29 * s, 24 * s, 2.6, 7, 2.8, "blue");
      block(35 * s, -2 * s, 1, 6, 1.15, "barrier");
      block(35 * s, -17 * s, 1, 5, 1.15, "barrier");
      block(24 * s, -1 * s, 2, 1.4, 1.2);
      block(18 * s, 20 * s, 1.8, 1.8, 1.2);
      block(-33 * s, 24 * s, 0.6, 0.6, 9, "mast");
      item("med", 21, 2);
      item("ammo", 15, 21);
      item("med", 3, 24.5);
      item("ammo", 3, -4);
    }
  }
  // Practice begins here, facing +x down a clear lane.
  const start: Point =
    name === "Iron Yard" ? [-10, 0] : low ? [-8, 5] : [-9, 2.4];
  return { name, boxes, zones, spawns, pads, pickups, start, size: [W, D] };
}
export type Level = ReturnType<typeof arena>;
