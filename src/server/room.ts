import { maps } from "../shared/maps";
import { cleanLoadout, neutral, type Input, type Player } from "../shared/core";
import {
  Match,
  defaults,
  modes,
  type Rules,
  type Frame,
} from "../shared/match";
import { unpack, delta, type Lobby, type Member } from "../shared/protocol";
export type Peer = {
  send: (s: string) => void;
  close: () => void;
  buffer: () => number;
};
export type State = {
  lobby: Lobby;
  secret: string;
  tokens: Record<string, string>;
  reservation: string;
};
const clean = (v: unknown, n: number) =>
  typeof v === "string"
    ? v
        .normalize("NFKC")
        .replace(/[^\p{L}\p{N} _.-]/gu, "")
        .trim()
        .slice(0, n)
    : "";
export function validate(raw: Partial<Rules>, cap = 8): Rules {
  const r = { ...defaults, ...raw };
  if (
    !maps.includes(r.map) ||
    !modes.includes(r.mode) ||
    typeof r.friendly !== "boolean" ||
    !clean(r.name, 26)
  )
    throw Error("Invalid room settings");
  for (const [v, min, max] of [
    [r.minutes, 1, 30],
    [r.limit, 2, cap],
    [r.target, 1, 500],
    [r.delay, 1, 12],
    [r.teamSize, 1, Math.ceil(cap / 2)],
  ])
    if (!Number.isInteger(v) || v < min || v > max)
      throw Error("Settings out of range");
  const { mode, map, limit, minutes, target, teamSize, friendly, delay } = r;
  return {
    name: clean(r.name, 26),
    mode,
    map,
    limit,
    minutes,
    target,
    teamSize,
    friendly,
    delay,
  };
}
export function code() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (b) => a[b % 32],
  ).join("");
}
export async function password(code: string, pw: unknown) {
  if (typeof pw !== "string" || pw.length > 48) throw Error("Invalid password");
  return pw
    ? Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(code + ":" + pw),
          ),
        ),
      ).join("-")
    : "";
}
export async function initial(c: string, body: any, cap = 8): Promise<State> {
  const rules = validate(body.rules, cap);
  return {
    secret: await password(c, body.password ?? ""),
    tokens: {},
    reservation: crypto.randomUUID(),
    lobby: { rules, code: c, host: "", playing: false, members: [] },
  };
}
export class Limiter {
  buckets = new Map<string, { at: number; n: number }>();
  allow(id: string, max: number, ms: number) {
    const now = Date.now(),
      v = this.buckets.get(id);
    if (!v || now - v.at >= ms) {
      if (this.buckets.size > 4096) this.buckets.clear();
      this.buckets.set(id, { at: now, n: 1 });
      return true;
    }
    return ++v.n <= max;
  }
}
export class Room {
  peers = new Map<string, Peer>();
  queue = new Map<string, Input[]>();
  prior = new Map<string, Input>();
  last = new Map<string, Player>();
  lag = new Map<string, number>();
  limit = new Limiter();
  match?: Match;
  timer?: ReturnType<typeof setInterval>;
  sentFull = false;
  get l() {
    return this.state.lobby;
  }
  constructor(
    public state: State,
    public save: () => void,
    public cap = 8,
  ) {}
  send(id: string, msg: unknown) {
    this.peers.get(id)?.send(JSON.stringify(msg));
  }
  broadcast(msg: unknown) {
    const text = JSON.stringify(msg);
    for (const [id, peer] of this.peers) {
      if (!this.l.members.some((m) => m.id === id)) continue;
      if (peer.buffer() > 128 * 1024) {
        this.sentFull = false;
        continue;
      }
      peer.send(text);
    }
  }
  lobby() {
    this.broadcast({ type: "lobby", ...this.l });
    this.save();
  }
  attach(id: string, peer: Peer) {
    this.peers.set(id, peer);
  }
  async receive(id: string, raw: string) {
    const bad = (error: string) => this.send(id, { type: "error", error });
    if (raw.length > 2048 || !this.limit.allow(id, 48, 1000)) {
      this.peers.get(id)?.close();
      return;
    }
    try {
      const m = JSON.parse(raw),
        l = this.l,
        r = l.rules,
        solo = r.mode === modes[1];
      if (!m || typeof m.type !== "string") return bad("Invalid message");
      const member = l.members.find((p) => p.id === id);
      if (!member) {
        if (m.type !== "hello" || !this.limit.allow("entry:" + id, 4, 10000))
          return bad("Join the room first");
        const pw = await password(l.code, m.password ?? "");
        if (!this.peers.has(id) || l.members.some((p) => p.id === id)) return;
        const old = l.members.find(
          (p) => p.offline && this.state.tokens[p.id] === m.token,
        );
        if (old && this.match) {
          const player = this.match.players.find((p) => p.id === old.id)!;
          delete this.state.tokens[old.id];
          old.id = player.id = id;
          player.seq = 0;
          delete old.offline;
          this.last.clear();
          this.sentFull = false;
        } else {
          if (l.playing) return bad("Match already in progress");
          if (
            this.state.reservation &&
            m.reservation !== this.state.reservation
          )
            return bad("Host is connecting. Try again.");
          if (this.state.secret !== pw) return bad("Incorrect room password");
          const name = clean(m.name, 18);
          if (!name) return bad("Use letters or numbers in your display name");
          if (
            l.members.some((p) => p.name.toLowerCase() === name.toLowerCase())
          )
            return bad("That display name is taken");
          if (l.members.length >= Math.min(r.limit, solo ? 12 : r.teamSize * 2))
            return bad("Room is full");
          const team =
            l.members.filter((p) => p.team === 1).length <= l.members.length / 2
              ? 1
              : 2;
          if (!l.host) {
            l.host = id;
            this.state.reservation = "";
          }
          l.members.push({
            id,
            name,
            team,
            ready: false,
            loadout: cleanLoadout(m.loadout),
          });
        }
        this.state.tokens[id] = crypto.randomUUID();
        this.send(id, { type: "welcome", id, token: this.state.tokens[id] });
        this.lobby();
        if (this.match) this.send(id, { type: "start", rules: r });
        return;
      }
      if (m.type === "leave") {
        this.disconnect(id, true);
        return;
      }
      if (m.type === "pong") {
        const t = this.lag.get(id),
          p = this.match?.players.find((p) => p.id === id);
        if (t && m.time === t && p) {
          p.ping = Math.min(999, Date.now() - t);
          this.lag.delete(id);
        }
        return;
      }
      if (this.match) {
        if (
          m.type !== "input" ||
          !Array.isArray(m.batch) ||
          m.batch.length > 4 ||
          !Number.isFinite(m.time)
        )
          return;
        const queue = this.queue.get(id) || [];
        for (const row of m.batch) {
          const input = unpack(row);
          if (
            !input ||
            input.seq <= (queue.at(-1)?.seq ?? this.prior.get(id)?.seq ?? 0)
          )
            continue;
          if (queue.length >= 5) queue.shift();
          queue.push(input);
        }
        this.queue.set(id, queue);
        return;
      }
      if (!this.limit.allow("lobby" + id, 10, 2000)) return bad("Slow down");
      switch (m.type) {
        case "ready":
          member.ready = !member.ready;
          break;
        case "loadout":
          member.loadout = cleanLoadout(m.loadout);
          break;
        case "team": {
          const dest = 3 - member.team;
          if (
            solo ||
            l.members.filter((p) => p.team === dest).length >= r.teamSize
          )
            return bad("Team unavailable");
          member.team = dest;
          member.ready = false;
          break;
        }
        case "settings": {
          if (l.host !== id) return bad("Host only");
          const rules = validate(m.rules, this.cap);
          if (
            Math.min(
              rules.limit,
              rules.mode === modes[1] ? 12 : rules.teamSize * 2,
            ) < l.members.length
          )
            return bad("Too many players for those settings");
          l.rules = rules;
          l.members.forEach((p, j) => {
            p.team = (j % 2) + 1;
            p.ready = false;
          });
          break;
        }
        case "start": {
          if (l.host !== id) return bad("Host only");
          if (
            l.members.length < 2 ||
            l.members.some((p) => p.id !== id && !p.ready)
          )
            return bad("Need at least two players and all guests ready");
          if (
            !solo &&
            Math.abs(
              l.members.reduce((n, p) => n + (p.team === 1 ? 1 : -1), 0),
            ) > 1
          )
            l.members.forEach((p, j) => (p.team = (j % 2) + 1));
          this.match = new Match(r);
          l.playing = true;
          for (const p of l.members)
            this.match.add(
              p.id,
              p.name,
              p.team,
              undefined,
              cleanLoadout(p.loadout),
            );
          this.last.clear();
          this.sentFull = false;
          this.lobby();
          this.broadcast({ type: "start", rules: r });
          // Use elapsed time so OS timer rounding does not stretch the match.
          let last = Date.now(),
            carry = 0;
          this.timer = setInterval(() => {
            const now = Date.now();
            carry += Math.min(150, now - last);
            last = now;
            while (carry >= 1000 / 30 && this.match) {
              carry -= 1000 / 30;
              this.tick();
            }
          }, 16);
          return;
        }
        default:
          return bad("Unknown action");
      }
      this.lobby();
    } catch (e) {
      bad(
        e instanceof SyntaxError
          ? "Malformed packet"
          : "Invalid settings or password",
      );
    }
  }
  tick() {
    const m = this.match;
    if (!m) return;
    const inputs = new Map<string, Input>();
    for (const p of m.players) {
      const next = this.queue.get(p.id)?.shift();
      if (next) this.prior.set(p.id, next);
      const previous = this.prior.get(p.id);
      inputs.set(
        p.id,
        next || {
          ...neutral,
          seq: p.seq,
          yaw: p.yaw,
          pitch: p.pitch,
          gun: p.gun,
          fire: false,
          aim: previous?.aim ?? false,
          crouch: p.crouch,
        },
      );
    }
    m.step(inputs);
    for (const p of [...this.l.members])
      if (p.offline && Date.now() - p.offline > 12000) this.remove(p.id);
    if (m.players.length < 2 && !m.result)
      m.result = "Match ended • opponent left";
    if (m.tick % 60 === 1) {
      const time = Date.now();
      for (const p of m.players) this.lag.set(p.id, time);
      this.broadcast({ type: "ping", time });
    }
    if (m.tick % 2 === 0 || m.result) {
      const full = !this.sentFull || m.tick % 30 === 0 || !!m.result;
      this.sentFull = true;
      const frame = m.frame();
      this.broadcast(delta(frame, this.last, full));
      if (m.result) {
        this.broadcast({ type: "end", frame });
        this.stop();
        this.l.members = this.l.members.filter((p) => !p.offline);
        this.l.members.forEach((p) => (p.ready = false));
        this.lobby();
      }
    }
  }
  stop() {
    clearInterval(this.timer);
    this.match = undefined;
    this.l.playing = false;
    this.prior.clear();
    this.queue.clear();
    this.lag.clear();
    this.last.clear();
  }
  remove(id: string) {
    this.l.members = this.l.members.filter((p) => p.id !== id);
    if (this.match)
      this.match.players = this.match.players.filter((p) => p.id !== id);
    delete this.state.tokens[id];
    this.queue.delete(id);
    this.prior.delete(id);
  }
  disconnect(id: string, leave = false) {
    const peer = this.peers.get(id);
    this.peers.delete(id);
    if (leave) peer?.close();
    const member = this.l.members.find((p) => p.id === id);
    if (!member) return;
    if (this.match && !leave) member.offline = Date.now();
    else this.remove(id);
    if (this.l.host === id)
      this.l.host = this.l.members.find((p) => !p.offline)?.id ?? "";
    if (!this.l.host) {
      this.stop();
      this.l.members = [];
      this.state.tokens = {};
    }
    this.lobby();
  }
}
