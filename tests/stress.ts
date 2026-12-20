import WebSocket from "ws";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { defaults, Match, modes, type Frame } from "../src/shared/match";
import { neutral } from "../src/shared/core";
import { pack, restore } from "../src/shared/protocol";
const base = process.env.BASE || "http://127.0.0.1:5174";
async function until(check: () => boolean) {
  for (let i = 0; i < 250; i++) {
    if (check()) return;
    await wait(40);
  }
  throw Error("Timed out waiting for room state");
}
async function run(n: number) {
  const response = await fetch(base + "/api/create", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      rules: {
        ...defaults,
        limit: n,
        teamSize: n / 2,
        mode: n === 4 ? modes[2] : n === 8 ? modes[1] : modes[0],
      },
    }),
  });
  const { code, reservation, error } = (await response.json()) as any;
  assert.ok(code, error);
  const url = base.replace(/^http/, "ws") + "/room/" + code;
  async function connect(i: number, token = "") {
    const start = performance.now(),
      ws = new WebSocket(url);
    let seq = 0;
    const p = {
      ws,
      id: "",
      frame: null as Frame | null,
      token: "",
      bytes: 0,
      out: 0,
      frames: 0,
      lobby: null as any,
      latency: 0,
      shots: 0,
      active: false,
      send: (type: string, extra = {}) => {
        if (ws.readyState !== 1) return;
        const data = JSON.stringify({ type, ...extra });
        p.out += Buffer.byteLength(data);
        ws.send(data);
      },
    };
    const timer = setInterval(() => {
      if (!p.active) return;
      const batch = [0, 1].map(() =>
        pack({
          ...neutral,
          seq: ++seq,
          x: Math.sin(seq / 12),
          z: -1,
          fire: true,
          yaw: i % 2 ? 1.57 : -1.57,
        }),
      );
      setTimeout(
        () => p.send("input", { batch, time: Date.now() }),
        i % 2 ? 35 + Math.random() * 65 : 0,
      );
    }, 1000 / 15);
    ws.on("open", () =>
      p.send("hello", {
        name: "Unit" + i,
        token,
        reservation: i === 0 ? reservation : "",
      }),
    );
    ws.on("close", () => clearInterval(timer));
    ws.on("message", (raw) => {
      p.bytes += raw.toString().length;
      const m = JSON.parse(raw.toString());
      if (m.type === "welcome") {
        p.id = m.id;
        p.token = m.token;
        p.latency = performance.now() - start;
      }
      if (m.type === "lobby") p.lobby = m;
      if (m.type === "start") p.active = true;
      if (m.type === "ping") p.send("pong", { time: m.time });
      if (m.type === "frame" && (p.frame || m.full)) {
        p.frame = restore(m, p.frame?.players || []);
        p.frames++;
        p.shots += m.events.filter((e: any) => e.kind === "shot").length;
      }
      if (m.type === "error") console.error(m.error);
    });
    await until(
      () => !!p.id && !!p.lobby?.members.some((m: any) => m.id === p.id),
    );
    return p;
  }
  const host = await connect(0);
  const people = [
    host,
    ...(await Promise.all(
      Array.from({ length: n - 1 }, (_, i) => connect(i + 1)),
    )),
  ];
  people.slice(1).forEach((p) => p.send("ready"));
  await until(
    () =>
      host.lobby.members.length === n &&
      host.lobby.members.slice(1).every((p: any) => p.ready),
  );
  const began = performance.now();
  host.send("start");
  await until(() => people.every((p) => p.frames >= 15));
  if (n === 4) {
    const old = people[1];
    old.ws.close();
    await wait(350);
    people[1] = await connect(1, old.token);
    await until(() => people[1].frames > 0);
  }
  await wait(3100);
  const seconds = (performance.now() - began) / 1000;
  for (const p of people) {
    assert.equal(p.frame?.players.length, n);
    assert.ok(p.frame.players.every((q) => q.seq > 5 && q.shots > 0));
    assert.ok(p.frames > 24 && p.shots > 0);
    assert.deepEqual(p.frame.scores, host.frame?.scores);
  }
  console.log(
    JSON.stringify({
      n,
      seconds: +seconds.toFixed(2),
      joinMs: Math.round(host.latency),
      pingMs: host.frame?.players.map((q) => q.ping),
      snapshotsPerSecond: +(host.frames / seconds).toFixed(2),
      downBytesPerSecond: Math.round(host.bytes / seconds),
      upBytesPerSecond: Math.round(host.out / seconds),
      shotsObserved: host.shots,
    }),
  );
  for (const p of people) {
    p.send("leave");
    p.ws.close();
  }
}
function bench(n: number) {
  const m = new Match({ ...defaults, target: 500, minutes: 30 }),
    inputs = new Map();
  for (let j = 0; j < n; j++) {
    m.add("p" + j, "Test" + j, (j % 2) + 1);
    inputs.set("p" + j, { ...neutral, z: 1, fire: true, yaw: 1.55 });
  }
  const start = performance.now();
  for (let j = 0; j < 3000; j++) {
    m.step(inputs);
    if (j % 2 === 0) m.frame();
  }
  console.log(
    n +
      " players, mean simulation milliseconds per tick: " +
      ((performance.now() - start) / 3000).toFixed(4),
  );
}
try {
  for (const n of (process.env.COUNTS || "2,4,8,12").split(",").map(Number)) {
    bench(n);
    await run(n);
  }
} catch (e) {
  console.error(e);
  process.exit(1);
}
