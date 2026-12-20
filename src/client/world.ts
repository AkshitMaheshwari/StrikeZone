import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Level } from "../shared/maps";
import { eye, type Player, type Vec } from "../shared/core";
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
  const sky = desert ? 0xffdbac : lab ? 0xafcced : 0xabcde5;
  scene.background = new T.Color(sky);
  scene.fog = new T.Fog(sky, 33, 100);
  scene.add(camera, new T.HemisphereLight(0xfffaff, 0x9aacc1, 1.75));
  const sun = new T.DirectionalLight(0xffe0b2, 2.3);
  sun.position.set(-25, 38, 14);
  scene.add(sun);
  Object.assign(sun.shadow.camera, {
    left: -42,
    right: 42,
    top: 42,
    bottom: -42,
    near: 0.1,
    far: 115,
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
  add(desert ? 0xd5b27f : lab ? 0x718599 : 0x79828a, 0, -0.15, 0, 82, 0.3, 64);
  const colors: Record<string, number> = {
    wall: desert ? 0xd99c60 : lab ? 0xc7d8e7 : 0x677e90,
    step: desert ? 0xc78d54 : 0x566170,
    blue: lab ? 0x396197 : 0x23638a,
    cargo: 0xbb4b2b,
    crate: desert ? 0xa76539 : 0xbc894b,
    roof: desert ? 0xffd498 : steel,
  };
  for (const b of map.boxes) {
    const { x, y, z, w, h, d, style } = b;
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
  for (let j = -30; j <= 30; j += 5)
    for (const s of [-1, 1]) {
      add(desert ? 0xe5ba82 : 0xffcd6b, j, 0.005, s * 8, 3, 0.009, 0.09);
      if (!desert) add(0x54616d, j, 0.002, 0, 0.035, 0.004, 48);
    }
  for (let j = 0; j < 44; j++) {
    const a = j * 2.4,
      x = 54 * Math.sin(a),
      z = 48 * Math.cos(a),
      h = 8 + (j % 7) * 1.7;
    add(desert ? 0xc99671 : lab ? 0x7694b7 : 0x526a80, x, h / 2, z, 8, h, 9);
    if (!desert)
      for (let k = 7; k < h; k += 2.5) add(0x354e68, x, k, z, 8.1, 0.8, 9.1);
    if (j % 4 === 0) {
      add(steel, x, h + 3, z, 0.3, 7, 0.3);
      add(trim, x, h + 6.5, z, 0.4, 0.5, 0.4);
    }
  }
  if (!lab && !desert)
    for (const s of [-1, 1]) {
      for (const x of [-14, 14]) add(0xb86327, x, 6, s * 26, 0.8, 12, 0.9);
      add(0xe5842e, 0, 12, s * 26, 36, 1.3, 1.1);
      for (let i = -17; i < 18; i += 2)
        add(steel, i, 12, s * 26, 0.2, 1.34, 1.15);
    }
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
    metal = 0x364351;
  const models = [0, 1, 2, 3].map((n) => {
    const g = new T.Group();
    gun.add(g);
    const l = [0.6, 0.24, 0.43, 0.84][n],
      accent = [0xff7323, 0xcbd8dc, 0x23c6bd, 0xaf985b][n];
    part(g, metal, 0, 0, -l / 2, 0.112, 0.125, l);
    part(g, black, 0, -0.055, -l * 0.4, 0.115, 0.08, l * 0.68);
    part(g, black, 0, 0.07, -l * 0.48, 0.084, 0.02, l * 0.95);
    part(g, black, 0, 0, -l - 0.075, 0.055, 0.055, 0.21);
    part(g, accent, 0, 0.002, -l - 0.14, 0.062, 0.062, 0.022);
    part(g, black, 0, -0.14, -0.054, 0.075, 0.19, 0.09).rotation.x = -0.17;
    part(g, accent, 0, 0.014, -0.045, 0.117, 0.04, 0.052);
    if (n !== 1) {
      part(g, black, 0, -0.168, -l * 0.46, 0.081, 0.2, 0.12).rotation.x = 0.18;
      part(g, metal, 0, 0.1, -0.19, 0.075, 0.07, 0.11);
      for (const s of [-1, 1])
        part(g, black, 0.048 * s, 0.153, -0.19, 0.015, 0.085, 0.055);
      part(g, black, 0, 0.193, -0.19, 0.105, 0.014, 0.055);
      for (let k = 0; k < 8; k++)
        part(g, black, 0, 0, -l + k * l * 0.055, 0.12, 0.14, 0.018);
      part(g, 0x302f30, -0.06, -0.102, -l * 0.78, 0.13, 0.115, 0.17);
      part(
        g,
        0x344456,
        -0.17,
        -0.21,
        -l * 0.52,
        0.135,
        0.14,
        l * 0.66,
      ).rotation.set(-0.52, 0.63, 0);
    } else part(g, black, 0, 0.08, -0.21, 0.018, 0.024, 0.018);
    if (n === 3) part(g, black, 0, 0.156, -0.24, 0.14, 0.13, 0.38);
    return g;
  });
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
    const rifle = part(g, black, 0.18, 1.22, -0.45, 0.12, 0.14, 0.77);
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
    return { g, mixer, shield, rifle };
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
        a.rifle.scale.z = [0.77, 0.37, 0.57, 1.04][q.gun];
        a.rifle.rotation.x = q.reload ? -0.72 : q.pitch;
        const speed = Math.hypot(q.vx, q.vz);
        if (speed > 0.1) a.mixer.update(delta * speed * 0.18);
        else a.mixer.setTime(0.125);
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
      camera.fov = prefs.fov * (1 - p.aim * (p.gun === 3 ? 0.68 : 0.19));
      camera.updateProjectionMatrix();
      models.forEach((m, n) => (m.visible = p.gun === n));
      const reload = Math.sin(Math.min(1, p.reload / 1.2) * Math.PI * 0.85);
      gun.position.set(
        0.225 * (1 - p.aim) + bob * 0.007,
        -0.21 + 0.035 * p.aim + Math.abs(bob) * 0.009 - reload * 0.2,
        -0.39 + kick * 0.05,
      );
      gun.rotation.set(
        kick * 0.055 - reload * 0.35,
        0.055 * (1 - p.aim),
        reload * 0.8,
      );
      gun.visible = p.hp > 0 && !(p.gun === 3 && p.aim > 0.85);
      burst.position.set(0, 0, -[0.82, 0.45, 0.64, 1.05][p.gun]);
      burst.visible = flash > 0;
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
      sun.shadow.dispose();
      r.dispose();
    },
  };
}
