import { useEffect, useRef, useState } from "react";
import { run, type Session, type HUD } from "./engine";
import { held } from "../shared/core";
import { usePrefs } from "./store";
import type { Frame, Rules } from "../shared/match";
export function Scores({ frame: f, rules }: { frame: Frame; rules: Rules }) {
  return (
    <div className="scores">
      <h2>{f.result || rules.mode}</h2>
      <table>
        <thead>
          <tr>
            {["Operator", "Team", "K", "D", "Score", "K/D", "Ping"].map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...f.players]
            .sort((a, b) => b.score - a.score)
            .map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>
                  {rules.mode === "Free for All"
                    ? "—"
                    : p.team === 1
                      ? "Alpha"
                      : "Bravo"}
                </td>
                <td>{p.kills}</td>
                <td>{p.deaths}</td>
                <td>{p.score}</td>
                <td>{(p.kills / Math.max(1, p.deaths)).toFixed(2)}</td>
                <td>{p.ping}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
export default function Game({
  session: s,
  leave,
  settings,
  hidden,
}: {
  session: Session;
  leave: () => void;
  settings: () => void;
  hidden: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    engine = useRef<ReturnType<typeof run> | null>(null);
  const [h, set] = useState<HUD>(),
    [paused, pause] = useState(false),
    [error, fail] = useState(false),
    prefs = usePrefs();
  useEffect(() => {
    try {
      engine.current = run(ref.current!, s, set, pause);
    } catch (e) {
      console.error(e);
      fail(true);
    }
    return () => engine.current?.dispose();
  }, [s]);
  const entered = useRef(false);
  const p = h?.me,
    f = h?.frame,
    n = p?.gun ?? 0,
    range = s.practice && !s.bots,
    solo = s.rules.mode === "Free for All";
  return (
    <div className="game">
      <canvas ref={ref} />
      {p && f && h && (
        <div className={"hud " + (h.hurt ? "hurt" : "")}>
          <div className="stats">
            {h.fps} FPS　{p.ping} MS
          </div>
          <div className="timer">
            {range ? (
              "Target range • " + s.map.name
            ) : (
              <>
                <b className="team1">{solo ? p.kills : f.scores[0]}</b>　
                {new Date(Math.ceil(f.remaining) * 1000)
                  .toISOString()
                  .slice(14, 19)}
                　
                <b className="team2">
                  {solo
                    ? Math.max(...f.players.map((v) => v.kills))
                    : f.scores[1]}
                </b>
              </>
            )}
            {s.rules.mode === "Conquest" && (
              <div>
                {f.zones.map((z, i) => (
                  <span key={i} className={"zone team" + z.owner}>
                    {"ABC"[i]}{" "}
                    {z.contested
                      ? "⚔"
                      : Math.floor(Math.abs(z.value) / 1.2) + "%"}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="feed">
            {h.feed.map((x, j) => (
              <div key={j}>{x}</div>
            ))}
          </div>
          {h.markers.map((m, j) => (
            <span
              key={j}
              className={"marker team" + m.team}
              style={{ left: m.x + "%", top: m.y + "%" }}
            >
              {m.label}
            </span>
          ))}
          {held(p).scope && p.aim > 0.85 && <div className="scope" />}
          {held(p).optic && p.aim > 0.85 && (
            <div className="optic">
              <i />
            </div>
          )}
          <div
            className="reticle"
            style={{
              color: prefs.color,
              opacity: held(p).optic && p.aim > 0.85 ? 0 : 1,
              fontSize: prefs.size * 3 + (p.cool > 0 ? 8 : 0) - p.aim * 5,
            }}
          >
            +
          </div>
          {h.hit && (
            <div className="hit">
              ×<small>{h.hit === "Eliminated" && h.hit}</small>
            </div>
          )}
          {h.hint && <div className="hint">{h.hint}</div>}
          <div className="health">
            + {p.hp}{" "}
            <small>
              HP　 /　{p.kills} KILLS　{p.score} PTS
            </small>
          </div>
          <div className="ammo">
            <small>{held(p).name}　</small>
            {p.ammo[n]} <small>/ {p.reserve[n]}</small>
          </div>
          <div className="status">
            {!p.hp
              ? "Respawn in " + Math.ceil(p.dead)
              : p.reload
                ? "Reloading"
                : p.protect
                  ? "Spawn protection"
                  : p.crouch
                    ? "Crouched"
                    : ""}
          </div>
          {h.tab && (
            <div className="veil">
              <Scores frame={f} rules={s.rules} />
            </div>
          )}
        </div>
      )}
      <div className="touch">
        {[
          "Fire",
          "Aim",
          "Jump",
          "Crouch",
          "Reload",
          "Use",
          "Switch",
          "Pause",
        ].map((k) => (
          <button
            key={k}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              engine.current?.action(k, true);
            }}
            onLostPointerCapture={() => engine.current?.action(k, false)}
          >
            {k}
          </button>
        ))}
      </div>
      {((paused && !hidden) || error) && (
        <div className="veil">
          <section>
            <h2>{error ? "WebGL 2 required" : s.map.name}</h2>
            <p>
              {error
                ? "Enable hardware acceleration and use a WebGL 2 browser."
                : s.practice
                  ? (range
                      ? "Target range"
                      : `Bot match • first team to ${s.rules.target} kills`) +
                    " • WASD to move, mouse to aim, 1–4 to switch weapons, E for doors, C to crouch or stand. Red barrels explode. Step on a glowing pad to launch onto the roofs. Press Esc to pause."
                  : "The match continues while this menu is open."}
            </p>
            {!error && (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    entered.current = true;
                    engine.current?.resume();
                  }}
                >
                  {entered.current ? "Resume" : "Enter arena"}
                </button>
                <button onClick={settings}>Settings</button>
              </>
            )}
            <button onClick={leave}>
              Leave {s.practice ? "practice" : "room"}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
