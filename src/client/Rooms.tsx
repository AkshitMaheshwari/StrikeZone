import { useState } from "react";
import { Copy, Crown, Users, ChevronRight } from "lucide-react";
import { defaults, modes, type Rules } from "../shared/match";
import { maps } from "../shared/maps";
import { useRoom, send, leave, join } from "./online";
import { Loadout } from "./Loadout";
function Fields({ r, set }: { r: Rules; set: (r: Rules) => void }) {
  function number(
    label: string,
    k: "limit" | "minutes" | "teamSize" | "delay" | "target",
    max: number,
    min = 1,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          required
          min={min}
          max={max}
          value={r[k] || ""}
          onChange={(e) => set({ ...r, [k]: +e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <label>
        Room name
        <input
          required
          maxLength={26}
          value={r.name}
          onChange={(e) => set({ ...r, name: e.target.value })}
        />
      </label>
      <label>
        Game mode
        <select
          value={r.mode}
          onChange={(e) => {
            const mode = e.target.value as Rules["mode"];
            set({
              ...r,
              mode,
              map: mode === modes[2] ? maps[2] : r.map,
              target: mode === modes[2] ? 100 : 25,
            });
          }}
        >
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Map
        <select
          value={r.map}
          onChange={(e) => set({ ...r, map: e.target.value as Rules["map"] })}
        >
          {maps.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <div className="fields">
        {number("Max players", "limit", 8, 2)}
        {number("Minutes", "minutes", 30)}
        {number(
          r.mode === modes[2] ? "Point limit" : "Kill limit",
          "target",
          500,
        )}
        {number("Respawn (s)", "delay", 12)}
        {r.mode !== modes[1] && (
          <>
            {number("Team size", "teamSize", 4)}
            <label>
              Friendly fire
              <input
                type="checkbox"
                checked={r.friendly}
                onChange={() => set({ ...r, friendly: !r.friendly })}
              />
            </label>
          </>
        )}
      </div>
    </>
  );
}
export function Entry({ name, create }: { name: string; create: boolean }) {
  const [r, set] = useState(defaults),
    [pw, password] = useState(""),
    [c, code] = useState(""),
    { busy, error } = useRoom();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void join(name, pw, c, create ? r : undefined);
      }}
    >
      {create ? (
        <Fields r={r} set={set} />
      ) : (
        <label>
          Room code
          <input
            required
            value={c}
            placeholder="ABC123"
            pattern="[A-Z0-9]{6}"
            maxLength={6}
            onChange={(e) => code(e.target.value.toUpperCase().trim())}
          />
        </label>
      )}
      <label>
        Password
        <input
          type="password"
          placeholder="Optional"
          maxLength={48}
          value={pw}
          onChange={(e) => password(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Connecting…" : create ? "Create room" : "Join room"}
        <ChevronRight />
      </button>
    </form>
  );
}
export function LobbyView() {
  const { lobby: l, id, error } = useRoom(),
    [edit, set] = useState<Rules>(),
    [copied, copy] = useState(false),
    [arm, weapons] = useState(false);
  if (!l) return null;
  const r = l.rules,
    host = l.host === id,
    me = l.members.find((m) => m.id === id),
    solo = r.mode === modes[1];
  if (edit && host)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send("settings", { rules: edit });
          set(undefined);
        }}
      >
        <Fields r={edit} set={set} />
        <button className="primary">Save settings</button>
        <button type="button" onClick={() => set(undefined)}>
          Cancel
        </button>
      </form>
    );
  if (arm)
    return (
      <>
        <Loadout />
        <button className="primary" onClick={() => weapons(false)}>
          Done
        </button>
      </>
    );
  return (
    <>
      <button
        className="code"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(l.code);
            copy(true);
            setTimeout(() => copy(false), 1500);
          } catch {
            window.prompt("Copy room code", l.code);
          }
        }}
      >
        <Copy />
        {copied ? "Copied" : l.code}
      </button>
      <p>
        {r.name} · {r.mode} · {r.map}
        <br />
        {r.minutes} min · Limit {r.target} · {r.delay}s respawn
        {!solo &&
          " · " +
            r.teamSize +
            " per side · Friendly fire " +
            (r.friendly ? "on" : "off")}
      </p>
      <strong>
        <Users size={16} />　{l.members.length} /{" "}
        {Math.min(r.limit, solo ? 8 : r.teamSize * 2)} players
      </strong>
      <div>
        {l.members.map((m) => (
          <div className="row" key={m.id}>
            <span>
              {m.id === l.host && <Crown size={15} />} {m.name}
              {m.id === id ? " (you)" : ""}
            </span>
            {!solo && (
              <b className={"team" + m.team}>
                {m.team === 1 ? "Alpha" : "Bravo"}
              </b>
            )}
            <span>
              {m.offline
                ? "Away"
                : m.id === l.host
                  ? "Host"
                  : m.ready
                    ? "Ready"
                    : "Waiting"}
            </span>
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <button onClick={() => weapons(true)}>Choose weapons</button>
      <div className="pair">
        {!solo && <button onClick={() => send("team")}>Switch team</button>}
        {host && <button onClick={() => set(r)}>Edit settings</button>}
      </div>
      {host ? (
        <button className="primary" onClick={() => send("start")}>
          Start match
        </button>
      ) : (
        <button className="primary" onClick={() => send("ready")}>
          {me?.ready ? "Unready" : "Ready"}
        </button>
      )}
      <button onClick={leave}>Leave room</button>
    </>
  );
}
