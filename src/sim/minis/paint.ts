import { Ball } from '../race';
import { Rng } from '../rng';
import { Vec3, v3 } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Paint Party: tiles take the color of whoever rolled over them last. */
export const PAINT_GRID = 11;
export const PAINT_TILE = 2.4;
const BUCKET_EVERY = 5;
const BUCKETS = 3;
const SPLASH = 4.4;
/** Tiles sent in one number: base 6 fits this many in a 32-bit float. */
const PER = 9;

export interface Bucket {
  id: number;
  p: Vec3;
}

export class Paint extends Mini {
  readonly kind = 'score';
  readonly limit = 45;
  /** Who each tile belongs to, or -1. */
  owner: number[] = Array(PAINT_GRID ** 2).fill(-1);
  buckets: Bucket[] = [];
  private poured = 0;

  constructor(seed: number, players = 4) {
    super(seed, players, { half: (PAINT_GRID * PAINT_TILE) / 2, walls: true }, 1, 13.5);
  }

  protected packGame() {
    const out = [this.poured, this.buckets.length, ...this.buckets.flatMap((b) => [b.id, b.p.x, b.p.z])];
    for (let i = 0; i < this.owner.length; i += PER) out.push(this.owner.slice(i, i + PER).reduceRight((n, o) => n * 6 + o + 1, 0));
    return out;
  }
  protected unpackGame(next: () => number) {
    this.poured = next();
    this.buckets = Array.from({ length: next() }, () => ({ id: next(), p: v3(next(), 0, next()) }));
    for (let i = 0; i < this.owner.length; i += PER) {
      let n = next();
      for (let k = 0; k < PER && i + k < this.owner.length; k++, n = Math.floor(n / 6)) this.owner[i + k] = (n % 6) - 1;
    }
  }

  tileAt(x: number, z: number): number {
    const [c, r] = [x, z].map((v) => Math.min(PAINT_GRID - 1, Math.max(0, Math.floor((v + this.area.half) / PAINT_TILE))));
    return r * PAINT_GRID + c;
  }
  middle(tile: number): Vec3 {
    const at = (k: number) => (k + 0.5) * PAINT_TILE - this.area.half;
    return v3(at(tile % PAINT_GRID), 0, at(Math.floor(tile / PAINT_GRID)));
  }

  protected play(dt: number) {
    if (this.time >= (this.poured + 1) * BUCKET_EVERY && this.poured < 8) {
      const rng = new Rng((this.seed ^ Math.imul(this.poured + 3, 0x9e3779b1)) >>> 0);
      if (this.buckets.length < BUCKETS) this.buckets.push({ id: this.poured, p: v3(rng.range(-10.7, 10.7), 0, rng.range(-10.7, 10.7)) });
      this.poured++;
    }
    for (const b of this.balls) {
      if (!b.grounded) continue;
      this.owner[this.tileAt(b.p.x, b.p.z)] = b.id;
      const k = this.buckets.findIndex((o) => flat(o.p, b.p) < b.stats.radius + 0.9);
      if (k < 0) continue;
      const [{ p }] = this.buckets.splice(k, 1);
      this.owner.forEach((_, i) => {
        if (flat(this.middle(i), p) < SPLASH) this.owner[i] = b.id;
      });
      this.events.push({ type: 'mini', what: 'splash', ball: b.id, p: { ...p } });
    }
    this.balls.forEach((b) => {
      const n = this.owner.filter((o) => o === b.id).length;
      if (n !== this.tally[b.id]) this.since[b.id] = this.time;
      this.tally[b.id] = n;
    });
    void dt;
  }

  think(b: Ball, brain: Brain): Wish {
    if (!brain.goal || flat(brain.goal, b.p) < 1 || brain.t <= 0) {
      brain.t = brain.rng.range(1.2, 2.2);
      let best = -Infinity;
      for (let k = 0; k < 14; k++) {
        const at = this.middle(brain.rng.int(0, this.owner.length - 1));
        const d = flat(at, b.p);
        if (d < 2) continue;
        // New tiles on the way there, for the time it takes.
        const steps = Math.ceil(d / PAINT_TILE);
        let fresh = 0;
        for (let i = 1; i <= steps; i++) {
          const o = this.owner[this.tileAt(b.p.x + ((at.x - b.p.x) * i) / steps, b.p.z + ((at.z - b.p.z) * i) / steps)];
          fresh += o === b.id ? 0 : o < 0 ? 1 : 1.2;
        }
        const s = fresh / (steps + 1.5) + brain.rng.range(0, 0.2 + brain.slip * 2);
        if (s > best) {
          best = s;
          brain.goal = at;
        }
      }
      const near = this.buckets.filter((o) => flat(o.p, b.p) < 12)[0];
      if (near && !brain.rng.chance(brain.slip * 3)) brain.goal = near.p;
    }
    return { to: brain.goal };
  }
}
