import { lazy, Suspense, useState } from "react";
import { cleanLoadout, guns, slots } from "../shared/core";
import { usePrefs } from "./store";
import { send } from "./online";
const Preview = lazy(() => import("./Preview"));
type Gun = (typeof guns)[number];
const most = (f: (g: Gun) => number) => Math.max(...guns.map(f));
const rows: [string, (g: Gun) => number][] = [
  ["Damage", (g) => g.damage / 110],
  ["Fire rate", (g) => Math.sqrt(g.rate / most((g) => g.rate))],
  ["Range", (g) => (g.range * g.far) / most((g) => g.range * g.far)],
  // Scoped guns are judged by their aimed shots, where spread nearly vanishes.
  ["Accuracy", (g) => 1 - (g.scope ? g.spread * 0.04 : g.spread) / 0.034],
  ["Control", (g) => 1 - g.recoil / 4.6],
  ["Mobility", (g) => (g.speed - 0.68) / (1.14 - 0.68)],
  ["Reload", (g) => 1 - (g.reload - 1) / 2.6],
];
export function Loadout() {
  const saved = usePrefs((p) => p.loadout),
    loadout = cleanLoadout(saved),
    [slot, view] = useState(0),
    id = loadout[slot],
    g = guns[id];
  function choose(n: number) {
    const next = loadout.map((v, j) => (j === slot ? n : v));
    usePrefs.setState({ loadout: next });
    // Ignored unless connected to a lobby.
    send("loadout", { loadout: next });
  }
  return (
    <div className="loadout">
      <div className="slots">
        {slots.map((s, j) => (
          <button
            type="button"
            key={s}
            className={j === slot ? "selected" : ""}
            onClick={() => view(j)}
          >
            <small>
              {j + 1} · {s}
            </small>
            {guns[loadout[j]].name}
          </button>
        ))}
      </div>
      <Suspense fallback={<div className="preview" />}>
        <Preview id={id} />
      </Suspense>
      <div className="choices">
        {[0, 1, 2].map((j) => {
          const n = slot * 3 + j;
          return (
            <button
              type="button"
              key={n}
              aria-pressed={n === id}
              className={n === id ? "selected" : ""}
              onClick={() => choose(n)}
            >
              {guns[n].name}
            </button>
          );
        })}
      </div>
      <p>{g.about}</p>
      <div className="bars">
        {rows.map(([label, f]) => (
          <div key={label}>
            <span>{label}</span>
            <i>
              <b
                style={{
                  width: Math.max(4, Math.min(100, f(g) * 100)) + "%",
                }}
              />
            </i>
          </div>
        ))}
        <div>
          <span>Magazine</span>
          <strong>{g.mag} rounds</strong>
        </div>
      </div>
    </div>
  );
}
