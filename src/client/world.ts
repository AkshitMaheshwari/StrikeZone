import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Level } from "../shared/maps";
import { eye, held, type Player, type Vec } from "../shared/core";
import { armory } from "./guns";
import { get } from "./store";
export function world(
  canvas: HTMLCanvasElement,
  map: Level,
  conquest: boolean,
) {
  const r = new T.WebGLRenderer({
    canvas,
    antialias: get().quality !== "Low",
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(78, 1, 0.025, 180);
  const desert = map.name === "Dust Harbor",
    lab = map.name === "Outpost Zero";
  const sky = desert ? 0xffd9a6 : lab ? 0x47628f : 0x9fb4c2;
  scene.background = new T.Color(sky);
  scene.fog = new T.Fog(sky, 45, 135);
  scene.add(
    camera,
    new T.HemisphereLight(
      lab ? 0xbfd6ff : 0xfffaff,
      desert ? 0xc9a27a : 0x9aacc1,
      1.75,
    ),
  );
  const sun = new T.DirectionalLight(
    lab ? 0xa9c8ff : 0xffe0b2,
    desert ? 2.8 : lab ? 1.5 : 2.3,
  );
  sun.position.set(-25, 48, 14);
  scene.add(sun);
  Object.assign(sun.shadow.camera, {
    left: -56,
    right: 56,
    top: 56,
    bottom: -56,
    near: 0.1,
    far: 130,
  });
  sun.shadow.normalBias = 0.025;
  sun.castShadow = true;
  const geo = new T.BoxGeometry(),
    mat = new Map<number, T.MeshStandardMaterial>();
  function part(
    parent: T.Object3D,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    if (!mat.has(c))
      mat.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.72 }));
    const b = new T.Mesh(geo, mat.get(c));
    b.position.set(x, y, z);
    b.scale.set(w, h, d);
    parent.add(b);
    b.castShadow = b.receiveShadow = true;
    return b;
  }
  const steel = 0x334457,
    trim = lab ? 0x32e6ff : 0xff9929;
  const boxes: [number, number, number, number, number, number, number][] = [];
  const add = (...args: (typeof boxes)[number]) => boxes.push(args);
  const [hw, hd] = map.size;
  // Ground with a speckled texture so movement reads clearly.
  const speck = document.createElement("canvas");
  speck.width = speck.height = 256;
  const pen = speck.getContext("2d")!;
  pen.fillStyle = "#e4e4e4";
  pen.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 2600; j++) {
    const v = 195 + Math.random() * 60;
    pen.fillStyle = `rgb(${v},${v},${v})`;
    const a = Math.random() * (j % 40 ? 3 : 16);
    pen.fillRect(Math.random() * 256, Math.random() * 256, a, a * 0.7);
  }
  if (!desert && !lab) {
    pen.strokeStyle = "#a8a8a8";
    pen.strokeRect(0, 0, 256, 256);
  }
  const grit = new T.CanvasTexture(speck);
  grit.wrapS = grit.wrapT = T.RepeatWrapping;
  grit.repeat.set(26, 21);
  grit.colorSpace = T.SRGBColorSpace;
  const floor = new T.Mesh(
    new T.PlaneGeometry(210, 170),
    new T.MeshStandardMaterial({
      color: desert ? 0xe0bd88 : lab ? 0xdfeaf5 : 0x858e95,
      map: grit,
      roughness: 0.95,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  type Round = [number, number, number, number, number, number, number];
  // Colour, x, bottom, z, top radius, bottom radius, height.
  const rounds: Round[] = [];
  const glows: T.Mesh[] = [];
  function glow(
    color: number,
    geometry: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    opacity = 1,
  ) {
    const m = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
        side: T.DoubleSide,
      }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  const colors: Record<string, number> = {
    wall: desert ? 0xd99c60 : lab ? 0xc7d8e7 : 0x677e90,
    step: desert ? 0xc78d54 : 0x566170,
    blue: lab ? 0x396197 : 0x23638a,
    cargo: 0xbb4b2b,
    crate: desert ? 0xa76539 : 0xbc894b,
    roof: desert ? 0xc99b63 : steel,
    barrier: desert ? 0xb98d5c : lab ? 0x93a9bd : 0xa3a79f,
    house: 0xe6c08c,
    stone: 0xcdb28c,
    boat: 0x2f6f86,
    ice: 0xbfe3f7,
    flat: 0x4a4f55,
    mast: 0x5b6b7d,
    awning: 0xc2452f,
  };
  for (const b of map.boxes) {
    const { x, y, z, w, h, d, style } = b;
    // Collision only.
    if (!style) continue;
    if (style === "tank") {
      const r = w / 1.42,
        c = lab ? 0xd6e2ec : 0xc9c3b4;
      rounds.push([c, x, y, z, r, r, h]);
      rounds.push([
        lab ? 0x9fb9d0 : 0xa8a294,
        x,
        y + h,
        z,
        r * 0.55,
        r,
        r * 0.3,
      ]);
      for (const k of [0.16, 0.5, 0.84])
        rounds.push([
          k === 0.5 ? trim : steel,
          x,
          y + h * k,
          z,
          r * 1.02,
          r * 1.02,
          0.14,
        ]);
      continue;
    }
    if (style === "barrel") {
      const c = (x * 7 + z * 3) % 2 > 0 ? 0xb8402b : 0x2f6f9c;
      rounds.push([c, x, y, z, w / 2, w / 2, h]);
      for (const k of [0.05, 0.33, 0.64, 0.93])
        rounds.push([steel, x, y + h * k, z, w / 1.92, w / 1.92, 0.05]);
      continue;
    }
    if (style === "core") {
      rounds.push([steel, x, 0, z, 1.05, 1.25, 0.35]);
      rounds.push([steel, x, h - 0.5, z, 1.2, 0.95, 0.6]);
      for (let k = 0.9; k < h - 0.6; k += 0.85)
        rounds.push([0x8fa5ba, x, k, z, 0.86, 0.86, 0.16]);
      glow(0x4df0ff, new T.CylinderGeometry(0.72, 0.72, h, 18), x, h / 2, z);
      glows.push(
        glow(
          0x4df0ff,
          new T.CylinderGeometry(1.05, 1.05, h - 1, 18, 1, true),
          x,
          h / 2,
          z,
          0.16,
        ),
      );
      continue;
    }
    if (style === "palm") {
      for (let k = 0; k < 5; k++)
        rounds.push([k % 2 ? 0x8d6239 : 0x9c7044, x, k, z, 0.2, 0.25, 1]);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + x;
        for (const [r, drop, len] of [
          [0.75, 0.05, 1.6],
          [1.95, -0.45, 1.3],
        ]) {
          const leaf = part(
            scene,
            k % 2 ? 0x5d8a3a : 0x6f9a42,
            0,
            0,
            0,
            0.42,
            0.05,
            len,
          );
          leaf.position.set(
            x + Math.sin(a) * r,
            5.05 + drop,
            z + Math.cos(a) * r,
          );
          leaf.rotation.set(r > 1 ? 0.62 : 0.1, a, 0, "YXZ");
        }
      }
      continue;
    }
    if (style === "awning") {
      const n = 6;
      for (let k = 0; k < n; k++)
        add(
          k % 2 ? 0xf1e2c4 : colors.awning,
          x + ((k + 0.5) / n - 0.5) * w,
          y + h / 2,
          z,
          w / n,
          h,
          d,
        );
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          add(
            0x77502f,
            x + i * (w / 2 - 0.1),
            y / 2,
            z + j * (d / 2 - 0.1),
            0.08,
            y,
            0.08,
          );
      continue;
    }
    if (style === "boat") {
      add(colors.boat, x, y + h / 2, z, w, h, d);
      add(0xf0e6d2, x, y + h - 0.08, z, w + 0.16, 0.16, d + 0.16);
      add(0xa8492e, x, 0.18, z, w + 0.04, 0.36, d + 0.04);
      add(0x8d6239, x, y + h + 1.7, z, 0.16, 3.4, 0.16);
      add(0xeadfc8, x + 1.1, y + h + 1.9, z, 2, 2.2, 0.04);
      continue;
    }
    if (style === "stone") {
      add(colors.stone, x, h / 2, z, w, h, d);
      if (h < 1) add(0x3fb0c4, x, h, z, w - 0.7, 0.03, d - 0.7);
      else
        for (const [k, r] of [
          [0.7, 0.35],
          [2.1, 0.2],
          [h, 0.35],
        ])
          add(0xe9d3ab, x, k, z, w + r, 0.22, d + r);
      continue;
    }
    if (style === "ice") {
      add(0xbfe3f7, x, h / 2, z, w, h, d);
      add(0xf2faff, x, h - 0.06, z, w + 0.1, 0.16, d + 0.1);
      const shard = part(
        scene,
        0x9fd0ee,
        x,
        h * 0.5,
        z,
        w * 0.66,
        h * 1.25,
        d * 0.66,
      );
      shard.rotation.set(0.12, 0.6, 0.12);
      continue;
    }
    if (style === "mast") {
      add(colors.mast, x, h / 2, z, 0.3, h, 0.3);
      for (let k = 1; k < h; k += 1.5) add(steel, x, k, z, 0.9, 0.08, 0.08);
      glow(0xff4a3a, new T.SphereGeometry(0.17, 10, 8), x, h + 0.15, z);
      continue;
    }
    if (style === "flat") {
      add(colors.flat, x, 0.75, z, w, 0.5, d);
      add(0x7a5a3a, x, h - 0.1, z, w, 0.2, d);
      for (const i of [-0.36, -0.22, 0.22, 0.36])
        add(0x22272c, x + i * w, 0.3, z, 0.7, 0.6, d * 0.8);
      continue;
    }
    if (style === "house") {
      add(colors.house, x, h / 2, z, w, h, d);
      add(0xcf9d63, x, h - 0.15, z, w + 0.24, 0.3, d + 0.24);
      add(0xb98654, x, 0.2, z, w + 0.1, 0.4, d + 0.1);
      // Shuttered windows and roof beams.
      for (const i of [-1, 1]) {
        for (let k = -w / 2 + 1.4; k < w / 2 - 0.6; k += 2.2)
          for (const y of h > 3.5 ? [1.7, 3.6] : [1.6]) {
            add(0x3c2f27, x + k, y, z + (i * d) / 2, 0.8, 1, 0.08);
            add(
              0x2f7f86,
              x + k + 0.55,
              y,
              z + i * (d / 2 + 0.03),
              0.3,
              1.05,
              0.06,
            );
          }
        for (let k = -d / 2 + 1; k < d / 2; k += 1.3)
          add(
            0x77502f,
            x + i * (w / 2 + 0.15),
            h - 0.7,
            z + k,
            0.4,
            0.16,
            0.16,
          );
      }
      continue;
    }
    if (style === "barrier") {
      add(colors.barrier, x, y + h / 2, z, w, h, d);
      if (lab) add(trim, x, y + h - 0.1, z, w + 0.03, 0.07, d + 0.03);
      else if (desert)
        add(0x8f6a40, x, y + h - 0.04, z, w + 0.12, 0.1, d + 0.12);
      else {
        const along = Math.max(w, d);
        for (let k = -along / 2 + 0.3; k < along / 2; k += 0.9)
          add(
            0xf0a52a,
            x + (w > d ? k : 0),
            y + h * 0.72,
            z + (w > d ? 0 : k),
            w > d ? 0.45 : w + 0.02,
            0.22,
            w > d ? d + 0.02 : 0.45,
          );
      }
      continue;
    }
    add(colors[style], x, y + h / 2, z, w, h, d);
    if (style === "step" || style === "roof") continue;
    const long = w > d,
      len = long ? w : d;
    add(
      style === "wall" ? steel : 0x424951,
      x,
      y + h - 0.055,
      z,
      w + 0.06,
      0.12,
      d + 0.06,
    );
    if (style === "wall") {
      add(
        desert ? 0xf5d3a3 : trim,
        x,
        y + h * 0.72,
        z,
        w + 0.02,
        0.12,
        d + 0.02,
      );
      for (let i = -len / 2 + 0.1; i < len / 2; i += 4)
        add(
          desert ? 0xbd804e : steel,
          x + (long ? i : 0),
          y + h / 2,
          z + (long ? 0 : i),
          long ? 0.2 : w + 0.09,
          h,
          long ? d + 0.09 : 0.2,
        );
    } else {
      for (
        let i = -len / 2 + 0.1;
        i < len / 2;
        i += style === "crate" ? len - 0.2 : 0.48
      )
        add(
          style === "crate" ? 0x634936 : colors[style],
          x + (long ? i : 0),
          y + h / 2,
          z + (long ? 0 : i),
          long ? 0.13 : w + 0.08,
          h,
          long ? d + 0.08 : 0.13,
        );
      for (const sign of [-1, 1])
        add(
          style === "crate" ? 0x5b4835 : steel,
          x + sign * (w / 2 - 0.12),
          y + h / 2,
          z,
          0.16,
          h,
          d + 0.11,
        );
      add(0xeadab1, x, y + h * 0.72, z, w + 0.14, 0.23, 0.5);
    }
  }
  if (!lab && !desert) {
    // Rails under the trains, lane paint and the travelling crane.
    for (const s of [-1, 1]) {
      for (const k of [-0.75, 0.75])
        add(0x4c5358, 0, 0.05, s * 7.5 + k, hw * 2, 0.09, 0.1);
      for (let x = -hw + 0.6; x < hw; x += 1.3)
        add(0x54402f, x, 0.015, s * 7.5, 0.3, 0.03, 2.3);
      for (let x = -hw + 2; x < hw; x += 5)
        add(0xe8b84a, x, 0.008, s * 4.6, 2.6, 0.012, 0.1);
      for (const x of [-15, 15]) add(0xb86327, x, 7, s * 34, 0.9, 14, 0.9);
      add(0xe5842e, 0, 14, s * 34, 42, 1.4, 1.2);
      for (const x of [-15, 15]) add(0xe5842e, x, 14.6, 0, 1, 1, 69);
    }
    add(0x3a4249, 6, 14.9, 0, 45, 0.9, 1.6);
    add(0xe8b84a, 3, 13.7, 0, 2.6, 1.6, 2.2);
    add(steel, 3, 11.2, 0, 0.09, 4, 0.09);
  }
  if (lab)
    for (const s of [-1, 1])
      for (const z of [-9, 9]) {
        add(0x1fb8d6, s * 20, 0.008, z * 1.35, 30, 0.012, 0.09);
        add(0xb9ccdd, s * 20, 0.004, z * 1.35, 30, 0.008, 0.7);
      }
  for (let j = 0; j < 44; j++) {
    const a = j * 2.4,
      x = 70 * Math.sin(a),
      z = 58 * Math.cos(a),
      h = 8 + (j % 7) * 1.7;
    if (desert) {
      // Sea with sailing boats to the north, dunes and houses elsewhere.
      if (z < -20) {
        if (j % 3 === 0) {
          add(0x7a4b2c, x, 0.9, z, 7, 1.6, 2.6);
          add(0x6b4a31, x, 5, z, 0.2, 8, 0.2);
          add(0xf6ead2, x + 1.3, 5.4, z, 2.6, 5, 0.06);
        }
        continue;
      }
      add(j % 2 ? 0xdcae78 : 0xc99671, x, h / 3, z, 9, h / 1.5, 9);
      add(0xb98654, x, h / 1.5, z, 9.3, 0.4, 9.3);
      continue;
    }
    if (lab) {
      // Ice peaks.
      rounds.push([0x8fb2d6, x, -0.5, z, 0.6, 8 + (j % 4), h * 1.5]);
      rounds.push([0xf4fbff, x, h * 0.85, z, 0.55, 3.4, h * 0.66]);
      continue;
    }
    add(0x526a80, x, h / 2, z, 8, h, 9);
    for (let k = 7; k < h; k += 2.5) add(0x354e68, x, k, z, 8.1, 0.8, 9.1);
    if (j % 4 === 0) {
      add(steel, x, h + 3, z, 0.3, 7, 0.3);
      add(trim, x, h + 6.5, z, 0.4, 0.5, 0.4);
    }
  }
  if (desert)
    glow(0x2f9db5, new T.PlaneGeometry(210, 60), 0, 0.03, -65).rotation.x =
      -Math.PI / 2;
  // Curtains of light over the ice.
  if (lab)
    for (const [j, c] of [0x4dffb8, 0x59c7ff, 0x8d7bff].entries()) {
      const m = glow(
        c,
        new T.PlaneGeometry(130, 15),
        j * 24 - 24,
        38 + j * 4,
        -78 - j * 7,
        0.2,
      );
      m.material = new T.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
        side: T.DoubleSide,
      });
      m.rotation.z = j * 0.12 - 0.12;
    }
  for (const [x, z] of map.pads) {
    rounds.push([0x2b333c, x, 0, z, 0.95, 1.1, 0.07]);
    const ring = glow(trim, new T.RingGeometry(0.55, 0.8, 28), x, 0.09, z);
    ring.rotation.x = -Math.PI / 2;
    glows.push(
      glow(
        trim,
        new T.CylinderGeometry(0.75, 0.75, 1.5, 20, 1, true),
        x,
        0.8,
        z,
        0.18,
      ),
    );
  }
  const kits = map.pickups.map(({ pos: [x, z], kind }) => {
    const g = new T.Group();
    scene.add(g);
    g.position.set(x, 0.75, z);
    if (kind === "med") {
      part(g, 0xf2f4f5, 0, 0, 0, 0.56, 0.4, 0.26);
      part(g, 0xd8342c, 0, 0, 0, 0.1, 0.27, 0.28);
      part(g, 0xd8342c, 0, 0, 0, 0.29, 0.09, 0.28);
      part(g, 0x9aa3ab, 0, 0.24, 0, 0.2, 0.07, 0.06);
    } else {
      part(g, 0x55613c, 0, 0, 0, 0.6, 0.34, 0.32);
      part(g, 0x3f482d, 0, 0.19, 0, 0.63, 0.07, 0.35);
      for (const i of [-0.17, 0, 0.17])
        part(g, 0xe2b13c, i, 0, 0, 0.06, 0.2, 0.34);
    }
    return g;
  });
  // Tapered pieces need their own geometry, so rounds are merged by colour.
  {
    const list = rounds.map(([c, x, y, z, top, bottom, h]) => {
      const g = new T.CylinderGeometry(top, bottom, h, 18).translate(
          x,
          y + h / 2,
          z,
        ),
        color = new T.Color(c),
        a = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) color.toArray(a, i);
      g.setAttribute("color", new T.BufferAttribute(a, 3));
      return g;
    });
    if (list.length) {
      const m = new T.Mesh(
        mergeGeometries(list)!,
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
      );
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      list.forEach((g) => g.dispose());
    }
  }
  // Snow or drifting dust that follows the camera.
  const flakes = lab ? 900 : desert ? 160 : 0,
    air = new T.Points(
      new T.BufferGeometry(),
      new T.PointsMaterial({
        color: lab ? 0xffffff : 0xfff0d0,
        size: lab ? 0.09 : 0.05,
        transparent: true,
        opacity: 0.8,
      }),
    ),
    drift = new Float32Array(flakes * 3).map(() => Math.random() * 40);
  air.geometry.setAttribute("position", new T.BufferAttribute(drift, 3));
  air.frustumCulled = false;
  if (flakes) scene.add(air);
  const inst = new T.InstancedMesh(
    geo,
    new T.MeshStandardMaterial(),
    boxes.length,
  );
  boxes.forEach(([c, x, y, z, w, h, d], i) => {
    inst.setMatrixAt(
      i,
      new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
    );
    inst.setColorAt(i, new T.Color(c));
  });
  inst.castShadow = inst.receiveShadow = true;
  scene.add(inst);
  const rings = conquest
    ? map.zones.map(([x, z]) => {
        const circle = new T.Mesh(
          new T.RingGeometry(3.28, 3.5, 48),
          new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
        );
        circle.rotation.x = -Math.PI / 2;
        circle.position.set(x, 0.02, z);
        scene.add(circle);
        return circle;
      })
    : [];
  const gun = new T.Group();
  camera.add(gun);
  const black = 0x131c27,
    arms = armory();
  let shown = -1,
    model: T.Object3D | undefined;
  const burst = new T.Mesh(
    new T.OctahedronGeometry(0.095),
    new T.MeshBasicMaterial({ color: 0xffc052 }),
  );
  gun.add(burst);
  const people = new Map<string, ReturnType<typeof actor>>();
  let badge: T.Object3D | undefined,
    disposed = false;
  new GLTFLoader().load("/visor.gltf", (g) => {
    if (!disposed) badge = g.scene;
  });
  function actor(p: Player) {
    const g = new T.Group(),
      color = p.team === 1 ? 0x1eabff : 0xff5a28;
    scene.add(g);
    part(g, steel, 0, 1.05, 0, 0.54, 0.69, 0.35);
    part(g, color, 0, 1.22, 0, 0.565, 0.16, 0.38);
    part(g, black, 0, 1.59, 0, 0.405, 0.39, 0.39);
    part(g, trim, 0, 1.62, -0.19, 0.38, 0.115, 0.055);
    part(g, color, 0, 1.785, 0, 0.45, 0.09, 0.45);
    const rifle = new T.Group();
    rifle.position.set(0.17, 1.24, -0.3);
    g.add(rifle);
    const mixer = new T.AnimationMixer(g);
    for (const s of [-1, 1]) {
      part(g, color, s * 0.34, 1.21, -0.115, 0.15, 0.22, 0.45);
      const leg = new T.Group();
      g.add(leg);
      leg.name = s > 0 ? "right" : "left";
      leg.position.set(s * 0.147, 0.76, 0);
      part(leg, black, 0, -0.38, 0, 0.225, 0.76, 0.25);
      const track = new T.NumberKeyframeTrack(
        leg.name + ".rotation[x]",
        [0, 0.25, 0.5],
        [s * 0.54, -s * 0.54, s * 0.54],
      );
      mixer.clipAction(new T.AnimationClip(leg.name, 0.5, [track])).play();
    }
    const shield = new T.Mesh(
      new T.SphereGeometry(1.1, 10, 8),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.1,
        wireframe: true,
      }),
    );
    shield.position.y = 1;
    g.add(shield);
    return { g, mixer, shield, rifle, gun: -1 };
  }
  const particles = Array.from({ length: 32 }, () => {
    const mesh = part(scene, trim, 0, 0, 0, 0.045, 0.045, 0.045);
    mesh.visible = false;
    return { mesh, v: new T.Vector3(), time: 0 };
  });
  let cursor = 0,
    flash = 0,
    kick = 0,
    quality = "",
    width = 0,
    height = 0,
    auto = 1;
  function impact(pos: Vec) {
    for (let i = 0; i < (get().quality === "Low" ? 1 : 5); i++) {
      const item = particles[cursor++ % particles.length];
      item.mesh.position.set(...pos);
      item.v
        .set(Math.random() - 0.5, Math.random(), Math.random() - 0.5)
        .multiplyScalar(3);
      item.time = 0.24;
      item.mesh.visible = true;
    }
  }
  function resize() {
    const p = get(),
      q = p.quality === "Auto" ? ["Low", "Medium", "High"][auto] : p.quality;
    if (
      width === innerWidth &&
      height === innerHeight &&
      quality === q + p.resolution
    )
      return;
    quality = q + p.resolution;
    width = innerWidth;
    height = innerHeight;
    r.setPixelRatio(
      (Math.min(
        devicePixelRatio,
        q === "High" ? 1.75 : q === "Medium" ? 1 : 0.72,
      ) *
        p.resolution) /
        100,
    );
    r.setSize(width, height, false);
    camera.aspect = width / height;
    r.shadowMap.enabled = q !== "Low";
    r.shadowMap.type = T.PCFShadowMap;
    sun.shadow.mapSize.setScalar(q === "High" ? 2048 : 1024);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const project = new T.Vector3();
  return {
    camera,
    impact,
    adapt(fps: number) {
      if (fps < 42) auto = 0;
      else if (fps > 75) auto = 2;
    },
    fire() {
      flash = 0.055;
      kick = 1;
    },
    draw(
      p: Player,
      others: Player[],
      delta: number,
      t: number,
      owners: number[],
      stock: number[],
    ) {
      resize();
      const prefs = get();
      for (const a of people.values()) a.g.visible = false;
      for (const q of others) {
        let a = people.get(q.id);
        if (!a) {
          a = actor(q);
          people.set(q.id, a);
        }
        a.g.visible = !!q.hp;
        a.g.position.set(q.x, q.y, q.z);
        a.g.rotation.y = q.yaw;
        a.g.scale.y = q.crouch ? 0.68 : 1;
        a.shield.visible = q.protect > 0;
        if (badge && !a.g.getObjectByName("badge")) {
          const b = badge.clone();
          b.name = "badge";
          b.position.set(0, 1.05, 0.19);
          a.g.add(b);
        }
        const carried = q.loadout[q.gun];
        if (a.gun !== carried) {
          a.gun = carried;
          a.rifle.clear();
          a.rifle.add(arms.model(carried));
        }
        a.rifle.rotation.x = q.reload ? -0.72 : q.pitch;
        const speed = Math.hypot(q.vx, q.vz);
        if (speed > 0.1) a.mixer.update(delta * speed * 0.18);
        else a.mixer.setTime(0.125);
      }
      kits.forEach((k, j) => {
        k.visible = !stock[j];
        k.rotation.y = t * 0.0015;
        k.position.y = 0.75 + Math.sin(t * 0.003 + j) * 0.09;
      });
      glows.forEach((g, j) => {
        (g.material as T.MeshBasicMaterial).opacity =
          0.17 + Math.sin(t * 0.004 + j) * 0.08;
      });
      if (flakes) {
        const pos = air.geometry.attributes.position as T.BufferAttribute,
          cam = [camera.position.x, camera.position.y, camera.position.z];
        for (let j = 0; j < drift.length; j += 3) {
          drift[j] += delta * (lab ? 1.4 : 2.2);
          drift[j + 1] -= delta * (lab ? 2.6 : 0.15);
          // Wrap into a 40 m cube around the player.
          for (let k = 0; k < 3; k++)
            drift[j + k] -= Math.round((drift[j + k] - cam[k]) / 40) * 40;
        }
        pos.needsUpdate = true;
      }
      rings.forEach((m, i) =>
        m.material.color.set([0xffffff, 0x26abff, 0xff5421][owners[i] || 0]),
      );
      for (const a of particles)
        if (a.mesh.visible) {
          a.v.y -= delta * 10;
          a.mesh.position.addScaledVector(a.v, delta);
          a.time -= delta;
          if (a.time < 0) a.mesh.visible = false;
        }
      const walk = p.ground ? Math.min(1, Math.hypot(p.vx, p.vz) / 5) : 0;
      const bob = prefs.bob ? Math.sin(t * 0.013) * walk : 0;
      camera.position.set(
        p.x,
        p.y + eye(p) + bob * 0.023 + (prefs.shake ? kick * 0.012 : 0),
        p.z,
      );
      camera.fov = prefs.fov * (1 - p.aim * held(p).zoom);
      camera.updateProjectionMatrix();
      const id = p.loadout[p.gun];
      if (shown !== id) {
        shown = id;
        if (model) gun.remove(model);
        model = arms.model(id, true);
        model.scale.setScalar(1.18);
        gun.add(model);
      }
      const reload = Math.sin(Math.min(1, p.reload / 1.2) * Math.PI * 0.85);
      gun.position.set(
        0.17 * (1 - p.aim) + bob * 0.007 * (1 - p.aim * 0.8),
        // Aiming brings the sight line to the centre of the screen.
        -0.165 * (1 - p.aim) -
          arms.sight(id) * 1.18 * p.aim +
          Math.abs(bob) * 0.009 * (1 - p.aim * 0.8) -
          reload * 0.2,
        -0.36 + kick * 0.05,
      );
      gun.rotation.set(
        kick * 0.055 * (1 - p.aim * 0.7) - reload * 0.35,
        0.055 * (1 - p.aim),
        reload * 0.8,
      );
      gun.visible = p.hp > 0 && !(held(p).scope && p.aim > 0.85);
      burst.position.set(0, 0.02, arms.muzzle(id) * 1.18);
      burst.visible = flash > 0 && !held(p).quiet;
      flash -= delta;
      kick *= Math.exp(-delta * 17);
      r.render(scene, camera);
    },
    project(x: number, y: number, z: number) {
      project.set(x, y, z).project(camera);
      return project.z > 1 || project.z < 0
        ? null
        : [(project.x + 1) * 50, (1 - project.y) * 50];
    },
    dispose() {
      disposed = true;
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
      arms.dispose();
      grit.dispose();
      air.geometry.dispose();
      air.material.dispose();
      sun.shadow.dispose();
      r.dispose();
    },
  };
}
