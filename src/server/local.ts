import { createServer } from "node:http";
import { createServer as vite } from "vite";
import { WebSocketServer } from "ws";
import { code, Room, initial, Limiter } from "./room";
import { validCode } from "../shared/protocol";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
const root = resolve("dist");
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".gltf": "model/gltf+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};
async function assets(req: IncomingMessage, res: ServerResponse) {
  try {
    const path = new URL(req.url || "/", "http://localhost").pathname;
    const file = resolve(root, path === "/" ? "index.html" : path.slice(1));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
      throw Error();
    res.setHeader(
      "Content-Type",
      mime[extname(file)] || "application/octet-stream",
    );
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    res.writeHead(404).end();
  }
}
const rooms = new Map<string, Room>(),
  limit = new Limiter(),
  port = Number(process.env.PORT || 5174),
  cap = process.env.STRESS === "1" ? 12 : 8;
const ws = new WebSocketServer({ noServer: true, maxPayload: 2048 });
const server = createServer(async (req, res) => {
  if (req.url !== "/api/create")
    return frontend ? frontend.middlewares(req, res) : assets(req, res);
  res.setHeader("content-type", "application/json");
  try {
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json" ||
      !limit.allow(req.socket.remoteAddress || "", 15, 60000)
    )
      throw Error("Invalid request or too many rooms");
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 2048) throw Error("Request too large");
    }
    let c = code();
    while (rooms.has(c)) c = code();
    const state = await initial(c, JSON.parse(body), cap);
    if (rooms.has(c)) throw Error("Retry room creation");
    let timeout: ReturnType<typeof setTimeout>;
    function save() {
      clearTimeout(timeout);
      if (!state.lobby.members.length)
        timeout = setTimeout(
          () => {
            for (const p of room.peers.values()) p.close();
            rooms.delete(c);
          },
          state.reservation ? 60000 : 2000,
        );
    }
    const room = new Room(state, save, cap);
    rooms.set(c, room);
    save();
    res.end(JSON.stringify({ code: c, reservation: state.reservation }));
  } catch (e) {
    res.statusCode = 400;
    res.end(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Invalid request",
      }),
    );
  }
});
const frontend = process.argv.includes("--static")
  ? null
  : await vite({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
server.on("upgrade", (req, s, head) => {
  const c = req.url?.slice(6) || "";
  if (
    !req.url?.startsWith("/room/") ||
    !validCode(c) ||
    (req.headers.origin &&
      !["http://" + req.headers.host, "https://" + req.headers.host].includes(
        req.headers.origin,
      )) ||
    !limit.allow("ws" + req.socket.remoteAddress, 90, 60000)
  ) {
    s.destroy();
    return;
  }
  ws.handleUpgrade(req, s, head, (socket) => {
    const room = rooms.get(c);
    if (!room) {
      socket.send(
        JSON.stringify({ type: "error", error: "Room not found or expired" }),
      );
      socket.close();
      return;
    }
    const id = crypto.randomUUID();
    room.attach(id, {
      send: (t) => socket.send(t),
      close: () => socket.close(),
      buffer: () => socket.bufferedAmount,
    });
    const timer = setTimeout(() => {
      if (!room.l.members.some((m) => m.id === id)) socket.close();
    }, 8000);
    socket.on("message", (data) => void room.receive(id, data.toString()));
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      clearTimeout(timer);
      room.disconnect(id);
    });
  });
});
server.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log("StrikeZone http://127.0.0.1:" + port),
);
