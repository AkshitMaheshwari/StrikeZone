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
export function arena(name: Arena) {
  const boxes: Box[] = [];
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
  const zones: Point[] = [
    [0, -17],
    [0, 0],
    [0, 17],
  ];
  const spawns: Point[] = [];
  for (const s of [-1, 1]) {
    block(s * 32.5, 0, 1, 50, 6, "wall");
    block(0, 24.5 * s, 64, 1, 6, "wall");
    for (const z of [-20, -12, -4, 4, 12, 20]) spawns.push([s * 28, z]);
    // Open-ended sheds and steps up to the roof.
    function shed(x: number, z: number, w: number, d: number) {
      block(x, z - d / 2, w, 0.4, 3, "wall");
      block(x, z + d / 2, w, 0.4, 3, "wall");
      block(x, z, w, d + 0.5, 0.25, "roof", 3);
      for (let i = 0; i < 9; i++)
        block(
          x - w / 2 + 0.5 + i * 0.9,
          z + s * (d / 2 + 1),
          0.91,
          1.6,
          (i + 1) * 0.36,
          "step",
        );
    }
    if (name === "Iron Yard") {
      shed(16 * s, 14 * s, 10, 6);
      block(-15 * s, 12 * s, 4, 10, 3, "cargo");
      block(6 * s, 6 * s, 3.5, 9, 2.8, "blue");
      block(20 * s, 1 * s, 3, 6, 2.7, "cargo");
      block(4 * s, 19 * s, 4, 2, 1.4);
      block(10 * s, -4 * s, 2, 2, 1.6);
      block(17 * s, 19 * s, 9, 2, 0.25, "roof", 3);
    } else if (name === "Dust Harbor") {
      shed(15 * s, -12 * s, 11, 8);
      shed(8 * s, 13 * s, 9, 6);
      block(21 * s, 7 * s, 5, 8, 5, "wall");
      block(12 * s, 2 * s, 5, 5, 3.7, "wall");
      block(-4 * s, 5 * s, 6, 1, 1.35, "step");
      block(22 * s, -18 * s, 2, 2, 1.8);
      block(4 * s, -19 * s, 3, 3, 1.4);
    } else {
      shed(18 * s, 0, 10, 8);
      shed(11 * s, 16 * s, 10, 5);
      block(6 * s, 7 * s, 8, 2, 3, "blue");
      block(19 * s, -14 * s, 4, 8, 3.5, "wall");
      block(4 * s, -12 * s, 2, 5, 1.35, "step");
      block(6 * s, -3 * s, 2, 2, 2);
      block(s * 4.7, s * 4.7, 0.6, 0.6, 4, "wall");
      if (s === 1) block(0, 0, 10, 10, 0.4, "roof", 4);
    }
    block(24 * s, 14 * s, 2, 3, 1.6);
    block(1 * s, 9 * s, 2, 2, 1.35);
  }
  return { name, boxes, zones, spawns };
}
export type Level = ReturnType<typeof arena>;
