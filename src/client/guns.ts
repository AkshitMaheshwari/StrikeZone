import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Weapon models in metres. The grip is near the origin, the muzzle points to
// -z, and `sight` is the height the eye lines up with when aiming.
const black = 0x1c2127,
  dark = 0x2c333b,
  steel = 0x59636d,
  wood = 0x8a4b23,
  walnut = 0x5f3a22,
  olive = 0x596342,
  silver = 0xb9c0c6,
  glove = 0x2d2f33,
  sleeve = 0x3d4c5d;
function builder() {
  const list: T.BufferGeometry[] = [];
  function put(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
    g.translate(x, y, z);
    const c = new T.Color(color),
      n = g.attributes.position.count,
      a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    list.push(g);
  }
  return {
    list,
    // Positive tilt swings the lower end towards the muzzle.
    box(
      color: number,
      [x, y, z]: number[],
      [w, h, d]: number[],
      tilt = 0,
      yaw = 0,
    ) {
      put(
        new T.BoxGeometry(w, h, d).rotateX(tilt).rotateY(yaw),
        color,
        x,
        y,
        z,
      );
    },
    // Cylinder along the barrel, from z = `from` forwards.
    tube(
      color: number,
      [x, y, from]: number[],
      radius: number,
      length: number,
      front = radius,
      sides = 12,
    ) {
      put(
        new T.CylinderGeometry(radius, front, length, sides).rotateX(
          Math.PI / 2,
        ),
        color,
        x,
        y,
        from - length / 2,
      );
    },
    ring(color: number, [x, y, z]: number[], radius: number, thick = 0.004) {
      const g = new T.TorusGeometry(radius, thick, 6, 16);
      put(g, color, x, y, z);
    },
  };
}
type Kit = ReturnType<typeof builder>;
function trigger(k: Kit, z = -0.055, y = -0.05) {
  k.box(black, [0, y - 0.022, z], [0.012, 0.006, 0.07]);
  k.box(black, [0, y - 0.008, z - 0.034], [0.012, 0.034, 0.006]);
  k.box(steel, [0, y - 0.006, z], [0.008, 0.026, 0.008], 0.25);
}
// Curved magazine made of short tilted segments.
function mag(
  k: Kit,
  color: number,
  y: number,
  z: number,
  segments: number,
  size: number[],
  bend: number,
  lean = 0.08,
) {
  let tilt = lean;
  for (let i = 0; i < segments; i++) {
    k.box(
      color,
      [0, y - size[1] / 2, z],
      [size[0], size[1] * 1.18, size[2]],
      tilt,
    );
    y -= size[1] * Math.cos(tilt);
    z -= size[1] * Math.sin(tilt + bend / 2);
    tilt += bend;
  }
}
function scope(k: Kit, y: number, z: number, length: number, r = 0.02) {
  k.tube(black, [0, y, z], r * 0.78, length);
  k.tube(black, [0, y, z - length + 0.07], r * 0.85, 0.08, r * 1.35);
  k.tube(black, [0, y, z + 0.02], r * 1.15, 0.06, r);
  k.tube(0x4d8fc4, [0, y, z - length - 0.0095], r * 1.2, 0.002);
  k.tube(0x243c55, [0, y, z + 0.022], r * 1, 0.002);
  k.box(dark, [0, y + r, z - length / 2], [0.02, 0.018, 0.022]);
  k.box(dark, [r, y, z - length / 2], [0.018, 0.02, 0.022]);
  for (const d of [0.3, 0.7])
    k.box(black, [0, y - r, z - length * d], [0.026, 0.026, 0.02]);
}
type Spec = {
  sight: number;
  muzzle: number;
  // Height and distance of the supporting hand.
  hand: number[];
  draw: (k: Kit) => void;
};
const specs: Spec[] = [
  {
    // M4A1: rail-mounted scope, round handguard, triangular front sight.
    sight: 0.1,
    muzzle: -0.69,
    hand: [-0.035, -0.36],
    draw(k) {
      k.box(black, [0, 0.022, -0.13], [0.046, 0.05, 0.27]);
      k.box(dark, [0, -0.018, -0.12], [0.042, 0.045, 0.2]);
      k.box(dark, [0, -0.035, -0.2], [0.046, 0.055, 0.075]);
      k.tube(black, [0, 0.02, -0.265], 0.034, 0.21, 0.029);
      for (let i = 0; i < 9; i++)
        k.tube(dark, [0, 0.02, -0.28 - i * 0.021], 0.036, 0.008);
      k.tube(steel, [0, 0.02, -0.47], 0.011, 0.19);
      k.tube(black, [0, 0.02, -0.64], 0.016, 0.05);
      k.box(black, [0, 0.055, -0.5], [0.014, 0.08, 0.012], 0.35);
      k.box(black, [0, 0.055, -0.525], [0.014, 0.08, 0.012], -0.35);
      k.box(black, [0, 0.106, -0.512], [0.005, 0.04, 0.005]);
      k.box(dark, [0, 0.053, -0.13], [0.026, 0.012, 0.25]);
      for (let i = 0; i < 9; i++)
        k.box(black, [0, 0.061, -0.02 - i * 0.027], [0.028, 0.006, 0.012]);
      scope(k, 0.1, -0.04, 0.18, 0.021);
      mag(k, 0x3b444d, -0.055, -0.2, 3, [0.026, 0.055, 0.062], 0.09);
      k.box(black, [0, -0.09, 0], [0.034, 0.1, 0.045], -0.35);
      trigger(k, -0.06, -0.042);
      k.tube(dark, [0, 0.012, 0.13], 0.016, 0.13);
      k.box(black, [0, -0.012, 0.145], [0.036, 0.095, 0.1]);
      k.box(black, [0, -0.02, 0.19], [0.038, 0.12, 0.02]);
      k.box(steel, [0.024, 0.026, -0.14], [0.003, 0.02, 0.06]);
    },
  },
  {
    // AK-47: side-mounted scope, wooden furniture, gas tube over the barrel, banana magazine.
    sight: 0.115,
    muzzle: -0.72,
    hand: [-0.03, -0.36],
    draw(k) {
      k.box(dark, [0, 0, -0.13], [0.046, 0.065, 0.28]);
      k.box(black, [0, 0.044, -0.11], [0.04, 0.03, 0.23]);
      k.tube(black, [0, 0.056, 0], 0.019, 0.23);
      k.box(wood, [0, 0.0, -0.35], [0.052, 0.046, 0.17]);
      k.box(0x9c592b, [0, -0.004, -0.34], [0.057, 0.026, 0.12]);
      k.tube(wood, [0, 0.046, -0.29], 0.021, 0.13);
      k.box(steel, [0, 0.015, -0.445], [0.05, 0.06, 0.018]);
      k.tube(steel, [0, 0.012, -0.44], 0.011, 0.24);
      k.tube(dark, [0, 0.046, -0.42], 0.012, 0.1);
      k.box(dark, [0, 0.03, -0.53], [0.02, 0.056, 0.03], 0.25);
      k.box(dark, [0, 0.05, -0.645], [0.012, 0.07, 0.014]);
      k.box(black, [0, 0.092, -0.645], [0.005, 0.018, 0.005]);
      k.ring(dark, [0, 0.09, -0.645], 0.014, 0.003);
      k.tube(steel, [0, 0.012, -0.675], 0.016, 0.045);
      k.box(dark, [0, 0.073, -0.25], [0.028, 0.018, 0.05]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.009, 0.09, -0.235], [0.007, 0.018, 0.006]);
      k.box(dark, [-0.027, 0.035, -0.09], [0.008, 0.07, 0.1]);
      k.box(dark, [-0.014, 0.084, -0.09], [0.03, 0.01, 0.08]);
      scope(k, 0.115, -0.01, 0.19, 0.021);
      mag(k, 0x3a2f2a, -0.028, -0.195, 5, [0.03, 0.045, 0.072], 0.17, 0.1);
      k.box(wood, [0, -0.085, 0.004], [0.034, 0.1, 0.042], -0.35);
      trigger(k, -0.065, -0.038);
      k.box(wood, [0, -0.012, 0.075], [0.036, 0.055, 0.14], 0.12);
      k.box(wood, [0, -0.034, 0.18], [0.038, 0.095, 0.12], 0.12);
      k.box(steel, [0, -0.043, 0.243], [0.039, 0.11, 0.01], 0.12);
      k.box(steel, [0.026, 0.012, -0.06], [0.004, 0.014, 0.13], 0.1);
      k.box(steel, [0.035, 0.034, -0.14], [0.03, 0.012, 0.014]);
    },
  },
  {
    // AUG: green bullpup, magazine behind the grip, folding front grip.
    sight: 0.152,
    muzzle: -0.58,
    hand: [-0.1, -0.29],
    draw(k) {
      k.box(olive, [0, 0.005, -0.02], [0.05, 0.07, 0.3]);
      k.box(olive, [0, 0.0, 0.16], [0.052, 0.115, 0.16]);
      k.box(olive, [0, -0.012, 0.225], [0.048, 0.14, 0.04], 0.12);
      k.box(olive, [0, 0.014, -0.2], [0.044, 0.05, 0.12]);
      k.box(black, [0, 0.03, -0.23], [0.04, 0.04, 0.1]);
      k.tube(steel, [0, 0.02, -0.27], 0.012, 0.27);
      k.tube(black, [0, 0.02, -0.52], 0.017, 0.06);
      k.tube(dark, [0, 0.046, -0.26], 0.009, 0.1);
      k.box(black, [0, -0.06, -0.29], [0.026, 0.12, 0.03], -0.1);
      k.box(olive, [0, -0.07, -0.02], [0.034, 0.1, 0.045], -0.25);
      k.box(olive, [0, -0.115, -0.075], [0.028, 0.012, 0.12]);
      k.box(olive, [0, -0.075, -0.135], [0.028, 0.09, 0.012], -0.35);
      mag(k, 0x7d8469, -0.045, 0.115, 3, [0.03, 0.05, 0.062], 0.12);
      k.box(black, [0, 0.062, -0.13], [0.022, 0.05, 0.03], -0.4);
      k.box(black, [0, 0.062, -0.02], [0.022, 0.05, 0.03], 0.4);
      k.tube(black, [0, 0.108, 0.02], 0.022, 0.21, 0.026);
      k.tube(0x4d8fc4, [0, 0.108, -0.191], 0.022, 0.002);
      k.box(black, [0, 0.14, -0.17], [0.005, 0.024, 0.005]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.009, 0.14, 0], [0.006, 0.024, 0.006]);
    },
  },
  {
    // USP-S: long suppressor and exposed hammer.
    sight: 0.056,
    muzzle: -0.38,
    hand: [-0.085, -0.02],
    draw(k) {
      k.box(dark, [0, 0.022, -0.085], [0.03, 0.036, 0.2]);
      k.box(black, [0, -0.006, -0.08], [0.028, 0.024, 0.18]);
      k.box(steel, [0.0155, 0.026, -0.09], [0.002, 0.014, 0.045]);
      k.tube(black, [0, 0.02, -0.185], 0.0185, 0.19);
      for (const z of [-0.2, -0.36]) k.tube(dark, [0, 0.02, z], 0.0195, 0.01);
      k.box(black, [0, -0.068, 0.006], [0.03, 0.115, 0.05], -0.24);
      k.box(dark, [0, -0.128, 0.022], [0.032, 0.012, 0.056], -0.24);
      trigger(k, -0.055, -0.02);
      k.box(steel, [0, 0.034, 0.022], [0.01, 0.024, 0.01], -0.5);
      for (let i = 0; i < 5; i++)
        k.box(black, [0, 0.024, -0.005 - i * 0.008], [0.032, 0.026, 0.003]);
      k.box(black, [0, 0.047, -0.175], [0.005, 0.016, 0.006]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.008, 0.047, 0.004], [0.007, 0.016, 0.008]);
    },
  },
  {
    // Glock: flat slab slide on a tan polymer frame, no hammer.
    sight: 0.052,
    muzzle: -0.2,
    hand: [-0.085, -0.02],
    draw(k) {
      k.box(black, [0, 0.022, -0.09], [0.031, 0.034, 0.2]);
      k.box(0x8b7a5c, [0, -0.004, -0.088], [0.029, 0.022, 0.185]);
      k.box(0x776849, [0, -0.02, -0.14], [0.022, 0.012, 0.07]);
      k.box(steel, [0.0157, 0.028, -0.09], [0.002, 0.014, 0.036]);
      k.tube(steel, [0, 0.024, -0.186], 0.008, 0.01);
      k.box(0x8b7a5c, [0, -0.066, 0.004], [0.031, 0.115, 0.05], -0.3);
      for (let i = 0; i < 4; i++)
        k.box(
          0x776849,
          [0, -0.045 - i * 0.02, -0.002 + i * 0.006],
          [0.033, 0.006, 0.05],
          -0.3,
        );
      k.box(black, [0, -0.126, 0.022], [0.033, 0.012, 0.058], -0.3);
      trigger(k, -0.055, -0.018);
      for (let i = 0; i < 6; i++)
        k.box(dark, [0, 0.022, 0 - i * 0.007], [0.033, 0.028, 0.003]);
      k.box(silver, [0, 0.044, -0.18], [0.005, 0.014, 0.006]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.008, 0.044, 0], [0.007, 0.014, 0.008]);
    },
  },
  {
    // Desert Eagle: oversized bright slide with a ribbed, wedge-shaped barrel.
    sight: 0.076,
    muzzle: -0.29,
    hand: [-0.095, -0.02],
    draw(k) {
      k.box(silver, [0, 0.024, -0.05], [0.04, 0.05, 0.16]);
      k.box(silver, [0, 0.012, -0.2], [0.04, 0.028, 0.16]);
      k.box(silver, [0, 0.036, -0.2], [0.028, 0.03, 0.16]);
      k.box(0x8f979e, [0, 0.053, -0.14], [0.014, 0.01, 0.27]);
      for (let i = 0; i < 6; i++)
        k.box(0x8f979e, [0, 0.055, -0.15 - i * 0.02], [0.02, 0.012, 0.007]);
      k.tube(black, [0, 0.024, -0.2795], 0.011, 0.002);
      k.box(0x9aa2a9, [0, -0.01, -0.1], [0.034, 0.024, 0.22]);
      k.box(black, [0, -0.075, 0.008], [0.038, 0.13, 0.058], -0.22);
      k.box(silver, [0, -0.142, 0.024], [0.036, 0.012, 0.06], -0.22);
      trigger(k, -0.062, -0.026);
      k.box(steel, [0, 0.05, 0.034], [0.012, 0.026, 0.012], -0.5);
      for (let i = 0; i < 6; i++)
        k.box(0x8f979e, [0, 0.026, 0.02 - i * 0.008], [0.042, 0.036, 0.003]);
      k.box(black, [0, 0.066, -0.265], [0.005, 0.02, 0.012]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.009, 0.066, 0.015], [0.008, 0.02, 0.01]);
    },
  },
  {
    // MP5: slim receiver, cocking tube above the barrel, hooded front sight.
    sight: 0.1,
    muzzle: -0.49,
    hand: [-0.035, -0.31],
    draw(k) {
      k.tube(black, [0, 0.03, 0.04], 0.025, 0.28);
      k.box(black, [0, 0.008, -0.1], [0.042, 0.045, 0.27]);
      k.box(dark, [0, -0.026, -0.05], [0.036, 0.035, 0.14]);
      k.tube(dark, [0, 0.0, -0.24], 0.03, 0.15, 0.026, 8);
      k.tube(black, [0, 0.045, -0.22], 0.013, 0.2);
      k.box(steel, [-0.024, 0.047, -0.35], [0.034, 0.01, 0.012]);
      k.tube(steel, [0, 0.004, -0.39], 0.01, 0.08);
      k.tube(black, [0, 0.004, -0.45], 0.0145, 0.04);
      k.box(black, [0, 0.055, -0.41], [0.01, 0.06, 0.018]);
      k.ring(black, [0, 0.097, -0.41], 0.017, 0.004);
      k.box(black, [0, 0.09, -0.41], [0.004, 0.022, 0.004]);
      k.box(black, [0, 0.066, 0], [0.03, 0.026, 0.03]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.012, 0.088, 0], [0.007, 0.026, 0.022]);
      mag(k, dark, -0.012, -0.185, 5, [0.024, 0.042, 0.038], 0.09, 0.08);
      k.box(black, [0, -0.085, 0], [0.034, 0.1, 0.045], -0.3);
      trigger(k, -0.055, -0.042);
      for (const s of [-1, 1])
        k.box(steel, [s * 0.021, 0.012, 0.11], [0.006, 0.014, 0.18]);
      k.box(black, [0, -0.015, 0.2], [0.05, 0.12, 0.018]);
    },
  },
  {
    // UZI: square receiver with the magazine inside the grip.
    sight: 0.094,
    muzzle: -0.31,
    hand: [-0.03, -0.19],
    draw(k) {
      k.box(dark, [0, 0.022, -0.085], [0.052, 0.066, 0.32]);
      k.box(black, [0, 0.058, -0.085], [0.044, 0.01, 0.31]);
      k.box(black, [0, -0.022, -0.18], [0.05, 0.036, 0.12]);
      for (let i = 0; i < 4; i++)
        k.box(dark, [0, -0.022, -0.14 - i * 0.026], [0.053, 0.026, 0.008]);
      k.tube(black, [0, 0.026, -0.245], 0.02, 0.022);
      k.tube(steel, [0, 0.026, -0.26], 0.011, 0.05);
      k.box(steel, [0, 0.07, -0.13], [0.018, 0.016, 0.02]);
      k.box(black, [0, -0.07, -0.01], [0.038, 0.12, 0.056]);
      k.box(steel, [0, -0.175, -0.01], [0.026, 0.12, 0.04]);
      k.box(black, [0, -0.236, -0.01], [0.031, 0.01, 0.046]);
      trigger(k, -0.07, -0.028);
      k.box(black, [0, -0.028, 0.075], [0.04, 0.03, 0.03]);
      for (const s of [-1, 1]) {
        k.box(steel, [s * 0.03, -0.012, 0.01], [0.005, 0.014, 0.17]);
        k.box(black, [s * 0.014, 0.078, -0.225], [0.006, 0.034, 0.018]);
        k.box(black, [s * 0.014, 0.078, 0.05], [0.006, 0.034, 0.018]);
      }
      k.box(black, [0, 0.078, -0.225], [0.004, 0.03, 0.005]);
      k.box(steel, [0.027, 0.03, -0.09], [0.002, 0.024, 0.06]);
    },
  },
  {
    // P90: smooth bullpup body with a clear magazine lying along the top.
    sight: 0.142,
    muzzle: -0.33,
    hand: [-0.055, -0.15],
    draw(k) {
      k.box(black, [0, 0.0, 0.1], [0.052, 0.1, 0.24]);
      k.box(black, [0, -0.028, 0.215], [0.05, 0.12, 0.03], 0.15);
      k.box(black, [0, 0.018, -0.1], [0.05, 0.062, 0.2]);
      k.box(dark, [0, 0.022, -0.21], [0.042, 0.046, 0.05], -0.35);
      k.box(black, [0, -0.06, -0.035], [0.036, 0.09, 0.036], 0.25);
      k.box(black, [0, -0.062, -0.145], [0.036, 0.08, 0.034], -0.3);
      k.box(black, [0, -0.102, -0.085], [0.034, 0.018, 0.13]);
      k.box(black, [0, -0.07, 0.05], [0.036, 0.075, 0.04], -0.5);
      k.box(0x8a7550, [0, 0.063, 0.03], [0.044, 0.026, 0.34]);
      for (let i = 0; i < 15; i++)
        k.box(0xd0a24c, [0, 0.063, 0.17 - i * 0.021], [0.046, 0.016, 0.008]);
      k.box(black, [0, 0.063, 0.185], [0.05, 0.034, 0.04]);
      k.tube(steel, [0, 0.022, -0.23], 0.01, 0.06);
      k.tube(black, [0, 0.022, -0.275], 0.014, 0.05);
      k.box(black, [0, 0.092, -0.09], [0.026, 0.04, 0.11]);
      k.tube(black, [0, 0.112, -0.03], 0.02, 0.12);
      k.tube(0xb5453f, [0, 0.112, -0.151], 0.016, 0.002);
      k.box(black, [0, 0.136, -0.14], [0.004, 0.014, 0.004]);
      for (const s of [-1, 1])
        k.box(black, [s * 0.009, 0.136, -0.04], [0.006, 0.014, 0.006]);
    },
  },
  {
    // AWM: green thumbhole stock, long heavy barrel, big scope and bipod.
    sight: 0.112,
    muzzle: -1.02,
    hand: [-0.04, -0.34],
    draw(k) {
      k.box(olive, [0, -0.012, -0.2], [0.054, 0.056, 0.46]);
      k.box(olive, [0, -0.02, 0.06], [0.05, 0.05, 0.12]);
      k.box(olive, [0, 0.012, 0.2], [0.046, 0.05, 0.18]);
      k.box(olive, [0, -0.085, 0.2], [0.044, 0.03, 0.18], -0.1);
      k.box(olive, [0, -0.04, 0.27], [0.046, 0.13, 0.05]);
      k.box(black, [0, -0.038, 0.303], [0.047, 0.14, 0.018]);
      k.box(olive, [0, -0.085, 0.035], [0.038, 0.11, 0.05], -0.25);
      k.box(olive, [0, 0.045, 0.19], [0.036, 0.022, 0.11]);
      k.tube(dark, [0, 0.032, 0.02], 0.022, 0.32);
      k.tube(black, [0, 0.032, -0.3], 0.017, 0.62, 0.013);
      k.box(black, [0, 0.032, -0.96], [0.036, 0.034, 0.08]);
      k.box(steel, [0, 0.032, -0.95], [0.038, 0.016, 0.012]);
      k.box(steel, [0, 0.032, -0.975], [0.038, 0.016, 0.012]);
      k.box(black, [0, -0.065, -0.16], [0.036, 0.07, 0.09]);
      trigger(k, -0.055, -0.042);
      k.box(steel, [0.04, 0.026, -0.03], [0.045, 0.01, 0.01]);
      k.tube(black, [0.066, 0.02, -0.018], 0.012, 0.024);
      scope(k, 0.092, 0.03, 0.34, 0.025);
      for (const s of [-1, 1])
        k.box(black, [s * 0.022, -0.05, -0.51], [0.01, 0.014, 0.19], 0.08);
    },
  },
  {
    // Kar98k: one-piece walnut stock, turned-down bolt, slim scope.
    sight: 0.1,
    muzzle: -0.9,
    hand: [-0.03, -0.36],
    draw(k) {
      k.box(walnut, [0, -0.006, -0.19], [0.046, 0.046, 0.44]);
      k.box(walnut, [0, 0.0, -0.52], [0.036, 0.036, 0.26]);
      k.box(walnut, [0, 0.028, -0.36], [0.032, 0.022, 0.24]);
      k.box(walnut, [0, -0.03, 0.055], [0.036, 0.046, 0.12], 0.3);
      k.box(walnut, [0, -0.066, 0.2], [0.04, 0.095, 0.2], 0.1);
      k.box(steel, [0, -0.074, 0.303], [0.041, 0.11, 0.01], 0.1);
      k.tube(steel, [0, 0.026, 0.05], 0.018, 0.26);
      k.tube(dark, [0, 0.022, -0.2], 0.0115, 0.68, 0.0095);
      for (const z of [-0.41, -0.6])
        k.box(steel, [0, 0.004, z], [0.041, 0.05, 0.02]);
      k.box(steel, [0, 0.042, -0.85], [0.006, 0.032, 0.02]);
      k.box(steel, [0, -0.034, -0.13], [0.024, 0.018, 0.1]);
      trigger(k, -0.035, -0.036);
      k.box(steel, [0.03, 0.014, 0.012], [0.03, 0.01, 0.01], 0, 0);
      k.box(steel, [0.045, -0.006, 0.012], [0.01, 0.042, 0.01]);
      k.tube(silver, [0.045, -0.028, 0.022], 0.011, 0.02);
      scope(k, 0.082, 0.0, 0.25, 0.017);
    },
  },
  {
    // SVD: skeleton stock, long thin barrel, short curved magazine.
    sight: 0.112,
    muzzle: -0.99,
    hand: [-0.03, -0.38],
    draw(k) {
      k.box(dark, [0, 0.004, -0.14], [0.044, 0.058, 0.3]);
      k.box(black, [0, 0.042, -0.12], [0.038, 0.024, 0.24]);
      k.box(wood, [0, 0.008, -0.41], [0.046, 0.056, 0.24]);
      for (let i = 0; i < 4; i++)
        k.box(black, [0, 0.026, -0.33 - i * 0.05], [0.048, 0.012, 0.028]);
      k.tube(steel, [0, 0.016, -0.53], 0.01, 0.38);
      k.tube(dark, [0, 0.04, -0.52], 0.009, 0.12);
      k.box(dark, [0, 0.032, -0.65], [0.018, 0.05, 0.03]);
      k.box(dark, [0, 0.045, -0.85], [0.008, 0.056, 0.014]);
      k.tube(black, [0, 0.016, -0.9], 0.015, 0.09, 0.013);
      mag(k, black, -0.024, -0.2, 3, [0.028, 0.034, 0.078], 0.13, 0.1);
      trigger(k, -0.06, -0.034);
      k.box(wood, [0, -0.076, 0.012], [0.034, 0.105, 0.042], -0.3);
      k.box(wood, [0, 0.002, 0.13], [0.036, 0.034, 0.22], 0.08);
      k.box(wood, [0, -0.1, 0.14], [0.034, 0.026, 0.22], -0.2);
      k.box(wood, [0, -0.045, 0.245], [0.038, 0.13, 0.035]);
      k.box(black, [0, -0.045, 0.268], [0.039, 0.14, 0.014]);
      k.box(wood, [0, 0.03, 0.14], [0.034, 0.022, 0.09]);
      k.box(steel, [0.03, 0.03, -0.12], [0.026, 0.01, 0.012]);
      k.box(black, [-0.024, 0.045, -0.08], [0.012, 0.06, 0.08]);
      scope(k, 0.092, 0.02, 0.25, 0.021);
    },
  },
];
const metal = () =>
  new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.22,
  });
