import { get } from "./store";
let ctx: AudioContext | undefined, noise: AudioBuffer;
export function enable() {
  if (!ctx) {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
}
export function sound(
  f = 600,
  d = 0.07,
  vol = 0.18,
  pan = 0,
  delay = 0,
  music = false,
) {
  if (!ctx) return;
  const c = ctx,
    g = c.createGain(),
    p = c.createStereoPanner(),
    t = c.currentTime + delay;
  p.pan.value = Math.max(-1, Math.min(1, pan));
  g.gain.setValueAtTime(
    0.0001 +
      (vol * get().master * (music ? get().music : get().effects)) / 10000,
    t,
  );
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  g.connect(p).connect(c.destination);
  if (f < 0) {
    const n = c.createBufferSource();
    n.buffer = noise;
    const filter = c.createBiquadFilter();
    filter.frequency.value = -f;
    n.connect(filter).connect(g);
    n.start(t);
    n.stop(t + d);
  } else {
    const o = c.createOscillator();
    o.type = music ? "sine" : "triangle";
    o.frequency.value = f;
    o.frequency.exponentialRampToValueAtTime(f * (music ? 1 : 0.52), t + d);
    o.connect(g);
    o.start(t);
    o.stop(t + d);
  }
}
export function shot(f: number, v = 1, pan = 0) {
  sound(-f * 18, 0.24, v * 0.65, pan);
  sound(f, 0.26, 0.75 * v, pan);
  sound(-700, 0.38, v * 0.35, pan, 0.04);
}
let beat = 0;
export function music() {
  sound([55, 82, 110, 73, 55, 98, 82, 65][beat++ % 8], 1.8, 0.35, 0, 0, true);
}
