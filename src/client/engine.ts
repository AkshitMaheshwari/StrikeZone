import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import {
  dt,
  neutral,
  guns,
  held as weaponOf,
  eye,
  type Player,
  type Input,
} from "../shared/core";
import type { Frame, Rules } from "../shared/match";
import { doorNear, type Level } from "../shared/maps";
import { get } from "./store";
import { sound, shot } from "./audio";
import { world } from "./world";
export interface Session {
  id: string;
  map: Level;
  rules: Rules;
  practice: boolean;
  // Present when a practice match is played against bots.
  bots?: object;
  advance: (i: Input) => void;
  // `alpha` is how far the clock is into the next step, from 0 to 1.
  read: (alpha: number) => Frame;
}
export type HUD = {
  me: Player;
  frame: Frame;
  fps: number;
  tab: boolean;
  hit: string;
  feed: string[];
  hurt: boolean;
  hint: string;
  markers: { x: number; y: number; label: string; team: number }[];
};
export function run(
  canvas: HTMLCanvasElement,
  s: Session,
  show: (h: HUD) => void,
  pause: (v: boolean) => void,
) {
  const range = s.practice && !s.bots;
  const w = world(canvas, s.map, s.rules.mode === "Conquest");
  const controls = new PointerLockControls(w.camera, canvas);
  const keys = new Set<string>();
  let fire = false,
    click = false,
    aim = false,
    gun = 0,
    seq = 0,
    tab = false,
    zoomed = 0.8,
    shelling = 0,
    crouched = false,
    life = -1;
  let last = performance.now(),
    time = last,
    count = 0,
    fps = 0,
    raf = 0,
    acc = 0,
    ui = 0,
    ground = true,
    step = 0,
    hp = 100,
    hurt = 0,
    hit = "",
    until = 0;
  let feed: { text: string; end: number }[] = [];
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  function reset() {
    keys.clear();
    fire = click = aim = tab = false;
  }
  const touch = matchMedia("(pointer:coarse)").matches;
  let active = touch;
  controls.addEventListener("unlock", () => {
    active = false;
    reset();
    pause(true);
  });
  controls.addEventListener("lock", () => {
    active = true;
    pause(false);
  });
  document.addEventListener("pointerlockerror", () => pause(true), opts);
  window.addEventListener("blur", reset, opts);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), opts);
  canvas.addEventListener(
    "mousedown",
    (e) => {
      if (!active) return;
      if (e.button === 0) click = fire = true;
      if (e.button === 2) aim = true;
    },
    opts,
  );
  window.addEventListener(
    "mouseup",
    (e) => {
      if (e.button === 0) fire = false;
      if (e.button === 2) aim = false;
    },
    opts,
  );
  const held = (k: keyof ReturnType<typeof get>["keys"]) =>
    keys.has(get().keys[k]);
  window.addEventListener(
    "keydown",
    (e) => {
      if (!active) return;
      if (e.code === "Escape") {
        controls.unlock();
        reset();
        active = false;
        pause(true);
        return;
      }
      keys.add(e.code);
      // One press crouches, the next stands up again.
      if (
        !e.repeat &&
        (e.code === get().keys.Crouch || e.code === "ControlLeft")
      )
        crouched = !crouched;
      tab = held("Scores");
      if (tab || e.code === "Space" || e.ctrlKey) e.preventDefault();
      (["Rifle", "Pistol", "SMG", "Sniper"] as const).forEach((k, j) => {
        if (held(k)) gun = j;
      });
    },
    opts,
  );
  window.addEventListener(
    "keyup",
    (e) => {
      keys.delete(e.code);
      tab = held("Scores");
    },
    opts,
  );
  function resume() {
    if (touch) {
      active = true;
      pause(false);
    } else controls.lock();
  }
  canvas.addEventListener(
    "click",
    () => {
      if (!active) resume();
    },
    opts,
  );
  let dx = 0,
    dz = 0;
  const touches = new Map<number, { x: number; y: number; walk: boolean }>();
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (touch)
        touches.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          walk: e.clientX < innerWidth * 0.4,
        });
    },
    opts,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const a = touches.get(e.pointerId);
      if (!a || !active) return;
      if (a.walk) {
        dx = Math.max(-1, Math.min(1, (e.clientX - a.x) / 45));
        dz = Math.max(-1, Math.min(1, (e.clientY - a.y) / 45));
      } else {
        w.camera.rotation.y -= (e.clientX - a.x) * 0.005;
        w.camera.rotation.x = Math.max(
          -1.55,
          Math.min(1.55, w.camera.rotation.x - (e.clientY - a.y) * 0.005),
        );
        a.x = e.clientX;
        a.y = e.clientY;
      }
    },
    opts,
  );
  const release = (e: PointerEvent) => {
    if (touches.get(e.pointerId)?.walk) dx = dz = 0;
    touches.delete(e.pointerId);
  };
  window.addEventListener("pointerup", release, opts);
  window.addEventListener("pointercancel", release, opts);
  function hint(p: Player) {
    const j = p.hp ? doorNear(s.map, p) : -1;
    if (j < 0) return "";
    const key = get().keys.Use.replace(/^Key|^Digit/, "");
    return (
      (touch ? "Use" : key) +
      " • " +
      (s.map.live[j] ? "Open door" : "Close door")
    );
  }
  function loop(t: number) {
    raf = requestAnimationFrame(loop);
    if (t - last < 1000 / get().fps - 0.6) return;
    const delta = Math.min(0.15, (t - last) / 1000);
    last = t;
    count++;
    if (t - time >= 1000) {
      fps = Math.round((count * 1000) / (t - time));
      time = t;
      count = 0;
      if (get().fps >= 60) w.adapt(fps);
    }
    controls.pointerSpeed = get().sensitivity * (aim ? zoomed : 1);
    if (active || !s.practice) acc += delta;
    while (acc >= dt) {
      acc -= dt;
      const i = {
        ...neutral,
        seq: ++seq,
        yaw: w.camera.rotation.y,
        pitch: w.camera.rotation.x,
        gun,
        x: active ? dx || Number(held("Right")) - Number(held("Left")) : 0,
        z: active ? dz || Number(held("Back")) - Number(held("Forward")) : 0,
        crouch: crouched,
        sprint: held("Sprint"),
        jump: held("Jump"),
        reload: held("Reload"),
        use: held("Use"),
        aim,
        fire: fire || click,
      };
      s.advance(i);
      click = false;
    }
    const f = s.read(Math.min(1, acc / dt)),
      p = f.players.find((p) => p.id === s.id);
    if (!p) return;
    zoomed = 1 - weaponOf(p).zoom * 0.95;
    if (life !== p.life) {
      life = p.life;
      crouched = false;
      gun = p.gun;
      w.camera.rotation.set(p.pitch, p.yaw, 0, "YXZ");
      sound(920, 0.4);
    }
    const others = f.players.filter((q) => q !== p);
    for (const e of f.events) {
      const q = f.players.find((v) => v.id === e.id),
        mine = q === p,
        g = guns[e.gun ?? 0];
      const x = (q?.x ?? 0) - p.x,
        z = (q?.z ?? 0) - p.z,
        v = mine ? 1 : Math.min(0.75, 4 / (1 + Math.hypot(x, z)));
      if (e.kind === "shot") {
        shot(
          g.tone,
          g.quiet ? v * 0.35 : v,
          (x * Math.cos(p.yaw) - z * Math.sin(p.yaw)) / 10,
        );
        if (mine) {
          w.fire();
          w.camera.rotation.x = Math.min(
            1.56,
            w.camera.rotation.x + 0.0035 * g.recoil,
          );
        }
        if (e.pos) w.impact(e.pos);
      }
      if (e.kind === "reload") {
        sound(-1800, 0.25, 0.4 * v);
        sound(g.tone * 3, 0.13, 0.3 * v, 0, g.reload * 0.7);
      }
      if (
        e.pos &&
        (e.kind === "boom" || e.kind === "door" || e.kind === "glass")
      ) {
        const dx = e.pos[0] - p.x,
          dz = e.pos[2] - p.z,
          far = Math.hypot(dx, dz),
          near = Math.min(1, 7 / (1 + far)),
          pan = (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / 10;
        if (e.kind === "boom") {
          w.boom(e.pos);
          sound(-420, 1.3, Math.max(0.12, near) * 1.5, pan);
          sound(52, 0.9, Math.max(0.12, near) * 1.4, pan);
        } else if (e.kind === "door") {
          sound(-260, 0.22, near * 0.7, pan);
          sound(150, 0.16, near * 0.25, pan, 0.05);
        } else {
          w.impact(e.pos);
          for (const f of [2900, 3700, 2300])
            sound(f, 0.16, near * 0.22, pan, Math.random() * 0.1);
        }
      }
      if (e.kind === "capture") sound(1250, 0.4);
      if (e.kind === "pickup" && mine) {
        sound(660, 0.12, 0.3);
        sound(990, 0.2, 0.3, 0, 0.09);
      }
      if (e.kind === "kill")
        feed.push({
          text:
            (q?.name || "") +
            "  [" +
            (e.cause || g.name) +
            "]  " +
            (f.players.find((q) => q.id === e.other)?.name || "") +
            (e.head ? "  ◆" : ""),
          end: t + 4300,
        });
      if (mine && (e.kind === "kill" || e.kind === "hit")) {
        hit = e.kind === "kill" ? "Eliminated" : "Hit";
        until = t + (e.kind === "kill" ? 850 : 180);
        sound(e.kind === "kill" ? 1450 : 990, 0.14);
      }
    }
    if (hp > p.hp) {
      hurt = t + 380;
      sound(p.hp ? 112 : 65, 0.45, 0.7);
    }
    hp = p.hp;
    if (p.ground !== ground) sound(-500, 0.21, 0.3);
    if (!p.ground && ground && p.vy > 9) sound(240, 0.5, 0.4);
    ground = p.ground;
    if (p.hp && p.ground && Math.hypot(p.vx, p.vz) > 1 && t > step) {
      sound(-340, 0.16, 0.32);
      step = t + (held("Sprint") ? 260 : 365);
    }
    w.draw(
      p,
      others,
      delta,
      t,
      f.zones.map((z) => z.owner),
      f.pickups,
      f.props,
    );
    // Distant guns beyond the outpost.
    if (s.map.name === "Outpost Zero" && t > shelling) {
      if (shelling) {
        w.shell();
        sound(-160, 1.8, 0.2, Math.random() * 2 - 1, 0.7);
        sound(44, 1.2, 0.14, 0, 0.7);
      }
      shelling = t + 2500 + Math.random() * 7000;
    }
    if (t - ui > 65) {
      ui = t;
      feed = feed.filter((x) => x.end > t).slice(-4);
      const markers: HUD["markers"] = [];
      function mark(
        x: number,
        y: number,
        z: number,
        label: string,
        team: number,
      ) {
        const a = w.project(x, y, z);
        if (a) markers.push({ x: a[0], y: a[1], label, team });
      }
      if (s.rules.mode === "Conquest")
        f.zones.forEach((z, j) =>
          mark(z.pos[0], 3, z.pos[1], "ABC"[j], z.owner),
        );
      others.forEach((q) => {
        if (
          q.hp &&
          (range || (q.team === p.team && s.rules.mode !== "Free for All"))
        )
          mark(
            q.x,
            q.y + eye(q) + 0.62,
            q.z,
            range ? q.hp + " HP" : q.name,
            q.team,
          );
      });
      show({
        me: { ...p },
        frame: f,
        fps,
        tab,
        hit: t < until ? hit : "",
        feed: feed.map((x) => x.text),
        hurt: t < hurt,
        hint: hint(p),
        markers,
      });
    }
  }
  sound(580, 0.38);
  pause(!touch);
  raf = requestAnimationFrame(loop);
  return {
    resume,
    action(key: string, on: boolean) {
      if (key === "Fire") {
        fire = on;
        if (on) click = true;
      } else if (key === "Aim") aim = on;
      else if (key === "Crouch") {
        if (on) crouched = !crouched;
      } else if (key === "Switch" && on) gun = (gun + 1) % 4;
      else if (key === "Pause" && on) {
        active = false;
        reset();
        pause(true);
      } else {
        const code = get().keys[key as keyof typeof getKeys];
        if (on) keys.add(code);
        else keys.delete(code);
      }
    },
    dispose() {
      abort.abort();
      cancelAnimationFrame(raf);
      if (controls.isLocked) controls.unlock();
      controls.dispose();
      w.dispose();
    },
  };
}
const getKeys = get().keys;
