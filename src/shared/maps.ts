export const maps = [
  "Iron Yard",
  "Dust Harbor",
  "Outpost Zero",
  "Hollow House",
] as const;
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
  // Quarter turns, for pieces with a front.
  turn?: number;
  tint?: number;
};
export type Pickup = { pos: Point; kind: "med" | "ammo"; y: number };
// Pieces that change during a match. Doors open, glass and barrels break.
export type Prop = { kind: "door" | "glass" | "barrel"; box: Box };
type Hole = [at: number, kind: "door" | "gap" | "wide" | "window" | "slit"];
export function arena(name: Arena) {
  const boxes: Box[] = [],
    props: Prop[] = [],
    pads: Point[] = [],
    pickups: Pickup[] = [],
    spawns: Point[] = [];
  const house = name === "Hollow House",
    army = name === "Outpost Zero",
    low = name === "Dust Harbor";
  // Half extents of the playable floor.
  const [W, D] = house ? [30, 24] : army ? [48, 34] : [44, 32];
  // Local frame: everything below is placed relative to it. A sign of -1
  // turns the piece half way round, which gives each team the same ground.
  let ox = 0,
    oz = 0,
    s = 1;
  function within(x: number, z: number, build: () => void) {
    const old = [ox, oz];
    ox += x * s;
    oz += z * s;
    build();
    [ox, oz] = old;
  }
  function piece(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    style = "crate",
    y = 0,
    turn = 0,
    tint?: number,
  ): Box {
    return {
      x: ox + x * s,
      z: oz + z * s,
      w,
      d,
      h,
      y,
      style,
      turn: (turn + (s < 0 ? 2 : 0)) % 4,
      tint,
    };
  }
  function block(...a: Parameters<typeof piece>) {
    boxes.push(piece(...a));
  }
  // Drawn as one cylinder. Two unseen boxes round off the collision.
  function tank(x: number, z: number, r: number, h: number) {
    block(x, z, r * 1.42, r * 1.42, h, "tank");
    block(x, z, r * 1.9, r * 0.8, h, "");
    block(x, z, r * 0.8, r * 1.9, h, "");
  }
  const boom = (x: number, z: number) =>
    props.push({ kind: "barrel", box: piece(x, z, 0.8, 0.8, 1.15, "boom") });
  const pad = (x: number, z: number) => pads.push([ox + x * s, oz + z * s]);
  const item = (kind: Pickup["kind"], x: number, z: number, y = 0) =>
    pickups.push({ kind, pos: [ox + x * s, oz + z * s], y });
  // Straight flight that climbs along x or z in the direction of `sign`.
  function stairs(
    axis: "x" | "z",
    from: number,
    across: number,
    sign: number,
    rise: number,
    steps: number,
    run: number,
    width: number,
    style = "step",
  ) {
    for (let i = 0; i < steps; i++) {
      const a = from + sign * run * (i + 0.5),
        h = (rise * (i + 1)) / steps;
      if (axis === "x") block(a, across, run + 0.01, width, h, style);
      else block(across, a, width, run + 0.01, h, style);
    }
  }
  /**
   * Wall along an axis with holes cut in it. Doors sit on half metres so the
   * bots' one-metre grid lines up with them.
   */
  function wall(
    axis: "x" | "z",
    fixed: number,
    from: number,
    to: number,
    holes: Hole[] = [],
    o: { y?: number; h?: number; thick?: number; tint?: number } = {},
  ) {
    const { y = 0, h = 3, thick = 0.24, tint = 0xe9dfcd } = o;
    function bit(a: number, b: number, y0: number, y1: number, glass = false) {
      if (b - a < 0.02 || y1 - y0 < 0.02) return;
      const c = (a + b) / 2,
        t = glass ? 0.06 : thick,
        args = [
          axis === "x" ? c : fixed,
          axis === "x" ? fixed : c,
          axis === "x" ? b - a : t,
          axis === "x" ? t : b - a,
          y1 - y0,
          glass ? "glass" : "panel",
          y + y0,
          0,
          tint,
        ] as const;
      if (glass) props.push({ kind: "glass", box: piece(...args) });
      else block(...args);
    }
    let at = from;
    for (const [c, kind] of [...holes].sort((a, b) => a[0] - b[0])) {
      const half = { door: 0.7, gap: 0.8, wide: 1.6, window: 1, slit: 1.2 }[
          kind
        ],
        a = c - half,
        b = c + half;
      bit(at, a, 0, h);
      if (kind === "window") {
        bit(a, b, 0, 0.9);
        bit(a, b, 0.9, 2.3, true);
        bit(a, b, 2.3, h);
      } else if (kind === "slit") {
        bit(a, b, 0, 1.15);
        bit(a, b, 1.8, h);
      } else {
        bit(a, b, kind === "wide" ? 2.45 : 2.25, h);
        if (kind === "door")
          props.push({
            kind: "door",
            box: piece(
              axis === "x" ? c : fixed,
              axis === "x" ? fixed : c,
              axis === "x" ? 1.38 : 0.1,
              axis === "x" ? 0.1 : 1.38,
              2.23,
              "door",
              y,
            ),
          });
      }
      at = b;
    }
    bit(at, to, 0, h);
  }
  // Shipping container you can walk through, with an opening in one side.
  function hollow(
    x: number,
    z: number,
    long: number,
    style: string,
    axis: "x" | "z" = "x",
    h = 2.8,
  ) {
    const side = (u: number, v: number, len: number) =>
      axis === "x"
        ? block(x + u, z + v, len, 0.14, h, style)
        : block(x + v, z + u, 0.14, len, h, style);
    side(0, 1.23, long);
    const part = (long - 1.8) / 2;
    side(-(0.9 + part / 2), -1.23, part);
    side(0.9 + part / 2, -1.23, part);
    if (axis === "x") block(x, z, long, 2.6, 0.16, style, h - 0.16);
    else block(x, z, 2.6, long, 0.16, style, h - 0.16);
  }
  // One-storey building with two rooms, a roof terrace and outside stairs.
  function lodge(
    hw: number,
    hd: number,
    tint: number,
    roof: string,
    split: number,
  ) {
    const o = { tint };
    wall(
      "x",
      -hd,
      -hw,
      hw,
      [
        [-hw + 2.5, "window"],
        [0.5, "door"],
        [hw - 2, "window"],
      ],
      o,
    );
    wall("x", hd, -hw, hw, [[-hw + 1.5, "door"]], o);
    wall("z", -hw, -hd, hd, [[0.5, "door"]], o);
    wall("z", hw, -hd, hd, [[-0.5, "gap"]], o);
    wall("z", split, -hd, hd, [[hd - 1.5, "gap"]], o);
    block(0, 0, hw * 2 + 0.4, hd * 2 + 0.4, 0.25, roof, 3);
    // Climbs over the back door, which stays clear at the low end.
    stairs("x", hw + 1.4, hd + 1, -1, 3.25, 10, 0.72, 1.5);
  }
  const sizeZ = house ? 17 : army ? 23 : name === "Iron Yard" ? 22 : 21;
  const zones: Point[] = [[0, -sizeZ], house ? [-1, 0] : [0, 0], [0, sizeZ]];
  const edge = house ? 2 : low ? 3.4 : army ? 2.6 : 7,
    rim = house ? "hedge" : army ? "hesco" : "wall";
  for (const side of [-1, 1]) {
    block(side * (W + 0.5), 0, 1, D * 2 + 2, edge, rim);
    block(0, side * (D + 0.5), W * 2, 1, edge, rim);
    for (const z of house
      ? [-20, -14, -8, -3, 3, 8, 14, 20]
      : army
        ? [-29, -21, -13, -5, 5, 13, 21, 29]
        : [-27, -19, -11, -4, 4, 11, 19, 27])
      spawns.push([side * (W - 3), z]);
  }
  if (house) hollowHouse();
  else
    for (s of [-1, 1]) {
      if (name === "Iron Yard") ironYard();
      else if (low) dustHarbor();
      else outpost();
    }
  s = 1;

  function ironYard() {
    // Two freight trains form a canyon with a footbridge over it. Each has
    // a boxcar you can fight through.
    hollow(-4, 7.5, 11, "cargo", "x", 3.2);
    block(10, 7.5, 11, 2.6, 3.2, "blue");
    block(22, 7.5, 7, 2.6, 1.2, "flat");
    if (s === 1) block(0, 0, 2.2, 12.4, 0.25, "roof", 3);
    pad(-11.5, 7.5);
    // Warehouse: loading bay, office and a mezzanine reached from inside.
    within(27, 20, () => {
      const o = { tint: 0x7d8f9c, h: 5.6 };
      wall(
        "x",
        -6,
        -8,
        8,
        [
          [-4.5, "wide"],
          [3.5, "door"],
        ],
        o,
      );
      wall(
        "x",
        6,
        -8,
        8,
        [
          [-5.5, "window"],
          [0.5, "door"],
        ],
        o,
      );
      wall("z", -8, -6, 6, [[-0.5, "wide"]], o);
      wall("z", 8, -6, 6, [[2.5, "door"]], o);
      block(0, 0, 16.4, 12.4, 0.25, "roof", 5.6);
      // Office below, open deck above.
      wall("z", 2, -6, 1, [[-4.5, "door"]], { tint: 0xd8d2c0, h: 2.8 });
      wall("x", 1, 2, 8, [[4.5, "window"]], { tint: 0xd8d2c0, h: 2.8 });
      block(5, -2.5, 6, 7, 0.25, "slab", 2.8, 0, 0x5b4a3a);
      block(2, -4.4, 0.12, 3.2, 0.95, "rail", 3.05);
      block(6, 1, 4, 0.12, 0.95, "rail", 3.05);
      stairs("x", -5, -1.5, 1, 3.05, 10, 0.7, 1.6);
      block(6.5, -4.8, 1.8, 0.8, 0.8, "desk", 0, 2);
      block(3, 3.6, 2.2, 1.6, 1.4);
      block(-5.5, 4, 1.8, 1.8, 1.5);
      block(-5.5, 4, 1.2, 1.2, 1, "crate", 1.5);
      item("ammo", 6.5, -2.5, 3.05);
    });
    within(-22, 22, () => {
      lodge(5, 4, 0x8b7568, "roof", 1);
      block(-3.6, -2.6, 1.4, 1.2, 1.1);
      block(3.6, 2.6, 1.6, 0.8, 0.8, "desk", 0, 0);
      item("med", 3, -1.5);
    });
    // Container maze and fuel storage.
    hollow(8.5, 16.5, 9, "blue", "z");
    block(8.5, 18, 2.6, 5, 2.6, "cargo", 2.8);
    hollow(-8.5, 23.5, 8, "cargo", "z");
    block(13, 27.5, 3, 5, 2.8, "blue");
    tank(4, 28.5, 1.8, 4.4);
    tank(-13, 13.6, 1.5, 3.6);
    hollow(29.5, -4.5, 8, "blue");
    block(17, -2.8, 2.4, 4.5, 2.6, "cargo");
    block(5, -3.6, 2, 1.8, 1.4);
    block(35, 6, 1, 5, 1.15, "barrier");
    block(35, -12, 1, 5, 1.15, "barrier");
    block(11, 2.5, 3.2, 0.8, 1.1, "barrier");
    for (const [x, z] of [
      [24.4, -2],
      [-3, 12],
      [15, 13],
      [2.4, 26],
      [-16.4, 5],
      [20.5, 5],
    ])
      boom(x, z);
    item("med", 0.5, 13.5);
    item("ammo", -14.5, 3.5);
  }
  function dustHarbor() {
    const clay = 0xe6c08c;
    // Fountain plaza ringed by homes, joined at roof level by planks.
    if (s === 1) {
      block(0, 0, 5, 5, 0.36, "stone");
      block(0, 0, 1.3, 1.3, 4.6, "stone");
    }
    within(14, -12, () => {
      lodge(5, 4, 0xdfa86c, "roof", 1);
      block(3.6, -2.9, 2, 1, 0.8, "desk", 0, 2);
      block(-3.7, -2.9, 1.8, 1.2, 0.5, "bed", 0, 2, 0x9a4b3a);
      item("med", 3.5, 1.5);
    });
    within(13, 15, () => {
      lodge(4, 4, clay, "roof", 0);
      block(-2.6, -2.8, 1.4, 1, 1.1);
      item("ammo", 2.5, -2.5);
    });
    block(0, -13, 18, 1.8, 0.25, "roof", 3);
    within(29, -21, () => {
      lodge(5, 5, clay, "roof", -1);
      block(3.4, 3.6, 2, 1.1, 0.5, "bed", 0, 0, 0x2f7f86);
      block(-3.6, -3.8, 1.6, 0.6, 2, "books", 0, 0);
      item("ammo", 3.5, -2.5);
    });
    // Two-storey merchant house with its stairs indoors.
    within(27, 11, () => {
      const o = { tint: 0xf0d3a4 },
        up = { ...o, y: 3.25, h: 2.75 };
      wall(
        "x",
        -5,
        -5,
        5,
        [
          [-2.5, "door"],
          [2.5, "window"],
        ],
        o,
      );
      wall("x", 5, -5, 5, [[1.5, "door"]], o);
      wall(
        "z",
        -5,
        -5,
        5,
        [
          [2.5, "window"],
          [-1.5, "gap"],
        ],
        o,
      );
      wall(
        "z",
        5,
        -5,
        5,
        [
          [-2.5, "door"],
          [2, "window"],
        ],
        o,
      );
      stairs("z", 4.6, -4, -1, 3.25, 11, 0.7, 1.7);
      block(1, 0, 8, 10, 0.25, "slab", 3, 0, 0x9b6b42);
      block(-4, -4.05, 2, 1.9, 0.25, "slab", 3, 0, 0x9b6b42);
      block(-2.95, 1, 0.12, 7.2, 0.95, "rail", 3.25);
      wall("x", -5, -5, 5, [[0, "window"]], up);
      wall("x", 5, -5, 5, [[1, "window"]], up);
      wall("z", -5, -5, 5, [[-1, "window"]], up);
      wall("z", 5, -5, 5, [[0.5, "gap"]], up);
      wall("z", 1, -5, 5, [[-3.5, "door"]], up);
      block(0, 0, 10.4, 10.4, 0.25, "roof", 6);
      block(6.1, 0.5, 2.2, 4, 0.2, "slab", 3.05, 0, 0x9b6b42);
      block(7.15, 0.5, 0.1, 4, 0.95, "rail", 3.25);
      block(3.6, 3.8, 2.2, 1.6, 0.6, "bed", 3.25, 1, 0xb5503a);
      block(2, -4.3, 1.8, 0.8, 0.8, "desk", 0, 2);
      item("med", 3.5, -3.5, 3.25);
    });
    pad(6.5, -18);
    // Market stalls: a counter below a cloth awning.
    for (const [x, z] of [
      [-6, 7.8],
      [5.5, 9],
      [33, -6],
      [25, -8],
    ]) {
      block(x, z, 3.6, 1.3, 1.1, "barrier");
      block(x, z, 4.4, 2.6, 0.1, "awning", 2.6);
    }
    block(-3, 27, 9, 2.8, 1.3, "boat");
    block(20, 27, 1.2, 4, 1.3, "crate");
    block(19, 2.5, 2, 2, 1.7);
    block(37, 4, 1, 5, 1.2, "barrier");
    for (const [x, z] of [
      [-9, 3],
      [9.5, 6],
      [36, -13],
      [20, 19],
      [-6, 23.5],
    ])
      block(x, z, 0.45, 0.45, 5, "palm");
    for (const [x, z] of [
      [22, -13],
      [20, -7.5],
      [6.8, 26],
      [-19, 6.5],
    ])
      boom(x, z);
  }
  function outpost() {
    const sand = "sandbag";
    // Ruined farmhouse in no man's land, two broken upper floors.
    block(2.5, 5.2, 7, 0.5, 2.7, "ruin");
    block(6, 3.6, 0.5, 3.6, 4.6, "ruin");
    block(6, -0.6, 0.5, 1.6, 1.1, "ruin");
    block(5.2, 5.2, 2, 0.5, 1.9, "ruin", 2.7);
    block(-4.4, 5.2, 2.4, 0.5, 1.2, "ruin");
    block(4, 3, 3.6, 4, 0.3, "slab", 3, 0, 0x6d6355);
    stairs("x", -4, 4.2, 1, 3.3, 10, 0.62, 1.4, "rubble");
    block(2.3, 1, 0.5, 0.5, 3, "ruin");
    // Knocked-out tank, wire and tank traps.
    block(4, -16, 6, 3.2, 1.5, "wreck", 0, 0);
    block(3.4, -16, 2.6, 2.2, 0.8, "turret", 1.5, 0);
    block(9.4, -9, 0.9, 6, 0.8, "wire");
    block(9.4, 17, 0.9, 7, 0.8, "wire");
    block(-4, 27, 6, 0.9, 0.8, "wire");
    for (const [x, z] of [
      [2.5, -10.5],
      [9, 6],
      [6.5, 12.6],
      [7, -22],
      [-7, 19],
    ])
      block(x, z, 1.1, 1.1, 1.1, "hedgehog");
    // Front trench: two staggered sandbag lines with boards between them.
    for (const [z, len] of [
      [-17.5, 9],
      [-5.5, 7],
      [6.5, 9],
      [18.5, 8],
    ])
      block(14, z, 0.9, len, 1.25, sand);
    for (const [z, len] of [
      [-22, 6],
      [-11.5, 9],
      [0.5, 8],
      [12.5, 8],
      [24, 7],
    ])
      block(17, z, 0.9, len, 1.25, sand);
    for (const z of [-20, 3, 21]) block(15.5, z, 2, 0.7, 1.7, sand);
    block(15.5, 0, 2, 48, 0.05, "boards");
    block(11, -25.5, 4, 0.9, 1.2, sand);
    block(9.4, -23.6, 0.9, 3, 1.2, sand);
    // Command bunker: firing slits, two rooms and a fortified roof.
    within(33, 0, () => {
      const o = { tint: 0x8b8a7e, thick: 0.4 };
      wall(
        "z",
        -6,
        -5,
        5,
        [
          [-2.8, "slit"],
          [0.5, "door"],
          [3, "slit"],
        ],
        o,
      );
      wall(
        "z",
        6,
        -5,
        5,
        [
          [-2.5, "door"],
          [2.6, "slit"],
        ],
        o,
      );
      wall(
        "x",
        -5,
        -6,
        6,
        [
          [-3.5, "slit"],
          [3.5, "door"],
        ],
        o,
      );
      wall(
        "x",
        5,
        -6,
        6,
        [
          [-4.5, "gap"],
          [3, "slit"],
        ],
        o,
      );
      wall("z", 1, -5, 5, [[-1.5, "door"]], { ...o, thick: 0.24 });
      block(0, 0, 12.8, 10.8, 0.35, "bunker", 3);
      stairs("x", 6.4, 6.4, -1, 3.35, 11, 0.7, 1.6, "rubble");
      block(-6, 0, 0.8, 10.6, 0.95, sand, 3.35);
      block(0, -5, 12, 0.8, 0.95, sand, 3.35);
      block(-4, 5, 4.4, 0.8, 0.95, sand, 3.35);
      block(-2.4, -2.4, 2.4, 1.4, 0.9, "maptable");
      block(3.6, 3.9, 2.4, 0.8, 1, "radio", 0, 0);
      block(5.2, 0.8, 0.9, 2, 1.5, "bunk", 0, 1);
      item("med", -4.5, 3.5);
      item("ammo", 2.5, 1.5, 3.35);
    });
    // Watchtower over the wire.
    within(22, -26, () => {
      for (const x of [-2, 2])
        for (const z of [-2, 2]) block(x, z, 0.28, 0.28, 6.4, "timber");
      block(0, 0, 4.4, 4.4, 0.25, "planks", 3.6);
      block(-2, 0, 0.3, 4.2, 1, sand, 3.85);
      block(0, -2, 4, 0.3, 1, sand, 3.85);
      block(0, 2, 4, 0.3, 1, sand, 3.85);
      block(0, 0, 5, 5, 0.16, "camo", 6.4);
      stairs("x", 9.9, 0, -1, 3.85, 11, 0.7, 1.4, "planks");
    });
    // Living area: tents, trucks, guns and a helicopter pad.
    for (const [x, z] of [
      [38, -13],
      [38, -21],
    ]) {
      for (const j of [-1, 1]) block(x, z + j * 2.6, 6.4, 0.3, 1.9, "");
      block(x, z, 6.4, 5.4, 0.12, "tent", 2.9);
      block(x + 1.5, z - 1.6, 2, 0.9, 0.5, "cot", 0, 0);
      block(x - 1.5, z + 1.6, 2, 0.9, 0.5, "cot", 0, 0);
    }
    block(25, 14, 6, 2.5, 2.6, "truck", 0, 0);
    block(25.5, -13.5, 6, 2.5, 2.6, "truck", 0, 2);
    block(35, 22, 7, 2, 2.3, "heli", 0, 0);
    block(23, 26, 2.2, 2.2, 1.3, "cannon", 0, 2);
    block(23, 26, 7, 6.4, 0.08, "camo", 3.1);
    block(19.8, 26, 0.7, 5, 1.2, sand);
    for (const [x, z, w, d] of [
      [24, 6.5, 1.1, 5],
      [22.5, -5.5, 1.1, 5],
      [30, -17, 5, 1.1],
      [40.5, 12, 1.1, 5],
      [41, -5, 1.1, 5],
      [29, 28.5, 5, 1.1],
    ])
      block(x, z, w, d, 1.7, "hesco");
    block(20.5, -18.5, 1.6, 1.2, 1.2, "ammobox");
    block(28.6, 17.5, 1.8, 1.4, 1.3, "ammobox");
    block(42, 29, 0.6, 0.6, 9, "mast");
    pad(20.5, 0.5);
    for (const [x, z] of [
      [21, 11],
      [28.5, -11.2],
      [18.6, -19.5],
      [30.5, 13],
      [7.5, -14],
      [12, 9.6],
      [40, 7.6],
    ])
      boom(x, z);
    item("ammo", 15.5, -8.5);
    item("med", 15.5, 16.5);
    item("ammo", 1.5, 2.5);
  }
  function hollowHouse() {
    // A family home with real rooms on two floors, a garage and a garden.
    const out = { tint: 0xe8dcc6 },
      room = { tint: 0xf1ebe0 },
      up = { y: 3.25, h: 2.75 };
    // Ground floor shell.
    wall(
      "x",
      9,
      -13,
      13,
      [
        [-9.5, "window"],
        [-5.5, "window"],
        [0.5, "door"],
        [8, "window"],
      ],
      out,
    );
    wall(
      "x",
      -9,
      -13,
      13,
      [
        [-9.5, "window"],
        [-4.5, "door"],
        [-0.5, "gap"],
        [8, "window"],
      ],
      out,
    );
    wall(
      "z",
      -13,
      -9,
      9,
      [
        [-4.5, "door"],
        [4.5, "wide"],
      ],
      out,
    );
    wall(
      "z",
      13,
      -9,
      9,
      [
        [-4.5, "door"],
        [4.5, "wide"],
      ],
      out,
    );
    // Kitchen, living room, dining room and garage around the hall.
    wall(
      "z",
      -3,
      -9,
      9,
      [
        [-4.5, "gap"],
        [4.5, "wide"],
      ],
      room,
    );
    wall(
      "z",
      3,
      -9,
      9,
      [
        [-4.5, "door"],
        [7.5, "door"],
      ],
      room,
    );
    wall("x", -1, -13, -3, [[-11.5, "gap"]], room);
    wall("x", -1, 3, 13, [[8.5, "door"]], room);
    stairs("z", 6, 2, -1, 3.25, 11, 0.75, 1.9, "tread");
    // Upper floor, open above the stairs.
    const oak = 0x9a6d44;
    block(-6, 0, 14, 18.2, 0.25, "slab", 3, 0, oak);
    block(8, 0, 10, 18.2, 0.25, "slab", 3, 0, oak);
    block(2, -5.67, 2, 6.86, 0.25, "slab", 3, 0, oak);
    block(2, 6.8, 2, 4.6, 0.25, "slab", 3, 0, oak);
    block(1, 1.1, 0.1, 6.7, 0.95, "rail", 3.25);
    block(2, 4.5, 2, 0.1, 0.95, "rail", 3.25);
    wall(
      "x",
      9,
      -13,
      13,
      [
        [-8, "window"],
        [-0.5, "window"],
        [8, "window"],
      ],
      { ...out, ...up },
    );
    wall(
      "x",
      -9,
      -13,
      13,
      [
        [-8, "window"],
        [-0.5, "door"],
        [8, "window"],
      ],
      { ...out, ...up },
    );
    wall(
      "z",
      -13,
      -9,
      9,
      [
        [-5, "window"],
        [4, "window"],
      ],
      { ...out, ...up },
    );
    wall(
      "z",
      13,
      -9,
      9,
      [
        [-5, "window"],
        [5, "window"],
      ],
      { ...out, ...up },
    );
    wall(
      "z",
      -3,
      -9,
      9,
      [
        [-4.5, "door"],
        [4.5, "door"],
      ],
      { ...room, ...up },
    );
    wall(
      "z",
      3,
      -9,
      9,
      [
        [-4.5, "door"],
        [6.5, "door"],
      ],
      { ...room, ...up },
    );
    wall("x", -1, -13, -3, [[-8.5, "gap"]], { ...room, ...up });
    wall("x", 1, 3, 13, [[8.5, "door"]], { ...room, ...up });
    block(0, 0, 26.4, 18.4, 0.25, "ceiling", 6);
    // Balcony with garden stairs, and a porch roof below the hall window.
    block(0, -10.6, 16, 3, 0.25, "slab", 3, 0, 0x7a5a3c);
    block(0, -12.05, 16, 0.1, 0.95, "rail", 3.25);
    stairs("x", 16.25, -11.2, -1, 3.25, 11, 0.75, 1.6, "tread");
    for (const x of [-7.8, 7.8]) block(x, -12, 0.24, 0.24, 3, "timber");
    block(0, 10.6, 7, 3, 0.2, "slab", 2.85, 0, 0x5b4a40);
    for (const x of [-3.3, 3.3]) block(x, 11.9, 0.24, 0.24, 2.85, "timber");
    // Living room.
    block(-7.5, 4.2, 3.2, 1.1, 0.95, "sofa", 0, 0, 0x47627d);
    block(-10.8, 2.2, 1.1, 1.1, 0.95, "sofa", 0, 1, 0xa85c3c);
    block(-7.5, 2, 1.5, 0.8, 0.42, "table");
    block(-7, -0.6, 2.6, 0.5, 0.6, "tv", 0, 0);
    block(-3.5, 1, 0.5, 2.4, 2.2, "books", 0, 1);
    block(-12.2, 8.2, 0.7, 0.7, 1, "plant");
    // Kitchen.
    block(-9.7, -8.45, 5.6, 0.8, 0.95, "counter", 0, 2);
    block(-6.3, -8.4, 0.85, 0.85, 2, "fridge", 0, 2);
    block(-8, -4.8, 3, 1.1, 0.95, "counter", 0, 0);
    // Dining room.
    block(8.5, -5.2, 3.4, 1.4, 0.8, "table");
    block(5.2, -1.5, 2.6, 0.5, 1.1, "drawers", 0, 0);
    // Hall.
    block(-2.6, 0.5, 0.45, 1.5, 0.85, "drawers", 0, 3);
    // Garage.
    block(8, 3.7, 4.4, 2, 1.45, "car", 0, 0, 0xb23a2e);
    block(9.2, 8.45, 3.4, 0.7, 0.95, "workbench", 0, 0);
    block(3.45, 1.6, 0.5, 2.6, 2.1, "shelf", 0, 3);
    boom(12.2, 0.2);
    // Main bedroom and study.
    block(-8, 7.5, 2.2, 2.6, 0.6, "bed", 3.25, 0, 0x53708c);
    block(-12.4, 0.6, 0.8, 2.4, 2.2, "wardrobe", 3.25, 3);
    block(-5, -0.55, 2.2, 0.5, 0.9, "drawers", 3.25, 2);
    block(-9.6, -5.6, 2.2, 1, 0.8, "desk", 3.25, 2);
    block(-5, -1.45, 3, 0.5, 2.2, "books", 3.25, 0);
    block(-12.5, -2.4, 0.5, 2.2, 2.2, "books", 3.25, 3);
    // Bathroom and children's room.
    block(12, -1.2, 1.2, 2.8, 0.65, "bath", 3.25);
    block(5.2, -8.3, 0.65, 0.9, 0.5, "toilet", 3.25, 2);
    block(5.6, 0.5, 2.4, 0.6, 0.9, "counter", 3.25, 0);
    block(11.7, 7.4, 1.6, 2.6, 0.6, "bed", 3.25, 0, 0xc9793f);
    block(5.8, 8.4, 2, 0.8, 0.8, "desk", 3.25, 0);
    block(12, 2.4, 1.1, 0.9, 0.65, "toybox", 3.25);
    // Garden: tool shed, trees, cars, hedges, and trampolines as pads.
    within(-20, -15, () => {
      const o = { tint: 0x7e5b3e, h: 2.6 };
      wall("x", 3, -3, 3, [[0.5, "door"]], o);
      wall("x", -3, -3, 3, [], o);
      wall("z", -3, -3, 3, [[0.5, "gap"]], o);
      wall("z", 3, -3, 3, [[0, "window"]], o);
      block(0, 0, 6.6, 6.6, 0.2, "ceiling", 2.6);
      block(-1.6, -2.4, 2, 0.7, 0.95, "workbench", 0, 2);
    });
    pad(-9.8, -11);
    pad(5, 12.6);
    block(19, 16, 4.4, 2, 1.45, "car", 0, 0, 0x2f5f86);
    block(-20, 19.4, 4.4, 2, 1.45, "car", 0, 2, 0xd9d5cb);
    for (const [x, z] of [
      [-17, 9.5],
      [-18, -7],
      [17.5, -4],
      [20, 7.5],
      [-7, 18.6],
      [10.5, 19.5],
      [-10, -19.5],
      [25, -19],
    ])
      block(x, z, 0.6, 0.6, 4.4, "tree");
    for (const [x, z, w, d] of [
      [-22, 3, 1, 6],
      [22, 1, 1, 6],
      [-22.5, -7.5, 1, 4],
      [23, 11.5, 1, 4],
      [-13, 14, 5, 1],
      [13, 14.5, 5, 1],
      [2, -15.5, 5, 1],
      [6, -20, 1, 4],
    ])
      block(x, z, w, d, 1.2, "hedge");
    block(-5, -16.6, 2.2, 1.2, 0.8, "picnic");
    boom(20.6, -10.4);
    boom(-16.2, -17.2);
    boom(16.2, 9);
    item("med", 10.5, -2.5, 3.25);
    item("ammo", -10.5, -3.5, 3.25);
    item("med", -11.5, -6.5);
    item("ammo", 11.5, 7.5);
    item("ammo", -19.5, -14.5);
    item("med", 22.5, 19.5);
    item("ammo", 0.5, 18.5);
  }
  // Practice begins here, facing +x down a clear lane.
  const start: Point =
    name === "Iron Yard"
      ? [-10, 0]
      : low
        ? [-8, 5]
        : house
          ? [-9, 16.4]
          : [-7, 8.4];
  const level = {
    name,
    boxes,
    props,
    zones,
    spawns,
    pads,
    pickups,
    start,
    size: [W, D] as Point,
    // Which props are in place, and everything solid right now.
    live: props.map(() => 1),
    solid: [] as Box[],
  };
  setLive(level, level.live);
  return level;
}
export type Level = {
  name: Arena;
  boxes: Box[];
  props: Prop[];
  zones: Point[];
  spawns: Point[];
  pads: Point[];
  pickups: Pickup[];
  start: Point;
  size: Point;
  live: number[];
  solid: Box[];
};
/** Applies prop states: 1 is shut or intact, 0 is open or destroyed. */
export function setLive(map: Level, live: ArrayLike<number | string>) {
  map.live = map.props.map((_, j) => +(live[j] ?? 1));
  map.solid = map.boxes.concat(
    map.props.filter((_, j) => map.live[j]).map((p) => p.box),
  );
}
/** The door a player at this spot would use, or -1. */
export function doorNear(
  map: Level,
  p: { x: number; y: number; z: number; yaw: number },
) {
  let best = 2.3,
    found = -1;
  for (const [j, { kind, box }] of map.props.entries()) {
    if (kind !== "door" || Math.abs(box.y - p.y) > 1.2) continue;
    const dx = box.x - p.x,
      dz = box.z - p.z,
      d = Math.hypot(dx, dz),
      facing = (-dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)) / (d || 1);
    const score = d - facing * 0.5;
    if (d < 2.3 && score < best) {
      best = score;
      found = j;
    }
  }
  return found;
}
