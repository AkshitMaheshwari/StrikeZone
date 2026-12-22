import { neutral, type Player, type Input } from "./core";
import type { Rules, Frame } from "./match";
export type Member = {
  id: string;
  name: string;
  team: number;
  ready: boolean;
  loadout?: number[];
  offline?: number;
};
export type Lobby = {
  code: string;
  rules: Rules;
  members: Member[];
  host: string;
  playing: boolean;
};
export const validCode = (v: string) => /^[A-Z0-9]{6}$/.test(v);
export function pack(i: Input) {
  return [
    i.seq,
    i.x,
    i.z,
    +i.yaw.toFixed(5),
    +i.pitch.toFixed(5),
    i.gun,
    +i.fire +
      2 * Number(i.aim) +
      4 * Number(i.jump) +
      8 * Number(i.sprint) +
      16 * Number(i.crouch) +
      32 * Number(i.reload) +
      64 * Number(i.use),
  ];
}
export function unpack(a: unknown): Input | undefined {
  if (!Array.isArray(a) || a.length !== 7 || !a.every(Number.isFinite)) return;
  const [seq, x, z, yaw, pitch, gun, f] = a;
  if (
    !Number.isSafeInteger(seq) ||
    seq < 1 ||
    Math.abs(x) > 1 ||
    Math.abs(z) > 1 ||
    Math.abs(yaw) > Math.PI + 0.01 ||
    Math.abs(pitch) > 1.572 ||
    !Number.isInteger(gun) ||
    gun < 0 ||
    gun > 3 ||
    !Number.isInteger(f) ||
    f < 0 ||
    f > 127
  )
    return;
  return {
    seq,
    x,
    z,
    yaw,
    pitch,
    gun,
    fire: !!(f & 1),
    aim: !!(f & 2),
    jump: !!(f & 4),
    sprint: !!(f & 8),
    crouch: !!(f & 16),
    reload: !!(f & 32),
    use: !!(f & 64),
  };
}
export type Packet = Omit<Frame, "players"> & {
  type: "frame";
  full: boolean;
  players: Partial<Player>[];
};
export function delta(
  frame: Frame,
  last: Map<string, Player>,
  full: boolean,
): Packet {
  const players = frame.players.map((p) => {
    const old = last.get(p.id);
    const snapshot = JSON.parse(
      JSON.stringify(p, (_, v) =>
        typeof v === "number" ? Math.round(v * 1000) / 1000 : v,
      ),
    );
    last.set(p.id, snapshot);
    if (old && !full)
      for (const k of Object.keys(snapshot) as (keyof Player)[]) {
        if (
          k !== "id" &&
          (snapshot[k] === old[k] ||
            (Array.isArray(snapshot[k]) &&
              String(snapshot[k]) === String(old[k])))
        )
          delete snapshot[k];
      }
    return snapshot;
  });
  return { ...frame, type: "frame", players, full };
}
export function restore(packet: Packet, previous: Player[]): Frame {
  return {
    ...packet,
    players: packet.players.map(
      (row) => ({ ...previous.find((p) => p.id === row.id), ...row }) as Player,
    ),
  };
}
