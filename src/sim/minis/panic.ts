import { Ball } from '../race';
import { Rng } from '../rng';
import { Vec3, v3 } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Color Panic: a color is called, and every other tile drops away. */
export const PANIC_GRID = 9;
export const PANIC_TILE = 3;
/** How many colors there are. Each has a shape too, so they can be told apart without color. */
export const PANIC_COLORS = 4;
const GONE = 1.5;
/** The new tiles can be seen this long before the next call. */
const PEEK = 0.5;

export interface Call {
  /** Seconds at which the tiles show, the color is called, the others drop and they come back. */
  show: number;
  call: number;
  drop: number;
  back: number;
  color: number;
  /** The color of every tile, row by row. */
  tiles: number[];
}

export class Panic extends Mini {
  readonly kind = 'last';
  private calls: Call[] = [];

  constructor(seed: number, players = 4) {
    super(seed, players, { half: (PANIC_GRID * PANIC_TILE) / 2 }, 3);
  }

  /** The n-th call. Everyone works out the same ones from the seed. */
  private call(n: number): Call {
    for (let k = this.calls.length; k <= n; k++) {
      const rng = new Rng((this.seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0);
      const show = k ? this.calls[k - 1].back : 0;
      const call = show + (k ? PEEK : 1);
      const drop = call + Math.max(0.8, 3.4 * 0.89 ** k);
      let color = rng.int(0, PANIC_COLORS - 1);
      if (k && color === this.calls[k - 1].color) color = (color + 1) % PANIC_COLORS;
      const safe = Math.max(1, Math.round(19 * 0.8 ** k));
      const spots = rng.shuffle(Array.from({ length: PANIC_GRID ** 2 }, (_, i) => i));
      const tiles: number[] = [];
      spots.forEach((s, i) => (tiles[s] = i < safe ? color : (color + 1 + (i % (PANIC_COLORS - 1))) % PANIC_COLORS));
      this.calls.push({ show, call, drop, back: drop + GONE, color, tiles });
    }
    return this.calls[n];
  }
  private get index(): number {
    let n = 0;
    while (this.call(n).back <= this.time) n++;
    return n;
  }
  get now(): Call {
    return this.call(this.index);
  }
  get gone(): boolean {
    return this.time >= this.now.drop;
  }

  tileAt(x: number, z: number): number {
    const [c, r] = [x, z].map((v) => Math.floor((v + this.area.half) / PANIC_TILE));
    return c < 0 || r < 0 || c >= PANIC_GRID || r >= PANIC_GRID ? -1 : r * PANIC_GRID + c;
  }
  middle(tile: number): Vec3 {
    const at = (k: number) => (k + 0.5) * PANIC_TILE - this.area.half;
    return v3(at(tile % PANIC_GRID), 0, at(Math.floor(tile / PANIC_GRID)));
  }
  solid(x: number, z: number): boolean {
    const t = this.tileAt(x, z);
    if (t < 0) return false;
    const c = this.now;
    return this.time < c.drop || c.tiles[t] === c.color;
  }

  protected play(dt: number) {
    const c = this.now;
    if (this.time >= c.call && this.time - dt < c.call) this.events.push({ type: 'mini', what: 'call', ball: -1, p: v3() });
    if (this.time >= c.drop && this.time - dt < c.drop) this.events.push({ type: 'mini', what: 'drop', ball: -1, p: v3() });
  }
  protected comeback(b: Ball): Vec3 | null {
    // Not onto a floor that is gone or about to go.
    const c = this.now;
    return this.time > c.call + 0.3 ? null : super.comeback(b);
  }

  think(b: Ball, brain: Brain): Wish {
    const c = this.now;
    if (this.time < c.call) return { to: v3(b.p.x * 0.6, 0, b.p.z * 0.6) };
    const n = this.index;
    if (brain.key !== n) {
      // Takes a moment to spot the nearest one, and is sometimes sure of the wrong one.
      brain.key = n;
      brain.t = brain.react * brain.rng.range(0.7, 1.5);
      brain.wrong = brain.rng.chance(brain.slip);
      const want = brain.wrong ? (c.color + 1) % PANIC_COLORS : c.color;
      let best = Infinity;
      c.tiles.forEach((t, i) => {
        const at = this.middle(i);
        const d = flat(at, b.p) * brain.rng.range(0.8, 1.3);
        if (t !== want || d >= best) return;
        best = d;
        const off = () => brain.rng.range(-0.7, 0.7);
        brain.goal = v3(at.x + off(), 0, at.z + off());
      });
    }
    return { to: brain.t > 0 ? null : brain.goal };
  }
}
