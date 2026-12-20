import { useState } from "react";
import { bindings, usePrefs, type Prefs } from "./store";
export function Options({ controls = false }: { controls?: boolean }) {
  const p = usePrefs(),
    [key, bind] = useState<keyof typeof bindings>();
  const set = usePrefs.setState;
  function slider(
    label: string,
    k: keyof Prefs,
    min: number,
    max: number,
    step = 1,
  ) {
    return (
      <label key={k}>
        {label}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number(p[k])}
          onChange={(e) => set({ [k]: +e.target.value })}
        />
        <span>{String(p[k])}</span>
      </label>
    );
  }
  if (controls)
    return (
      <>
        <p>
          Mouse to look · Left click to fire · Right click to aim · Esc to pause
          · Ctrl to crouch
        </p>
        <div className="bindings">
          {Object.entries(p.keys).map(([k, v]) => (
            <button
              key={k}
              onClick={() => bind(k as keyof typeof bindings)}
              onBlur={() => bind(undefined)}
              onKeyDown={(e) => {
                if (!key) return;
                e.preventDefault();
                const keys = { ...p.keys };
                const prev = (
                  Object.keys(keys) as (keyof typeof bindings)[]
                ).find((x) => keys[x] === e.code);
                if (e.code !== "Escape") {
                  if (prev) keys[prev] = keys[key];
                  keys[key] = e.code;
                  set({ keys });
                }
                bind(undefined);
              }}
            >
              {k}
              <b>{key === k ? "Press key" : v.replace(/Key|Digit/, "")}</b>
            </button>
          ))}
        </div>
        <button onClick={() => set({ keys: bindings })}>
          Restore defaults
        </button>
      </>
    );
  return (
    <div className="options">
      {slider("Sensitivity", "sensitivity", 0.1, 3, 0.1)}
      {slider("Field of view", "fov", 55, 108)}
      <label>
        Graphics
        <select
          value={p.quality}
          onChange={(e) => set({ quality: e.target.value })}
        >
          {["Auto", "Low", "Medium", "High"].map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
      </label>
      {slider("Resolution %", "resolution", 50, 125, 5)}
      {slider("FPS limit", "fps", 30, 240, 15)}
      {slider("Master volume", "master", 0, 100)}
      {slider("Effects", "effects", 0, 100)}
      {slider("Music", "music", 0, 100)}
      {slider("Crosshair size", "size", 5, 18)}
      <label>
        Crosshair color
        <input
          type="color"
          value={p.color}
          onChange={(e) => set({ color: e.target.value })}
        />
      </label>
      <label>
        Camera shake
        <input
          type="checkbox"
          checked={p.shake}
          onChange={() => set({ shake: !p.shake })}
        />
      </label>
      <label>
        Head bob
        <input
          type="checkbox"
          checked={p.bob}
          onChange={() => set({ bob: !p.bob })}
        />
      </label>
      <button onClick={fullscreen}>Toggle fullscreen</button>
    </div>
  );
}
export function fullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.();
}
