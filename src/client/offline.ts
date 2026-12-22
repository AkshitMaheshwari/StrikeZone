import type { Input, Player } from "../shared/core";
import type { Match } from "../shared/match";
import type { Bots } from "../shared/bots";
import type { Session } from "./engine";
/** Runs a match in the page. Positions are blended between 30 Hz steps. */
export class Offline implements Session {
  id = "me";
  practice = true;
  map;
  rules;
  before = new Map<string, Player>();
  constructor(
    public match: Match,
    public bots?: Bots,
    public ended?: (m: Match) => void,
  ) {
    this.map = match.map;
    this.rules = match.rules;
  }
  advance(i: Input) {
    if (this.match.result) return;
    for (const p of this.match.players) this.before.set(p.id, { ...p });
    const inputs = new Map([[this.id, i]]);
    if (this.bots) this.bots.step(inputs);
    else this.match.step(inputs);
    if (this.match.result) this.ended?.(this.match);
  }
  read(alpha: number) {
    const f = this.match.frame();
    return {
      ...f,
      players: f.players.map((p) => {
        const a = this.before.get(p.id);
        if (!a || a.life !== p.life) return p;
        const turn = p.yaw - a.yaw;
        return {
          ...p,
          x: a.x + (p.x - a.x) * alpha,
          y: a.y + (p.y - a.y) * alpha,
          z: a.z + (p.z - a.z) * alpha,
          yaw: a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * alpha,
        };
      }),
    };
  }
}
