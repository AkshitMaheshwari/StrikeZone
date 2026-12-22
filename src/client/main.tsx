import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Settings,
  Keyboard,
  Maximize,
  Volume2,
  VolumeX,
  X,
  ChevronRight,
  UserRound,
  Plus,
  LogIn,
  Crosshair,
  Play,
  ChevronsRight,
  Info,
  Pencil,
  Menu,
  Radio,
} from "lucide-react";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/teko/latin-700.css";
import "./style.css";
import { version } from "../../package.json";
import { maps, type Arena } from "../shared/maps";
import { training, type Frame, type Rules } from "../shared/match";
import { skirmish, levels, type Difficulty } from "../shared/bots";
import { Offline } from "./offline";
import { Loadout } from "./Loadout";
import type { Session } from "./engine";
import { Options, fullscreen } from "./Options";
import { usePrefs, get } from "./store";
import { cleanLoadout } from "../shared/core";
import { useRoom, leave } from "./online";
import { Entry, LobbyView } from "./Rooms";
const Board = lazy(() => import("./Game").then((m) => ({ default: m.Scores })));
import { sound, enable, music } from "./audio";
const Game = lazy(() => import("./Game"));
const about: Record<Arena, string> = {
  "Iron Yard": "Freight yard, warehouses, boxcars",
  "Dust Harbor": "Desert town, homes, rooftops",
  "Outpost Zero": "Army base, trenches, bunkers",
  "Hollow House": "Two-floor house, room to room",
};
function App() {
  const [panel, open] = useState(""),
    [offline, start] = useState<Session>(),
    [name, setName] = useState(localStorage.getItem("name") || "");
  const room = useRoom(),
    session = offline || room.game;
  useEffect(() => {
    if (room.lobby) open("");
  }, [!!room.lobby]);
  useEffect(() => {
    if (!room.lobby && !panel && room.error) open("Join room");
  }, [room.error]);
  useEffect(() => {
    if (!panel && !room.lobby && (room.error || room.busy)) leave();
  }, [panel]);
  const [bots, battle] = useState(true),
    [setup, change] = useState({
      count: 4,
      difficulty: "Normal" as Difficulty,
      minutes: 5,
      target: 25,
    }),
    [over, finish] = useState<{ frame: Frame; rules: Rules }>();
  const [map, pick] = useState<Arena>("Iron Yard"),
    master = usePrefs((p) => p.master),
    [online, network] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => network(navigator.onLine);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    const click = () => {
      enable();
      sound();
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", click);
    const id = setInterval(() => {
      if (!session) music();
    }, 900);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", click);
    };
  }, [session]);
  function practice() {
    const loadout = cleanLoadout(get().loadout);
    finish(undefined);
    if (bots) {
      const b = skirmish(map, name.trim(), loadout, setup);
      start(
        new Offline(b.match, b, (m) => {
          sound(420, 0.9);
          finish({ frame: m.frame(), rules: m.rules });
          start(undefined);
        }),
      );
    } else start(new Offline(training(map, name.trim(), loadout)));
    open("");
  }
  function multi(action: string) {
    if (!name.trim()) {
      const el = document.querySelector<HTMLInputElement>("#name")!;
      el.focus();
      el.reportValidity();
      return;
    }
    open(action);
  }
  return (
    <main
      onPointerMove={(e) => {
        if (session) return;
        e.currentTarget.style.setProperty(
          "--mx",
          (e.clientX / innerWidth - 0.5) * -10 + "px",
        );
        e.currentTarget.style.setProperty(
          "--my",
          (e.clientY / innerHeight - 0.5) * -7 + "px",
        );
      }}
    >
      {!session ? (
        <>
          <div className="art" />
          <div className="shade" />
          <div className="embers">
            {Array.from({ length: 18 }, (_, j) => (
              <i
                key={j}
                style={{
                  left: ((j * 37) % 100) + "%",
                  animationDelay: -j * 0.73 + "s",
                }}
              />
            ))}
          </div>
          <header>
            <div className="brand">
              <img src="/mark.svg" alt="" />
              Main menu
            </div>
            <nav>
              <button
                title={master ? "Mute" : "Unmute"}
                onClick={() => usePrefs.setState({ master: master ? 0 : 60 })}
              >
                {master ? <Volume2 /> : <VolumeX />}
              </button>
              <button title="Controls" onClick={() => open("Controls")}>
                <Keyboard />
                <span>Controls</span>
              </button>
              <button title="Settings" onClick={() => open("Settings")}>
                <Settings />
                <span>Settings</span>
              </button>
              <button title="Fullscreen" onClick={fullscreen}>
                <Maximize />
              </button>
            </nav>
          </header>
          <article>
            <h1>
              STRIKE<span>ZONE</span>
            </h1>
            <div className="alias">
              <label htmlFor="name">Display name</label>
              <div>
                <UserRound />
                <input
                  id="name"
                  required
                  pattern=".*\S.*"
                  autoComplete="nickname"
                  maxLength={18}
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    localStorage.setItem("name", e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") multi("Play");
                  }}
                />
                <Pencil size={16} />
              </div>
            </div>
            <button className="primary play" onClick={() => multi("Play")}>
              <Play fill="currentColor" />
              Play
              <ChevronsRight />
            </button>
            <div className="pair">
              <button onClick={() => multi("Create room")}>
                <Plus />
                Create room
              </button>
              <button onClick={() => multi("Join room")}>
                <LogIn />
                Join room
              </button>
            </div>
            <button className="practice" onClick={() => open("Practice mode")}>
              <Crosshair />
              Practice mode<span>Offline</span>
              <ChevronRight />
            </button>
          </article>
          <footer>
            <div>
              <i className={online ? "online" : ""} />
              {online ? "Online" : "Offline"}
              <em />V{version}
            </div>
            <span className="copyright">© 2026 Akshit Maheshwari</span>
            <button onClick={() => open("Credits")}>
              <Info /> Credits
            </button>
          </footer>
        </>
      ) : (
        <Suspense fallback={<div className="veil">Loading arena…</div>}>
          <Game
            session={session}
            settings={() => open("Settings")}
            hidden={!!panel}
            leave={() => {
              if (room.game) leave();
              start(undefined);
            }}
          />
        </Suspense>
      )}
      {room.game && room.error && <div className="notice">{room.error}</div>}
      {room.lobby && !session && !room.result && (
        <div className="veil">
          <section>
            <h2>Private lobby</h2>
            <LobbyView />
          </section>
        </div>
      )}
      {room.result && room.lobby && (
        <div className="veil">
          <div>
            <Suspense>
              <Board frame={room.result} rules={room.lobby.rules} />
            </Suspense>
            <button
              className="primary"
              onClick={() => useRoom.setState({ result: undefined })}
            >
              Return to lobby
            </button>
          </div>
        </div>
      )}
      {over && !session && !panel && (
        <div className="veil">
          <div className="result">
            <Suspense>
              <Board frame={over.frame} rules={over.rules} />
            </Suspense>
            <button className="primary" onClick={practice}>
              Play again
            </button>
            <button onClick={() => open("Loadout")}>Change weapons</button>
            <button onClick={() => finish(undefined)}>Main menu</button>
          </div>
        </div>
      )}
      {panel && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <section role="dialog" aria-label={panel}>
            <div className="heading">
              <h2>{panel}</h2>
              <button aria-label="Close" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {panel === "Practice mode" && (
              <>
                <div className="maps">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      className={v === bots ? "selected" : ""}
                      onClick={() => battle(v)}
                    >
                      {v ? "Team deathmatch" : "Target range"}
                    </button>
                  ))}
                </div>
                <p>
                  {bots
                    ? `${setup.count} v ${setup.count}: you${
                        setup.count > 1
                          ? ` and ${setup.count - 1} bot ${setup.count > 2 ? "teammates" : "teammate"}`
                          : ""
                      } against ${setup.count} enemy ${setup.count > 1 ? "bots" : "bot"}.`
                    : "Stationary targets that do not shoot back."}
                </p>
                {bots && (
                  <div className="options">
                    <label>
                      Enemy bots
                      <input
                        type="range"
                        min={1}
                        max={8}
                        value={setup.count}
                        onChange={(e) =>
                          change({ ...setup, count: +e.target.value })
                        }
                      />
                      <span>{setup.count}</span>
                    </label>
                    <label>
                      Difficulty
                      <select
                        value={setup.difficulty}
                        onChange={(e) =>
                          change({
                            ...setup,
                            difficulty: e.target.value as Difficulty,
                          })
                        }
                      >
                        {levels.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Kills to win
                      <select
                        value={setup.target}
                        onChange={(e) =>
                          change({ ...setup, target: +e.target.value })
                        }
                      >
                        {[10, 25, 50, 100].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Minutes
                      <select
                        value={setup.minutes}
                        onChange={(e) =>
                          change({ ...setup, minutes: +e.target.value })
                        }
                      >
                        {[3, 5, 10, 20].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                <div className="arenas">
                  {maps.map((m) => (
                    <button
                      key={m}
                      className={m === map ? "selected" : ""}
                      onClick={() => pick(m)}
                    >
                      {m}
                      <small>{about[m]}</small>
                    </button>
                  ))}
                </div>
                <button className="primary" onClick={() => open("Loadout")}>
                  Choose weapons <ChevronRight />
                </button>
              </>
            )}
            {panel === "Loadout" && (
              <>
                <Loadout />
                <div className="pair">
                  <button onClick={() => open("Practice mode")}>Back</button>
                  <button className="primary" onClick={practice}>
                    {bots ? "Start match" : "Start practice"} <ChevronRight />
                  </button>
                </div>
              </>
            )}
            {panel === "Settings" && (
              <>
                <Options />
                <button onClick={() => open("Controls")}>
                  <Keyboard />
                  Controls
                </button>
              </>
            )}
            {panel === "Controls" && <Options controls />}
            {(panel === "Create room" || panel === "Join room") && (
              <Entry name={name} create={panel === "Create room"} />
            )}
            {panel === "Credits" && (
              <>
                <p className="author">
                  <small>Created by</small>
                  Akshit Maheshwari
                </p>
                <p>
                  StrikeZone • Original maps, models and synthesized audio.
                  Built with Three.js, React and Cloudflare Workers. Menu
                  illustration generated with OpenAI. Barlow and Teko typefaces,
                  Lucide icons.
                </p>
                <a href="/notices.txt" target="_blank" rel="noreferrer">
                  Third-party licenses
                </a>
                <p>© 2026 Akshit Maheshwari. All rights reserved.</p>
              </>
            )}
            {panel === "Play" && (
              <>
                <p>Play a private match with friends, or warm up offline.</p>
                <button className="primary" onClick={() => open("Create room")}>
                  <Plus />
                  Create room
                </button>
                <button onClick={() => open("Join room")}>
                  <LogIn />
                  Join room
                </button>
                <button onClick={() => open("Practice mode")}>
                  <Crosshair />
                  Practice mode
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
