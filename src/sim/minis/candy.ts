import { Ball } from '../race';
import { Rng } from '../rng';
import { addScaled, v3 } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Candy Rain: catch sweets, dodge bombs. */
export type Sweet = 'candy' | 'star' | 'bomb';
export interface Falling {
  kind: Sweet;
  x: number;
  z: number;
  /** When it lands. */
  at: number;
}
/** How long the shadow gives it away, and how long a sweet lies there. */
export const CANDY_FALL = 1.5;
export const CANDY_LIES = 4.5;
export const CANDY_HIGH = 20;
export const CANDY_BLAST = 3.4;
const WORTH = { candy: 1, star: 3 };
const SPILL = 3;

export class Candy extends Mini {
  readonly kind = 'score';
  readonly limit = 45;
  /** Everything that will fall, in order. The same for everyone, from the seed. */
  readonly falling: Falling[] = [];
  readonly taken: boolean[] = [];

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 13.5, walls: true });
    const rng = new Rng(seed ^ 0xca4d1);
    // Comes down ever thicker.
    for (let t = CANDY_FALL + 0.3; t < this.limit - 0.6; t += 0.44 - 0.25 * (t / this.limit)) {
      const roll = rng.next();
      const kind = roll < 0.09 ? 'star' : roll < 0.09 + (t < 6 ? 0.1 : 0.27) ? 'bomb' : 'candy';
      this.falling.push({ kind, x: rng.range(-12, 12), z: rng.range(-12, 12), at: t });
    }
  }

  /** Indexes of what is in the air or on the floor now. */
  get shown(): number[] {
    return this.falling.flatMap((f, i) => (!this.taken[i] && f.at - CANDY_FALL < this.time && this.time < f.at + (f.kind === 'bomb' ? 0 : CANDY_LIES) ? [i] : []));
  }

  protected packGame() {
    // What has long gone does not matter any more.
    const recent = this.falling.flatMap((f, i) => (this.taken[i] && f.at + CANDY_LIES > this.time - 1 ? [i] : []));
    return [recent.length, ...recent];
  }
  protected unpackGame(next: () => number) {
    this.taken.length = 0;
    for (let n = next(); n > 0; n--) this.taken[next()] = true;
  }

  protected play(dt: number) {
    for (const i of this.shown) {
      const f = this.falling[i];
      if (f.kind === 'bomb') continue;
      const y = Math.max(0.6, ((f.at - this.time) / CANDY_FALL) * CANDY_HIGH);
      const b = this.balls.find((o) => o.reelT < 0.3 && Math.hypot(o.p.x - f.x, o.p.y - y, o.p.z - f.z) < o.stats.radius + 0.85);
      if (!b) continue;
      this.taken[i] = true;
      this.gain(b, WORTH[f.kind], v3(f.x, y, f.z));
    }
    for (const f of this.falling) {
      if (f.kind !== 'bomb' || f.at > this.time || f.at <= this.time - dt) continue;
      this.events.push({ type: 'blast', p: v3(f.x, 0.8, f.z), owner: -1 });
      for (const b of this.balls) {
        const d = Math.hypot(b.p.x - f.x, b.p.y - 0.8, b.p.z - f.z) || 1;
        if (d > CANDY_BLAST + b.stats.radius * 0.5) continue;
        addScaled(b.v, v3((b.p.x - f.x) / d, 0, (b.p.z - f.z) / d), 16);
        b.v.y = 9;
        b.grounded = false;
        b.reelT = 0.8;
        this.gain(b, -SPILL);
      }
    }
  }

  think(b: Ball, brain: Brain): Wish {
    if (brain.t <= 0) {
      brain.t = brain.react * brain.rng.range(0.5, 1);
      brain.goal = null;
      let best = 0;
      const bombs = this.shown.map((i) => this.falling[i]).filter((f) => f.kind === 'bomb');
      const risky = (p: { x: number; z: number }, when: number) => bombs.some((f) => flat(f, p) < CANDY_BLAST + 0.9 && f.at - this.time < when + 0.7);
      const heedless = brain.rng.chance(brain.slip * 1.5);
      for (const i of this.shown) {
        const f = this.falling[i];
        if (f.kind === 'bomb') continue;
        const d = flat(f, b.p);
        const when = Math.max(d / 11, f.at - this.time);
        if (!heedless && risky(f, when)) continue;
        // Someone else is closer.
        const beaten = this.balls.some((o) => o !== b && flat(f, o.p) < d - 1.5) ? 0.4 : 1;
        const s = ((WORTH[f.kind] * beaten) / (when + 0.5)) * brain.rng.range(0.7, 1.3);
        if (s > best) {
          best = s;
          brain.goal = v3(f.x, 0, f.z);
        }
      }
      const over = bombs.find((f) => flat(f, b.p) < CANDY_BLAST + 0.9);
      if (over && !heedless) {
        const d = flat(over, b.p) || 1;
        const lim = this.area.half - 1.5;
        const to = v3(over.x + ((b.p.x - over.x) / d) * 6, 0, over.z + ((b.p.z - over.z) / d) * 6);
        // Backed into a wall: along it instead.
        if (Math.abs(to.x) > lim) to.z += (over.z > 0 ? -1 : 1) * 4;
        if (Math.abs(to.z) > lim) to.x += (over.x > 0 ? -1 : 1) * 4;
        brain.goal = to;
      }
    }
    return { to: brain.goal };
  }
}
