import * as T from "three";
import type { Box } from "../shared/maps";
export type Kit = {
  // Colour, centre, then width, height and depth.
  add: (
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => void;
  // Colour, x, bottom, z, top radius, bottom radius, height.
  round: (
    c: number,
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
  ) => void;
  glow: (
    c: number,
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    opacity?: number,
  ) => T.Mesh;
  part: (
    parent: T.Object3D,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => T.Mesh;
  scene: T.Scene;
  plume: (x: number, y: number, z: number, size: number, fire: boolean) => void;
};
const wood = 0x8a5e3a,
  pale = 0xb98a58,
  white = 0xf2efe8,
  chrome = 0xb9c0c6,
  ink = 0x22272c,
  olive = 0x5d6644,
  drab = 0x4b5339,
  sand = 0xb29c74,
  rust = 0x6a4433;
/** Draws one piece of a map. Returns false for styles it does not know. */
export function dress(k: Kit, b: Box): boolean {
  const { x, y, z, w, h, d, turn = 0, tint = 0xffffff } = b,
    { add } = k,
    odd = turn % 2 === 1,
    // Size in the piece's own frame, where +z is its back.
    W = odd ? d : w,
    D = odd ? w : d,
    [c, s] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][turn];
  function o(
    color: number,
    lx: number,
    ly: number,
    lz: number,
    lw: number,
    lh: number,
    ld: number,
  ) {
    add(
      color,
      x + lx * c + lz * s,
      y + ly,
      z - lx * s + lz * c,
      odd ? ld : lw,
      lh,
      odd ? lw : ld,
    );
  }
  const spot = (lx: number, lz: number) =>
      [x + lx * c + lz * s, z - lx * s + lz * c] as const,
    whole = (color: number) => add(color, x, y + h / 2, z, w, h, d);
  function wheels(r: number, at: number[], side: number) {
    for (const a of at)
      for (const j of [-1, 1]) {
        o(ink, a, r, j * side, r * 1.9, r * 1.5, 0.26);
        o(ink, a, r, j * side, r * 1.5, r * 1.9, 0.26);
        o(chrome, a, r, j * (side + 0.02), r * 0.8, r * 0.8, 0.26);
      }
  }
  function legs(color: number, top: number, t = 0.09) {
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        o(color, i * (W / 2 - t), top / 2, j * (D / 2 - t), t, top, t);
  }
  switch (b.style) {
    case "panel":
    case "slab":
      whole(tint);
      return true;
    case "ceiling":
      whole(0xe9e3d6);
      return true;
    case "bunker":
      whole(0x7d7c70);
      add(0x6a6a5f, x, y + 0.08, z, w + 0.1, 0.16, d + 0.1);
      return true;
    case "tread":
      whole(0xa57a4c);
      add(0x7a5433, x, y + h - 0.03, z, w + 0.02, 0.06, d + 0.02);
      return true;
    case "rubble":
    case "planks":
      whole(b.style === "rubble" ? 0x75695a : 0x86683f);
      add(
        b.style === "rubble" ? 0x655a4d : 0x6b5230,
        x,
        y + h - 0.03,
        z,
        w + 0.03,
        0.06,
        d + 0.03,
      );
      return true;
    case "timber":
      whole(0x6b5233);
      return true;
    case "boards":
      for (let a = -d / 2 + 0.2; a < d / 2; a += 0.42)
        add(a % 0.8 > 0.3 ? 0x7d6342 : 0x6d5537, x, 0.03, z + a, w, 0.05, 0.32);
      return true;
    case "rail": {
      const along = w > d,
        len = Math.max(w, d);
      add(0x6b4a30, x, y + h - 0.04, z, w + 0.04, 0.08, d + 0.04);
      for (let a = -len / 2 + 0.06; a <= len / 2; a += 0.32)
        add(
          white,
          x + (along ? a : 0),
          y + h / 2,
          z + (along ? 0 : a),
          0.05,
          h,
          0.05,
        );
      return true;
    }
    case "hedge": {
      whole(0x3f7038);
      const along = w > d,
        len = Math.max(w, d);
      for (let a = -len / 2 + 0.4, i = 0; a < len / 2; a += 0.8, i++)
        add(
          i % 2 ? 0x4b8242 : 0x376332,
          x + (along ? a : 0),
          y + h * (0.55 + (i % 3) * 0.04),
          z + (along ? 0 : a),
          along ? 0.7 : w + 0.16,
          h * 0.9,
          along ? d + 0.16 : 0.7,
        );
      return true;
    }
    case "tree":
      k.round(0x6b4a33, x, 0, z, 0.2, 0.34, 3);
      k.round(0x3f7038, x, 2.5, z, 1.5, 1.1, 1);
      k.round(0x4b8242, x, 3.4, z, 1.3, 1.9, 1.2);
      k.round(0x5a9450, x, 4.6, z, 0.4, 1.4, 1.3);
      return true;
    // Furniture. The back of each piece is +z before turning.
    case "sofa":
      o(tint, 0, 0.24, 0, W, 0.34, D);
      o(tint, 0, 0.62, D / 2 - 0.14, W, 0.66, 0.28);
      for (const i of [-1, 1])
        o(tint, i * (W / 2 - 0.12), 0.42, 0, 0.24, 0.5, D);
      for (let a = -W / 2 + 0.7; a < W / 2 - 0.3; a += 0.95)
        o(0xe6dccb, a, 0.46, -0.06, 0.88, 0.14, D * 0.66);
      return true;
    case "table":
      o(wood, 0, h - 0.04, 0, W, 0.08, D);
      legs(0x6b452a, h);
      if (h > 0.6) {
        for (const i of [-1.1, 0, 1.1])
          for (const j of [-1, 1]) {
            o(pale, i, 0.45, j * (D / 2 + 0.3), 0.44, 0.06, 0.44);
            o(pale, i, 0.72, j * (D / 2 + 0.5), 0.44, 0.5, 0.05);
            o(0x6b452a, i, 0.22, j * (D / 2 + 0.3), 0.3, 0.44, 0.3);
          }
        for (const i of [-1.1, 0, 1.1])
          o(white, i, h + 0.01, 0.35, 0.3, 0.03, 0.3);
        o(0x4b8242, 0, h + 0.15, 0, 0.2, 0.3, 0.2);
      } else o(0x9a3b3b, 0.2, h + 0.03, 0, 0.3, 0.05, 0.22);
      return true;
    case "tv":
      o(0x5b4030, 0, h / 2, 0, W, h, D);
      o(ink, 0, h + 0.55, 0.05, 1.9, 1, 0.08);
      o(0x3f7fae, 0, h + 0.55, 0, 1.78, 0.88, 0.02);
      return true;
    case "books":
    case "shelf": {
      const shop = b.style === "shelf";
      o(shop ? 0x59636d : 0x6b452a, 0, h / 2, D / 2 - 0.03, W, h, 0.06);
      for (const i of [-1, 1])
        o(shop ? 0x59636d : 0x6b452a, i * (W / 2 - 0.03), h / 2, 0, 0.06, h, D);
      const set = [0xa8433a, 0x2f6f86, 0xd8b04a, 0x4b7a4a, 0x7a4f86, 0xe0d8c4];
      for (let a = 0.05, n = 0; a < h; a += 0.5) {
        o(shop ? 0x59636d : 0x7d5433, 0, a, 0, W, 0.05, D);
        if (a + 0.4 > h) break;
        for (
          let i = -W / 2 + 0.16;
          i < W / 2 - 0.1;
          i += shop ? 0.42 : 0.13, n++
        )
          o(
            set[(n * 5 + 3) % 6],
            i,
            a + 0.2,
            0,
            shop ? 0.32 : 0.1,
            0.26 + (n % 3) * 0.05,
            D * 0.6,
          );
      }
      return true;
    }
    case "plant":
      k.round(0xb5673f, x, 0, z, 0.32, 0.24, 0.5);
      k.round(0x4b8242, x, 0.5, z, 0.5, 0.2, 0.6);
      k.round(0x5a9450, x, 1, z, 0.1, 0.42, 0.6);
      return true;
    case "counter":
      o(0xe6e0d2, 0, h / 2 - 0.03, 0, W, h - 0.06, D * 0.94);
      o(0x4a4f55, 0, h - 0.03, 0, W + 0.04, 0.07, D + 0.04);
      for (let a = -W / 2 + 0.4; a < W / 2; a += 0.75) {
        o(0xcfc7b5, a, h / 2, -D / 2 + 0.01, 0.62, h * 0.7, 0.03);
        o(chrome, a, h * 0.72, -D / 2 - 0.02, 0.2, 0.03, 0.03);
      }
      o(chrome, W * 0.2, h + 0.01, 0, 0.6, 0.03, 0.42);
      o(chrome, W * 0.2, h + 0.16, D * 0.3, 0.05, 0.32, 0.05);
      return true;
    case "fridge":
      whole(0xd4d9dc);
      o(0x9aa3ab, 0, h * 0.64, -D / 2 - 0.005, W, 0.02, 0.02);
      for (const a of [0.45, 0.78])
        o(0x6d757c, W * 0.36, h * a, -D / 2 - 0.03, 0.04, 0.4, 0.05);
      return true;
    case "drawers":
    case "wardrobe":
      whole(wood);
      if (b.style === "drawers")
        for (let a = 0.2; a < h - 0.1; a += 0.3)
          for (let i = -W / 2 + W / 4; i < W / 2; i += W / 2) {
            o(pale, i, a, -D / 2 - 0.01, W / 2 - 0.06, 0.25, 0.02);
            o(0xe0b64c, i, a, -D / 2 - 0.03, 0.12, 0.03, 0.03);
          }
      else
        for (const i of [-1, 1]) {
          o(
            pale,
            (i * W) / 4,
            h / 2,
            -D / 2 - 0.01,
            W / 2 - 0.05,
            h - 0.12,
            0.02,
          );
          o(0xe0b64c, i * 0.1, h / 2, -D / 2 - 0.03, 0.03, 0.3, 0.03);
        }
      return true;
    case "bed":
    case "cot": {
      const long = d >= w,
        army = b.style === "cot",
        flip = c < 0 ? -1 : 1;
      add(army ? 0x5d5a48 : 0x6b452a, x, y + 0.18, z, w, 0.3, d);
      add(army ? 0x7c8060 : white, x, y + 0.42, z, w * 0.94, 0.2, d * 0.95);
      const q = (long ? d : w) * 0.18;
      add(
        army ? olive : tint,
        x - (long ? 0 : q * flip),
        y + 0.46,
        z - (long ? q * flip : 0),
        long ? w : w * 0.64,
        0.2,
        long ? d * 0.64 : d,
      );
      const e = (long ? d : w) * 0.36 * flip;
      add(
        white,
        x + (long ? 0 : e),
        y + 0.57,
        z + (long ? e : 0),
        long ? w * 0.7 : 0.42,
        0.13,
        long ? 0.42 : d * 0.7,
      );
      if (!army) {
        const f = (long ? d : w) * 0.5 * flip;
        add(
          0x6b452a,
          x + (long ? 0 : f),
          y + 0.6,
          z + (long ? f : 0),
          long ? w : 0.1,
          1.2,
          long ? 0.1 : d,
        );
      }
      return true;
    }
    case "desk":
      o(wood, 0, h - 0.04, 0, W, 0.08, D);
      legs(0x4a4f55, h);
      o(ink, 0, h + 0.32, D * 0.2, 0.66, 0.4, 0.05);
      o(0x4f9ac4, 0, h + 0.32, D * 0.2 - 0.03, 0.6, 0.34, 0.02);
      o(ink, 0, h + 0.06, D * 0.2, 0.1, 0.14, 0.1);
      o(0x33383d, 0, h + 0.02, -D * 0.2, 0.5, 0.03, 0.17);
      o(0xe0b64c, -W * 0.38, h + 0.2, D * 0.15, 0.12, 0.4, 0.12);
      o(0x39434d, 0, 0.45, -D / 2 - 0.35, 0.5, 0.08, 0.5);
      o(0x39434d, 0, 0.8, -D / 2 - 0.58, 0.48, 0.6, 0.06);
      return true;
    case "bath":
      whole(white);
      add(0x7fc4dc, x, y + h + 0.005, z, w - 0.3, 0.02, d - 0.3);
      return true;
    case "toilet":
      o(white, 0, 0.22, 0, W * 0.7, 0.44, D * 0.7);
      o(white, 0, 0.6, D * 0.38, W, 0.62, 0.2);
      return true;
    case "toybox":
      whole(0xd8574a);
      add(0xf0c75a, x, y + h, z, w + 0.05, 0.08, d + 0.05);
      add(0x3f8fc4, x, y + h + 0.16, z, 0.26, 0.26, 0.26);
      return true;
    case "workbench":
      o(pale, 0, h - 0.06, 0, W, 0.12, D);
      legs(0x4a4f55, h, 0.12);
      o(0xc22a1c, -W * 0.25, h + 0.14, 0, 0.55, 0.28, 0.3);
      o(chrome, W * 0.2, h + 0.03, 0, 0.5, 0.05, 0.08);
      o(0x8a6a44, 0, h + 0.75, D / 2 - 0.03, W, 0.9, 0.04);
      for (const i of [-0.7, -0.3, 0.1, 0.5])
        o(chrome, i, h + 0.75, D / 2 - 0.07, 0.06, 0.45, 0.04);
      return true;
    case "picnic":
      o(pale, 0, h - 0.04, 0, W, 0.08, D * 0.7);
      for (const j of [-1, 1]) o(pale, 0, 0.42, j * D * 0.62, W, 0.07, 0.3);
      for (const i of [-1, 1]) o(wood, i * W * 0.36, h / 2, 0, 0.1, h, D * 1.2);
      return true;
    case "car":
      o(tint, 0, 0.62, 0, W, 0.5, D);
      o(tint, -0.2, 1.02, 0, W * 0.52, 0.42, D * 0.88);
      o(0x26323c, -0.2, 1.08, 0, W * 0.54, 0.28, D * 0.8);
      o(0x26323c, -0.2, 1.08, 0, W * 0.44, 0.28, D * 0.9);
      o(tint, -0.2, 1.3, 0, W * 0.48, 0.08, D * 0.84);
      for (const j of [-1, 1]) {
        o(0xfff2c4, W / 2, 0.68, j * D * 0.34, 0.05, 0.16, 0.34);
        o(0xd23a2a, -W / 2, 0.7, j * D * 0.34, 0.05, 0.14, 0.34);
      }
      o(chrome, W / 2, 0.42, 0, 0.1, 0.14, D * 0.9);
      wheels(0.33, [-W * 0.31, W * 0.31], D / 2 - 0.08);
      return true;
    // Army base.
    case "sandbag": {
      const along = w > d,
        len = Math.max(w, d),
        t = Math.min(w, d),
        rows = Math.max(2, Math.round(h / 0.24)),
        tall = h / rows;
      add(0x8d7b5a, x, y + h / 2, z, w * 0.97, h * 0.97, d * 0.97);
      for (let r = 0; r < rows; r++)
        for (
          let a = -len / 2 + (r % 2 ? 0.52 : 0.27), n = r;
          a < len / 2 - 0.05;
          a += 0.52, n++
        )
          add(
            [sand, 0xa58f69, 0xbca67d][(n * 7 + r) % 3],
            x + (along ? a : 0),
            y + tall * (r + 0.5),
            z + (along ? 0 : a),
            along ? 0.48 : t + 0.1,
            tall * 0.86,
            along ? t + 0.1 : 0.48,
          );
      return true;
    }
    case "hesco": {
      const along = w > d,
        len = Math.max(w, d);
      whole(0x9c8762);
      for (
        let a = -len / 2;
        a <= len / 2 + 0.01;
        a += len / Math.max(1, Math.round(len / 1.2))
      )
        add(
          0x6c6250,
          x + (along ? a : 0),
          y + h / 2,
          z + (along ? 0 : a),
          along ? 0.07 : w + 0.06,
          h,
          along ? d + 0.06 : 0.07,
        );
      for (const f of [0.02, 0.5, 0.98])
        add(0x6c6250, x, y + h * f, z, w + 0.05, 0.05, d + 0.05);
      add(0x7d6a4c, x, y + h + 0.04, z, w * 0.9, 0.12, d * 0.9);
      return true;
    }
    case "ruin": {
      const along = w > d,
        len = Math.max(w, d);
      whole(0x9a7462);
      // Broken top edge, burnt plaster and loose bricks.
      for (let a = -len / 2 + 0.25, n = 0; a < len / 2; a += 0.5, n++) {
        const up = ((n * 37) % 5) * 0.11;
        add(
          n % 2 ? 0x8a6656 : 0xa88472,
          x + (along ? a : 0),
          y + h + up / 2,
          z + (along ? 0 : a),
          along ? 0.5 : w,
          up + 0.02,
          along ? d : 0.5,
        );
        if (n % 3 === 0 && !y)
          add(
            0x7d5c4c,
            x + (along ? a : 0.7),
            0.1,
            z + (along ? 0.7 : a),
            0.34,
            0.2,
            0.24,
          );
      }
      add(
        0xb9aa94,
        x,
        y + h * 0.5,
        z,
        w * (along ? 0.6 : 1.04),
        h * 0.42,
        d * (along ? 1.04 : 0.6),
      );
      add(
        0x3a322c,
        x,
        y + h * 0.9,
        z,
        w * (along ? 0.4 : 1.06),
        h * 0.18,
        d * (along ? 1.06 : 0.4),
      );
      return true;
    }
    case "wire": {
      const along = w > d,
        len = Math.max(w, d);
      for (let a = -len / 2; a <= len / 2 + 0.01; a += 1.5)
        add(
          0x4d4234,
          x + (along ? a : 0),
          0.5,
          z + (along ? 0 : a),
          0.09,
          1,
          0.09,
        );
      const material = new T.MeshStandardMaterial({
        color: 0x8a8d90,
        roughness: 0.5,
      });
      for (let a = -len / 2 + 0.25; a < len / 2; a += 0.34) {
        const m = new T.Mesh(new T.TorusGeometry(0.4, 0.014, 4, 12), material);
        m.position.set(x + (along ? a : 0), 0.42, z + (along ? 0 : a));
        m.rotation.y =
          (along ? Math.PI / 2 : 0) + (Math.round(a * 3) % 2 ? 0.35 : -0.35);
        k.scene.add(m);
      }
      return true;
    }
    case "hedgehog":
      for (const [rx, rz] of [
        [0.8, 0.8],
        [-0.8, 0.8],
        [0.2, -0.95],
      ]) {
        const m = k.part(k.scene, rust, x, 0.62, z, 0.16, 1.8, 0.16);
        m.rotation.set(rx, 0.5, rz);
      }
      return true;
    case "wreck":
      o(0x3f3a33, 0, 0.85, 0, W, 0.7, D * 0.66);
      o(0x4a433a, W * 0.05, 1.3, 0, W * 0.86, 0.36, D * 0.9);
      o(rust, W * 0.42, 1.05, 0.3, 0.6, 0.5, D * 0.5);
      for (const j of [-1, 1]) {
        o(0x26231f, 0, 0.45, j * D * 0.4, W, 0.9, 0.6);
        for (let a = -W / 2 + 0.5; a < W / 2; a += 0.85)
          o(0x4f4a42, a, 0.4, j * (D * 0.4 + 0.3), 0.56, 0.56, 0.08);
      }
      return true;
    case "turret": {
      o(0x4a433a, 0, h / 2, 0, W, h, D);
      o(rust, -W * 0.2, h + 0.06, 0.2, 0.8, 0.14, 0.8);
      const barrel = k.part(
        k.scene,
        0x35312b,
        x - 2.6 * c,
        y + 0.2,
        z + 2.6 * s,
        3.4,
        0.2,
        0.2,
      );
      barrel.rotation.set(0, turn * (Math.PI / 2), 0.13);
      return true;
    }
    case "truck":
      o(drab, 0, 0.75, 0, W, 0.3, D * 0.8);
      o(olive, W / 2 - 0.75, 1.5, 0, 1.5, 1.4, D);
      o(0x26323c, W / 2 - 0.62, 1.85, 0, 1.3, 0.5, D + 0.02);
      o(olive, W / 2 - 0.1, 0.95, 0, 0.5, 0.7, D * 0.8);
      o(0x6f7453, -0.85, 1.75, 0, W - 1.8, 1.7, D);
      for (let a = -W / 2 + 0.2; a < W / 2 - 1.6; a += 0.95)
        o(drab, a, 1.75, 0, 0.07, 1.74, D + 0.05);
      o(drab, -0.85, 1.05, 0, W - 1.75, 0.35, D + 0.06);
      o(white, -0.85, 1.9, 0, 0.7, 0.14, D + 0.07);
      o(white, -0.85, 1.9, 0, 0.14, 0.7, D + 0.07);
      wheels(0.48, [-W * 0.38, -W * 0.18, W * 0.34], D / 2 - 0.16);
      return true;
    case "heli": {
      o(olive, 1.3, 1.25, 0, 3.6, 1.7, D);
      o(0x26323c, 2.7, 1.5, 0, 0.9, 1, D * 0.84);
      o(drab, 0.9, 1.3, 0, 1.4, 1.2, D + 0.02);
      o(olive, -2, 1.7, 0, 3.6, 0.5, 0.5);
      o(olive, -3.4, 2.2, 0, 0.6, 1.5, 0.14);
      o(drab, 1, 2.3, 0, 1.5, 0.5, 1);
      for (const j of [-1, 1]) {
        o(ink, 1.2, 0.12, j * 0.95, 3.4, 0.1, 0.12);
        for (const a of [0.2, 2.2]) o(ink, a, 0.35, j * 0.9, 0.08, 0.5, 0.08);
      }
      const [hx, hz] = spot(1, 0);
      k.round(ink, hx, y + 2.5, hz, 0.1, 0.1, 0.45);
      for (const a of [0.5, 0.5 + Math.PI / 2]) {
        const m = k.part(k.scene, 0x2b2f33, hx, y + 2.95, hz, 8.6, 0.05, 0.28);
        m.rotation.y = a;
      }
      return true;
    }
    case "cannon": {
      o(drab, 0, 0.7, 0, W * 0.8, 0.4, D * 0.5);
      o(olive, 0.4, 1.2, 0, 0.12, 1.2, D);
      for (const j of [-1, 1]) o(drab, -1.1, 0.3, j * 0.5, 2, 0.16, 0.16);
      wheels(0.5, [0.1], D / 2 - 0.1);
      const m = k.part(
        k.scene,
        0x3b412d,
        x + 1.5 * c,
        1.75,
        z - 1.5 * s,
        3.6,
        0.2,
        0.2,
      );
      m.rotation.set(0, turn * (Math.PI / 2), 0.28);
      return true;
    }
    case "tent":
      // Walls slope up to a ridge. Collision below is two plain walls.
      for (const j of [-1, 1]) {
        const m = k.part(k.scene, 0x7b8060, x, 2.5, z + j * 1.42, w, 0.08, 3.1);
        m.rotation.x = j * 0.42;
        add(0x6d7254, x, 0.95, z + j * 2.6, w, 1.9, 0.12);
        for (const i of [-1, 1])
          add(
            0x54432c,
            x + i * (w / 2 - 0.1),
            0.95,
            z + j * 2.55,
            0.1,
            1.9,
            0.1,
          );
      }
      for (const i of [-1, 1])
        add(0x54432c, x + i * (w / 2 - 0.1), 1.55, z, 0.1, 3.1, 0.1);
      return true;
    case "camo": {
      const n = Math.round(w / 0.9),
        m = Math.round(d / 0.9),
        set = [0x5d6644, 0x7b7f58, 0x4b5339, 0x8a7c58];
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++)
          add(
            set[(i * 7 + j * 5 + ((i * j) % 3)) % 4],
            x + ((i + 0.5) / n - 0.5) * w,
            y + h / 2 + ((i + j) % 2) * 0.04,
            z + ((j + 0.5) / m - 0.5) * d,
            w / n,
            h,
            d / m,
          );
      if (y < 4)
        for (const i of [-1, 1])
          for (const j of [-1, 1])
            add(
              0x54432c,
              x + i * (w / 2 - 0.1),
              y / 2,
              z + j * (d / 2 - 0.1),
              0.1,
              y,
              0.1,
            );
      return true;
    }
    case "maptable":
      o(0x5a4a33, 0, h - 0.05, 0, W, 0.1, D);
      legs(0x4a3c28, h, 0.12);
      o(0xd8cba0, 0, h + 0.01, 0, W * 0.86, 0.02, D * 0.8);
      o(0x7f9a6a, -0.3, h + 0.02, 0.1, 0.8, 0.02, 0.5);
      for (const [a, e, q] of [
        [0.2, 0.1, 0xc22a1c],
        [-0.5, -0.2, 0x1e6fff],
        [0.6, -0.3, 0xc22a1c],
      ])
        o(q, a, h + 0.08, e, 0.06, 0.14, 0.06);
      return true;
    case "radio":
      o(0x5a4a33, 0, 0.7, 0, W, 0.08, D);
      legs(0x4a3c28, 0.7);
      for (const i of [-0.7, 0, 0.7]) {
        o(drab, i, 0.98, 0.05, 0.62, 0.48, 0.5);
        o(0x7dff9a, i - 0.12, 1.06, -0.21, 0.2, 0.12, 0.02);
        o(chrome, i + 0.16, 0.95, -0.21, 0.12, 0.12, 0.03);
      }
      return true;
    case "bunk":
      for (const a of [0.35, 1.25]) {
        o(0x5d5a48, 0, a, 0, W, 0.1, D);
        o(olive, -W * 0.1, a + 0.1, 0, W * 0.8, 0.12, D * 0.94);
        o(white, W * 0.4, a + 0.12, 0, 0.3, 0.12, D * 0.7);
      }
      legs(0x4a4f55, h, 0.07);
      return true;
    case "ammobox":
      whole(olive);
      add(drab, x, y + h * 0.5, z, w + 0.05, 0.08, d + 0.05);
      add(drab, x, y + h, z, w + 0.04, 0.08, d + 0.04);
      for (const i of [-0.3, 0.3])
        add(0xe2b13c, x + i * w, y + h * 0.26, z, 0.3, 0.12, d + 0.03);
      return true;
    case "mast":
      for (let a = 0; a < h; a += 1.1)
        for (const i of [-1, 1]) {
          add(0x5b6066, x + i * 0.24, a + 0.55, z, 0.07, 1.1, 0.07);
          add(0x5b6066, x, a + 0.55, z + i * 0.24, 0.07, 1.1, 0.07);
          add(0x5b6066, x, a + 1, z, 0.55, 0.05, 0.05);
        }
      k.glow(0xff4a3a, new T.SphereGeometry(0.17, 10, 8), x, h + 0.15, z);
      return true;
  }
  return false;
}
/** Columns of smoke, some with fire at the base. Returns the animator. */
export function smoke(
  scene: T.Scene,
  plumes: [number, number, number, number, boolean][],
) {
  if (!plumes.length) return () => {};
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!,
    fade = pen.createRadialGradient(32, 32, 2, 32, 32, 32);
  fade.addColorStop(0, "#ffffffcc");
  fade.addColorStop(0.5, "#ffffff66");
  fade.addColorStop(1, "#ffffff00");
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  const puffs = plumes.flatMap(([x, y, z, size, fire]) =>
    Array.from({ length: fire ? 9 : 6 }, (_, j) => {
      const hot = fire && j < 3,
        s = new T.Sprite(
          new T.SpriteMaterial({
            map,
            color: hot ? 0xff8a2a : 0x2f2a27,
            transparent: true,
            depthWrite: false,
            blending: hot ? T.AdditiveBlending : T.NormalBlending,
          }),
        );
      scene.add(s);
      return { s, x, y, z, size, hot, at: Math.random() };
    }),
  );
  return (t: number) => {
    for (const { s, x, y, z, size, hot, at } of puffs) {
      const k = (t * (hot ? 0.0011 : 0.00014) + at) % 1;
      s.position.set(
        x + (hot ? Math.sin(at * 40) * 0.4 : k * k * size * 1.4),
        y + k * size * (hot ? 0.6 : 3.4),
        z + Math.sin(at * 30 + k * 2) * size * 0.16,
      );
      s.scale.setScalar(size * (hot ? 0.75 * (1 - k * 0.7) : 0.45 + k * 1.5));
      s.material.opacity = hot
        ? 0.8 * (1 - k)
        : 0.5 * Math.min(1, k * 8) * (1 - k);
    }
  };
}
