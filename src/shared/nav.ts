import type { Box, Level } from "./maps";
// [x, z] or [x, z, y].
export type Spot = readonly number[];
const reach = 0.34,
  climb = 0.385,
  tall = 1.8;
/**
 * Walking graph on a one-metre grid, with one node per floor in each column.
 * It is grown from a spawn by walking, so every node can be reached on foot.
 * Doors are treated as open because bots open them.
 */
export class Nav {
  w: number;
  d: number;
  x: number[] = [];
  z: number[] = [];
  y: number[] = [];
  links: number[][] = [];
  columns: number[][];
  near: Box[][];
  cells: number[] = [];
  constructor(public map: Level) {
    const [hw, hd] = map.size;
    this.w = hw * 2;
    this.d = hd * 2;
    const n = this.w * this.d;
    this.columns = Array.from({ length: n }, () => []);
    this.near = Array.from({ length: n }, () => []);
    const fixed = map.boxes.concat(
      map.props.filter((p) => p.kind === "barrel").map((p) => p.box),
    );
    for (const b of fixed) {
      const m = reach + 0.51;
      for (
        let i = Math.max(0, Math.floor(b.x - b.w / 2 - m + hw));
        i <= Math.min(this.w - 1, Math.floor(b.x + b.w / 2 + m + hw));
        i++
      )
        for (
          let j = Math.max(0, Math.floor(b.z - b.d / 2 - m + hd));
          j <= Math.min(this.d - 1, Math.floor(b.z + b.d / 2 + m + hd));
          j++
        )
          this.near[j * this.w + i].push(b);
    }
    const [sx, sz] = map.spawns[0];
    this.node(this.column(sx, sz), 0);
    for (let c = 0; c < this.x.length; c++) {
      this.cells.push(c);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const x = this.x[c] + dx,
            z = this.z[c] + dz;
          if (Math.abs(x) > hw || Math.abs(z) > hd) continue;
          const y = this.walk(this.x[c], this.z[c], this.y[c], x, z);
          if (y >= 0) this.links[c].push(this.node(this.column(x, z), y));
        }
    }
  }
  node(col: number, y: number) {
    for (const c of this.columns[col])
      if (Math.abs(this.y[c] - y) < 0.12) return c;
    const c = this.x.push((col % this.w) + 0.5 - this.w / 2) - 1;
    this.z.push(Math.floor(col / this.w) + 0.5 - this.d / 2);
    this.y.push(y);
    this.links.push([]);
    this.columns[col].push(c);
    return c;
  }
  column(x: number, z: number) {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor(x + this.w / 2))),
      j = Math.max(0, Math.min(this.d - 1, Math.floor(z + this.d / 2)));
    return j * this.w + i;
  }
  center(c: number): [number, number, number] {
    return [this.x[c], this.z[c], this.y[c]];
  }
  // Floor height after stepping to a point from height y, or -1 if blocked.
  stand(x: number, z: number, y: number) {
    const near = this.near[this.column(x, z)];
    let top = 0;
    for (const b of near) {
      const t = b.y + b.h;
      if (
        t > top &&
        t <= y + climb &&
        Math.abs(x - b.x) < b.w / 2 + reach &&
        Math.abs(z - b.z) < b.d / 2 + reach
      )
        top = t;
    }
    for (const b of near)
      if (
        b.y < Math.max(top, y) + tall &&
        b.y + b.h > top + 0.001 &&
        Math.abs(x - b.x) < b.w / 2 + reach &&
        Math.abs(z - b.z) < b.d / 2 + reach
      )
        return -1;
    return top;
  }
  // Follows a straight line on foot. Drops of up to 4.5 m are allowed.
  walk(x: number, z: number, y: number, tx: number, tz: number) {
    const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.2),
      from = y;
    for (let i = 1; i <= n; i++) {
      y = this.stand(x + ((tx - x) * i) / n, z + ((tz - z) * i) / n, y);
      if (y < 0 || from - y > 4.5) return -1;
    }
    return y;
  }
  free(x: number, z: number, y = 0) {
    return this.columns[this.column(x, z)].some(
      (c) => Math.abs(this.y[c] - y) < 0.6,
    );
  }
  nearest(x: number, z: number, y = 0) {
    let best = 0,
      far = Infinity;
    const here = this.columns[this.column(x, z)];
    for (const c of here.length ? here : this.cells) {
      const d =
        (this.x[c] - x) ** 2 + (this.z[c] - z) ** 2 + 4 * (this.y[c] - y) ** 2;
      if (d < far) {
        far = d;
        best = c;
      }
    }
    return best;
  }
  /**
   * A* over the graph. Each call makes random 5 m patches more expensive, so
   * the same trip rarely takes the same route twice.
   */
  path(from: Spot, to: Spot, rng = Math.random): Spot[] {
    const start = this.nearest(from[0], from[1], from[2]),
      goal = this.nearest(to[0], to[1], to[2]),
      { x: X, z: Z, y: Y } = this,
      n = X.length;
    const patch = Array.from({ length: 512 }, () => 1 + rng() * rng() * 3);
    const cost = new Float32Array(n).fill(Infinity),
      came = new Int32Array(n).fill(-1),
      done = new Uint8Array(n),
      heap: [number, number][] = [[0, start]];
    cost[start] = 0;
    function push(v: [number, number]) {
      let i = heap.push(v) - 1;
      while (i) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= v[0]) break;
        heap[i] = heap[up];
        i = up;
      }
      heap[i] = v;
    }
    function pop() {
      const top = heap[0],
        v = heap.pop()!;
      if (!heap.length) return top;
      let i = 0;
      for (;;) {
        let j = i * 2 + 1;
        if (j >= heap.length) break;
        if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
        if (heap[j][0] >= v[0]) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = v;
      return top;
    }
    while (heap.length) {
      const c = pop()[1];
      if (c === goal) break;
      if (done[c]) continue;
      done[c] = 1;
      for (const k of this.links[c]) {
        if (done[k]) continue;
        const rough =
            patch[
              (Math.floor(X[k] / 5) * 31 +
                Math.floor(Z[k] / 5) +
                (Y[k] > 2 ? 97 : 0)) &
                511
            ],
          next = cost[c] + (X[k] !== X[c] && Z[k] !== Z[c] ? 1.414 : 1) * rough;
        if (next >= cost[k]) continue;
        cost[k] = next;
        came[k] = c;
        push([
          next + Math.sqrt((X[k] - X[goal]) ** 2 + (Z[k] - Z[goal]) ** 2),
          k,
        ]);
      }
    }
    if (goal !== start && came[goal] < 0) return [];
    const route: number[] = [];
    for (let c = goal; c >= 0; c = came[c]) route.push(c);
    route.reverse();
    // Pull the string tight over short stretches.
    const out: Spot[] = [];
    for (let i = 0; i < route.length - 1;) {
      const a = route[i];
      let j = Math.min(route.length - 1, i + 7);
      while (j > i + 1) {
        const b = route[j],
          y = this.walk(X[a], Z[a], Y[a], X[b], Z[b]);
        if (Math.abs(y - Y[b]) < 0.12) break;
        j--;
      }
      out.push(this.center(route[j]));
      i = j;
    }
    return out.length ? out : [this.center(goal)];
  }
}
