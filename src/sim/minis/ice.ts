import { Ball } from '../race';
import { Vec3, v3 } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Thin Ice: every tile you touch breaks a moment later. They freeze over again, but ever more slowly. */
export const ICE_GRID = 9;
export const ICE_TILE = 3;
/** From the first touch to the break. */
export const ICE_HOLDS = 0.75;

export class Ice extends Mini {
  readonly kind = 'last';
  /** When each tile was first touched, or -1 while it is whole. */
  touched: number[] = Array(ICE_GRID ** 2).fill(-1);

  constructor(seed: number, players = 4) {
    super(seed, players, { half: (ICE_GRID * ICE_TILE) / 2 }, 3);
  }

  protected packGame() {
    return this.touched;
  }
  protected unpackGame(next: () => number) {
    this.touched = this.touched.map(next);
  }

  tileAt(x: number, z: number): number {
    const [c, r] = [x, z].map((v) => Math.floor((v + this.area.half) / ICE_TILE));
    return c < 0 || r < 0 || c >= ICE_GRID || r >= ICE_GRID ? -1 : r * ICE_GRID + c;
  }
  middle(tile: number): Vec3 {
    const at = (k: number) => (k + 0.5) * ICE_TILE - this.area.half;
    return v3(at(tile % ICE_GRID), 0, at(Math.floor(tile / ICE_GRID)));
  }
  /** Seconds since a tile broke, below zero while it still holds, or null when nobody has touched it. */
  broken(tile: number): number | null {
    return this.touched[tile] < 0 ? null : this.time - this.touched[tile] - ICE_HOLDS;
  }
  /** How long a broken tile stays away. */
  get thaw(): number {
    return 2.6 + Math.max(0, this.time) * 0.17;
  }
  solid(x: number, z: number): boolean {
    const t = this.tileAt(x, z);
    return t >= 0 && (this.broken(t) ?? -1) < 0;
  }

  protected play() {
    for (const b of this.balls) {
      const t = b.grounded ? this.tileAt(b.p.x, b.p.z) : -1;
      if (t >= 0 && this.touched[t] < 0) this.touched[t] = this.time;
    }
    this.touched.forEach((at, i) => {
      if (at >= 0 && this.time - at > ICE_HOLDS + this.thaw) this.touched[i] = -1;
    });
  }

  protected comeback(b: Ball): Vec3 | null {
    const home = super.comeback(b)!;
    const whole = this.touched.flatMap((t, i) => (t < 0 ? [this.middle(i)] : []));
    return whole.length ? whole.reduce((p, q) => (flat(q, home) < flat(p, home) ? q : p)) : null;
  }

  think(b: Ball, brain: Brain): Wish {
    const here = this.tileAt(b.p.x, b.p.z);
    const left = here < 0 ? -1 : -(this.broken(here) ?? -ICE_HOLDS);
    if (brain.t <= 0 || !brain.goal || flat(brain.goal, b.p) < 0.8) {
      brain.t = brain.react * 0.7;
      let best = -Infinity;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        let s = brain.rng.range(0, 0.5 + brain.slip * 9);
        // Look three tiles ahead, the nearest counting most.
        for (const [d, w] of [[2.6, 3], [5, 1.6], [7.5, 0.8]]) {
          const [x, z] = [b.p.x + Math.sin(a) * d, b.p.z + Math.cos(a) * d];
          const t = this.tileAt(x, z);
          s += t < 0 ? -w * 1.6 : this.touched[t] < 0 ? w : -w;
          if (this.balls.some((o) => o !== b && o.state === 'racing' && Math.hypot(o.p.x - x, o.p.z - z) < 2.5)) s -= w * 0.4;
        }
        if (s <= best) continue;
        best = s;
        brain.goal = v3(b.p.x + Math.sin(a) * 4, 0, b.p.z + Math.cos(a) * 4);
      }
    }
    // Over a hole next, or about to be: jump for it.
    const next = this.solid(b.p.x + b.v.x * 0.16, b.p.z + b.v.z * 0.16);
    return { to: brain.goal, jump: b.grounded && (!next || left < 0.1) && Math.hypot(b.v.x, b.v.z) > 4 && !brain.rng.chance(brain.slip * 0.6) };
  }
}
