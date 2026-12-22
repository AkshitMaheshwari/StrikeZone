import { create } from "zustand";
import { starter } from "../shared/core";
export const bindings = {
  Forward: "KeyW",
  Back: "KeyS",
  Left: "KeyA",
  Right: "KeyD",
  Jump: "Space",
  Sprint: "ShiftLeft",
  Crouch: "KeyC",
  Reload: "KeyR",
  Use: "KeyE",
  Scores: "Tab",
  Rifle: "Digit1",
  Pistol: "Digit2",
  SMG: "Digit3",
  Sniper: "Digit4",
};
const prefs = {
  sensitivity: 1,
  fov: 78,
  quality: "Auto",
  resolution: 100,
  fps: 120,
  master: 60,
  effects: 75,
  music: 10,
  bob: true,
  shake: true,
  color: "#ffffff",
  size: 9,
  loadout: starter,
  keys: bindings,
};
export type Prefs = typeof prefs;
export const usePrefs = create<Prefs>(() => {
  try {
    const saved = JSON.parse(localStorage.getItem("prefs") || "{}");
    // Bindings added since the last visit keep their defaults.
    return { ...prefs, ...saved, keys: { ...bindings, ...saved.keys } };
  } catch {
    return prefs;
  }
});
usePrefs.subscribe((v) => localStorage.setItem("prefs", JSON.stringify(v)));
export const get = usePrefs.getState;
