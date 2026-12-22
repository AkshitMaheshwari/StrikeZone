import type { Level, Point } from "./maps";
// Ground-level walking grid with one-metre cells.
export class Nav {
  w: number;
  d: number;
  open: Uint8Array;
  cells: number[] = [];
  constructor(public map: Level) {
    const [hw, hd] = map.size;
    this.w = hw * 2;
    this.d = hd * 2;
    const free = new Uint8Array(this.w * this.d).fill(1);
    for (let c = 0; c < free.length; c++) {
      const [x, z] = this.center(c);
      if (
        map.boxes.some(
          (b) =>
            b.y < 1.85 &&
            b.y + b.h > 0.39 &&
            Math.abs(x - b.x) < b.w / 2 + 0.4 &&
            Math.abs(z - b.z) < b.d / 2 + 0.4,
        )
      )
        free[c] = 0;
    }
    // Keep only what can be reached on foot from a spawn.
    this.open = new Uint8Array(free.length);
    const queue = [this.index(...map.spawns[0])];
    this.open[queue[0]] = 1;
    for (let c = queue.pop(); c !== undefined; c = queue.pop()) {
      this.cells.push(c);
      for (const n of [c - 1, c + 1, c - this.w, c + this.w])
        if (free[n] && !this.open[n] && this.adjacent(c, n)) {
          this.open[n] = 1;
          queue.push(n);
        }
    }
  }
  adjacent(a: number, b: number) {
    return Math.abs((a % this.w) - (b % this.w)) <= 1;
  }
  center(c: number): Point {
    return [
      (c % this.w) + 0.5 - this.w / 2,
      Math.floor(c / this.w) + 0.5 - this.d / 2,
    ];
  }
  index(x: number, z: number) {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor(x + this.w / 2))),
      j = Math.max(0, Math.min(this.d - 1, Math.floor(z + this.d / 2)));
    return j * this.w + i;
  }
  free(x: number, z: number) {
    return !!this.open[this.index(x, z)];
  }
  nearest(x: number, z: number) {
    const c = this.index(x, z);
    if (this.open[c]) return c;
    let best = this.cells[0],
      far = Infinity;
    for (const n of this.cells) {
      const [a, b] = this.center(n),
        d = (a - x) ** 2 + (b - z) ** 2;
      if (d < far) {
        far = d;
        best = n;
      }
    }
    return best;
  }
  // Straight walk between two points without touching a closed cell.
  clear(a: Point, b: Point) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz) || 1,
      sx = (-dz / len) * 0.3,
      sz = (dx / len) * 0.3;
    for (let t = 0; t <= len; t += 0.25) {
      const x = a[0] + (dx * t) / len,
        z = a[1] + (dz * t) / len;
      if (!this.free(x + sx, z + sz) || !this.free(x - sx, z - sz))
        return false;
    }
    return true;
  }
  /**
   * A* over the grid. Each call makes random 5 m patches more expensive, so
   * the same trip rarely takes the same route twice.
   */
  path(from: Point, to: Point, rng = Math.random): Point[] {
    const { w, open } = this,
      start = this.nearest(...from),
      goal = this.nearest(...to),
      [gx, gz] = this.center(goal);
    const patch = Array.from({ length: 512 }, () => 1 + rng() * rng() * 3);
    const cost = new Float32Array(open.length).fill(Infinity),
      came = new Int32Array(open.length).fill(-1),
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
    const done = new Uint8Array(open.length),
      hw = w / 2 - 0.5,
      hd = this.d / 2 - 0.5;
    while (heap.length) {
      const [, c] = pop();
      if (c === goal) break;
      if (done[c]) continue;
      done[c] = 1;
      const col = c % w,
        row = (c - col) / w;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const n = c + dx + dz * w;
          if (!open[n] || done[n] || col + dx < 0 || col + dx >= w) continue;
          // Do not cut corners.
          if (dx && dz && (!open[c + dx] || !open[c + dz * w])) continue;
          const x = col + dx - hw,
            z = row + dz - hd,
            rough = patch[(Math.floor(x / 5) * 31 + Math.floor(z / 5)) & 511],
            next = cost[c] + (dx && dz ? 1.414 : 1) * rough;
          if (next >= cost[n]) continue;
          cost[n] = next;
          came[n] = c;
          push([next + Math.sqrt((x - gx) ** 2 + (z - gz) ** 2), n]);
        }
    }
    if (goal !== start && came[goal] < 0) return [];
    const cells: Point[] = [];
    for (let c = goal; c >= 0; c = came[c]) cells.unshift(this.center(c));
    // Pull the string tight over short stretches.
    const out: Point[] = [];
    for (let i = 0; i < cells.length - 1;) {
      let j = Math.min(cells.length - 1, i + 7);
      while (j > i + 1 && !this.clear(cells[i], cells[j])) j--;
      out.push(cells[j]);
      i = j;
    }
    return out.length ? out : cells;
  }
}
