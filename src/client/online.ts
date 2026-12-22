import { create } from "zustand";
import { move, weapon, clamp, type Input, type Player } from "../shared/core";
import { arena, setLive } from "../shared/maps";
import { pack, restore, type Lobby, type Packet } from "../shared/protocol";
import type { Frame, Rules } from "../shared/match";
import type { Session } from "./engine";
import { sound } from "./audio";
import { get } from "./store";
interface Connection {
  lobby?: Lobby;
  id: string;
  error: string;
  busy: boolean;
  result?: Frame;
  game?: Session;
}
const initial = {
  id: "",
  busy: false,
  error: "",
  lobby: undefined,
  result: undefined,
  game: undefined,
};
export const useRoom = create<Connection>(() => initial);
const update = useRoom.setState;
let socket: WebSocket | undefined,
  token = "",
  online: Online | undefined,
  attempt = 0;
export function send(type: string, extra: object = {}) {
  if (socket?.readyState === 1 && socket.bufferedAmount < 32768)
    socket.send(JSON.stringify({ type, ...extra }));
}
export function leave() {
  ++attempt;
  send("leave");
  const ws = socket;
  socket = undefined;
  ws?.close();
  token = "";
  online = undefined;
  update(initial);
}
export async function join(
  name: string,
  password: string,
  code: string,
  rules?: Rules,
  retry = 0,
) {
  const current = ++attempt;
  update({ busy: true, error: retry ? "Reconnecting…" : "" });
  try {
    let reservation = "";
    if (rules) {
      const response = await fetch("/api/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules, password }),
        signal: AbortSignal.timeout(8000),
      });
      const result = (await response.json()) as {
        code: string;
        reservation: string;
        error?: string;
      };
      if (!response.ok) throw Error(result.error || "Room creation failed");
      code = result.code;
      reservation = result.reservation;
    }
    if (current !== attempt) return;
    const ws = (socket = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/room/" +
        code,
    ));
    const timeout = setTimeout(() => {
      if (useRoom.getState().busy) ws.close();
    }, 7500);
    let welcomed = false;
    ws.onopen = () =>
      send("hello", {
        name,
        password,
        reservation,
        token,
        loadout: get().loadout,
      });
    ws.onmessage = (e) => {
      if (ws !== socket) return;
      const m = JSON.parse(e.data);
      switch (m.type) {
        case "error":
          update({ error: m.error, busy: false });
          if (!welcomed) ws.close();
          break;
        case "welcome":
          clearTimeout(timeout);
          welcomed = true;
          token = m.token;
          update({ id: m.id, busy: false, error: "" });
          break;
        case "lobby":
          update({ lobby: m, error: "" });
          break;
        case "start":
          online = new Online(useRoom.getState().id, m.rules);
          update({ game: online, result: undefined });
          break;
        case "frame":
          online?.receive(m);
          break;
        case "ping":
          send("pong", { time: m.time });
          break;
        case "end":
          online = undefined;
          sound(420, 0.9);
          update({ game: undefined, result: m.frame });
          break;
      }
    };
    ws.onclose = () => {
      clearTimeout(timeout);
      if (ws !== socket) return;
      if (useRoom.getState().game && retry < 3) {
        update({ error: "Reconnecting…" });
        setTimeout(() => {
          if (current === attempt)
            void join(name, password, code, undefined, retry + 1);
        }, 500);
        return;
      }
      const error = useRoom.getState().error;
      socket = undefined;
      online = undefined;
      token = "";
      update({
        ...initial,
        error:
          error && !error.includes("Reconnecting")
            ? error
            : welcomed
              ? "Room disconnected or expired"
              : "Room unavailable. Check the code and connection.",
      });
    };
  } catch (e) {
    if (current === attempt)
      update({
        busy: false,
        error: e instanceof Error ? e.message : "Connection failed",
      });
  }
}
class Online implements Session {
  practice = false;
  map;
  predicted?: Player;
  pending: Input[] = [];
  batch: number[][] = [];
  events: Frame["events"] = [];
  latest: Frame = {
    players: [],
    scores: [0, 0],
    remaining: 0,
    tick: 0,
    zones: [],
    events: [],
    pickups: [],
    props: "",
    result: "",
  };
  previous = this.latest;
  at = 0;
  constructor(
    public id: string,
    public rules: Rules,
  ) {
    this.map = arena(rules.map);
  }
  advance(i: Input) {
    i.yaw = Math.atan2(Math.sin(i.yaw), Math.cos(i.yaw));
    this.pending.push(i);
    if (this.pending.length > 30) this.pending.shift();
    this.batch.push(pack(i));
    if (this.batch.length >= 2) {
      send("input", { batch: this.batch, time: Date.now() });
      this.batch = [];
    }
    if (this.predicted) {
      move(this.predicted, i, this.map);
      weapon(this.predicted, i);
    }
  }
  receive(packet: Packet) {
    if (!packet.full && !this.latest.tick) return;
    this.previous = this.latest;
    this.latest = restore(packet, this.latest.players);
    if (packet.props !== this.previous.props) setLive(this.map, packet.props);
    this.at = performance.now();
    this.events.push(...packet.events);
    if (this.events.length > 50) this.events.splice(0, this.events.length - 50);
    const p = this.latest.players.find((p) => p.id === this.id);
    if (!p) return;
    this.pending = this.pending.filter((i) => i.seq > p.seq);
    const predicted = (this.predicted = {
      ...p,
      ammo: [...p.ammo],
      reserve: [...p.reserve],
    });
    for (const i of this.pending) {
      move(predicted, i, this.map);
      weapon(predicted, i);
    }
  }
  read() {
    const alpha = clamp((performance.now() - this.at) / 66.67, 0, 2);
    const players = this.latest.players.map((p) => {
      if (p.id === this.id) return this.predicted || p;
      const a = this.previous.players.find((q) => q.id === p.id);
      if (!a || a.life !== p.life) return p;
      const t = Math.min(1, alpha),
        extra = (alpha - t) / 15,
        angle = p.yaw - a.yaw;
      return {
        ...p,
        x: a.x + (p.x - a.x) * t + p.vx * extra,
        y: a.y + (p.y - a.y) * t + p.vy * extra,
        z: a.z + (p.z - a.z) * t + p.vz * extra,
        yaw: a.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * t,
      };
    });
    return { ...this.latest, players, events: this.events.splice(0) };
  }
}