/** Merged model for a gun id, with the player's arms when `arms` is set. */
export function armory() {
  const cache = new Map<number, T.BufferGeometry>(),
    material = metal();
  function model(id: number, arms = false) {
    const key = id + (arms ? 100 : 0);
    let g = cache.get(key);
    if (!g) {
      const k = builder(),
        { hand } = specs[id];
      specs[id].draw(k);
      if (arms) {
        const pistol = Math.floor(id / 3) === 1;
        k.box(glove, [0.008, -0.08, 0.02], [0.06, 0.075, 0.062], -0.25);
        k.box(sleeve, [0.045, -0.155, 0.17], [0.072, 0.078, 0.3], 0.45, 0.25);
        k.box(
          glove,
          [pistol ? -0.022 : -0.012, hand[0], hand[1]],
          [0.066, 0.055, 0.09],
          0.1,
        );
        k.box(
          sleeve,
          [-0.09, hand[0] - 0.09, hand[1] + 0.145],
          [0.066, 0.07, 0.34],
          0.5,
          -0.55,
        );
      }
      g = mergeGeometries(k.list)!;
      k.list.forEach((v) => v.dispose());
      cache.set(key, g);
    }
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = !arms;
    return mesh;
  }
  return {
    model,
    sight: (id: number) => specs[id].sight,
    muzzle: (id: number) => specs[id].muzzle,
    dispose() {
      cache.forEach((g) => g.dispose());
      material.dispose();
    },
  };
}
