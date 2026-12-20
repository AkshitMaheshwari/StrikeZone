import { DurableObject } from "cloudflare:workers";
import { Room, code, initial, Limiter, type State } from "./room";
import { validCode } from "../shared/protocol";
interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
}
const limits = new Limiter();
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url),
      ip = req.headers.get("CF-Connecting-IP") || "local";
    if (req.headers.get("Origin") && req.headers.get("Origin") !== url.origin)
      return fail("Invalid origin", 403);
    if (url.pathname === "/api/create" && req.method === "POST") {
      if (!limits.allow(ip, 10, 60000))
        return fail("Too many rooms. Try again in a minute.", 429);
      if (
        req.headers.get("Content-Type") !== "application/json" ||
        Number(req.headers.get("Content-Length") ?? 9999) > 2048
      )
        return fail("Invalid packet");
      try {
        const body = await req.json();
        for (let attempt = 0; attempt < 4; attempt++) {
          const c = code(),
            room = env.ROOMS.get(env.ROOMS.idFromName(c));
          const state = await initial(c, body);
          const res = await room.fetch("https://internal/create", {
            method: "POST",
            body: JSON.stringify(state),
          });
          if (res.ok)
            return Response.json({ code: c, reservation: state.reservation });
        }
      } catch {
        return fail("Could not create room. Check settings.");
      }
      return fail("Try creating again", 503);
    }
    const c = url.pathname.slice(6);
    if (
      url.pathname.startsWith("/room/") &&
      validCode(c) &&
      req.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      if (!limits.allow("ws" + ip, 60, 60000))
        return fail("Too many connections", 429);
      return env.ROOMS.get(env.ROOMS.idFromName(c)).fetch(req);
    }
    return fail("Not found", 404);
  },
};
export class GameRoom extends DurableObject<Env> {
  room?: Room;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const state = await ctx.storage.get<State>("room");
      if (!state) return;
      state.lobby.playing = false;
      const room = this.load(state);
      for (const ws of ctx.getWebSockets())
        this.bind(ws, ws.deserializeAttachment().id, room);
      state.lobby.members = state.lobby.members.filter((m) =>
        room.peers.has(m.id),
      );
      if (!room.peers.has(room.l.host))
        room.l.host = room.l.members[0]?.id || "";
    });
  }
  load(state: State) {
    return (this.room = new Room(state, () => {
      // No per-tick writes. Hibernating lobbies are reconstructed from socket attachments.
      void this.ctx.storage.put("room", state);
      void this.ctx.storage.setAlarm(
        Date.now() + (state.lobby.members.length ? 3600000 : 5000),
      );
    }));
  }
  bind(ws: WebSocket, id: string, room: Room) {
    ws.serializeAttachment({ id });
    room.attach(id, {
      send: (text) => {
        try {
          ws.send(text);
        } catch {
          ws.close();
        }
      },
      close: () => ws.close(1000, "Left room"),
      buffer: () => ws.bufferedAmount || 0,
    });
  }
  async fetch(req: Request) {
    if (new URL(req.url).pathname === "/create" && req.method === "POST") {
      const state = (await req.json()) as State;
      if (this.room) return fail("Collision", 409);
      this.load(state);
      await this.ctx.storage.put("room", state);
      await this.ctx.storage.setAlarm(Date.now() + 60000);
      return new Response("OK");
    }
    if (!this.room || this.room.peers.size >= 20)
      return fail("Room unavailable", 404);
    const pair = new WebSocketPair();
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(pair[1]);
    this.bind(pair[1], id, this.room);
    setTimeout(() => {
      if (!this.room?.l.members.some((m) => m.id === id))
        pair[1].close(1008, "Join timeout");
    }, 8000);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    if (typeof text !== "string" || text.length > 2048) {
      ws.close(1009, "Invalid packet");
      return;
    }
    await this.room?.receive(ws.deserializeAttachment().id, text);
  }
  webSocketClose(ws: WebSocket) {
    this.room?.disconnect(ws.deserializeAttachment().id);
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws);
  }
  async alarm() {
    if (this.room?.match) {
      await this.ctx.storage.setAlarm(Date.now() + 3600000);
      return;
    }
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "Room expired");
    this.room = undefined;
    await this.ctx.storage.deleteAll();
  }
}
