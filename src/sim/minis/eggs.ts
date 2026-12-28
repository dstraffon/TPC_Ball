import { Ball } from '../race';
import { Vec3, clamp, v3 } from '../vec';
import { Brain, Mini, Spot, Wish, around, flat } from './base';

/** Egg Heist: bring eggs home one at a time, from the middle or from someone else's nest. */
export const NEST_R = 2.7;
const GOLD_AT = 22;
export const GOLD_WORTH = 3;
/** How hard a bump knocks an egg loose. */
const JOLT = 7;
export const HOME = 10;

export interface Egg {
  p: Vec3;
  /** -2: not here yet. -1: lying about. Below `HOME`: in that racer's nest. From there up: carried by that racer. */
  at: number;
  gold: boolean;
}

export class Eggs extends Mini {
  readonly kind = 'score';
  readonly limit = 50;
  readonly behind = true;
  eggs: Egg[];
  /** Seconds until each ball can hold an egg again. */
  private fumble = this.balls.map(() => 0);
  /** By racer. In the corners, or around the middle when there are not four. */
  readonly nests = this.balls.map((b) => around(b.id, this.players, this.players === 4 ? 17.2 : 13.3));

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 16.3, walls: true }, 1, 16);
    const count = players > 4 ? 17 : 14;
    const ring = Array.from({ length: count }, (_, k) => {
      const [a, r] = k < 4 ? [(k * Math.PI) / 2, 1.3] : [((k - 4) * Math.PI * 2) / (count - 4), 3.7];
      return { p: v3(Math.sin(a) * r, 0, Math.cos(a) * r), at: -1, gold: false };
    });
    this.eggs = [...ring, { p: v3(), at: -2, gold: true }];
  }

  protected packGame() {
    return [...this.fumble, ...this.eggs.flatMap((e) => [e.p.x, e.p.z, e.at])];
  }
  protected unpackGame(next: () => number) {
    this.fumble = this.fumble.map(next);
    for (const e of this.eggs) {
      e.p = v3(next(), 0, next());
      e.at = next();
    }
  }

  private get gold(): Egg {
    return this.eggs[this.eggs.length - 1];
  }
  carried(b: Ball): Egg | undefined {
    return this.eggs.find((e) => e.at === HOME + b.id);
  }
  protected paceOf(b: Ball) {
    return this.carried(b) ? 0.84 : 1;
  }

  protected bruises(a: Ball, b: Ball, d: Vec3, impact: number): [number, number] {
    if (impact > JOLT) for (const [o, side] of [[a, -1], [b, 1]] as const) this.spill(o, v3(d.x * side, 0, d.z * side));
    return [0, 0];
  }
  private spill(b: Ball, way: Vec3) {
    const e = this.carried(b);
    if (!e) return;
    const lim = this.area.half - 1;
    e.at = -1;
    e.p = v3(clamp(b.p.x + way.x * 3, -lim, lim), 0, clamp(b.p.z + way.z * 3, -lim, lim));
    this.fumble[b.id] = 0.7;
  }

  private count() {
    for (const b of this.balls) {
      const n = this.eggs.reduce((sum, e) => sum + (e.at === b.id ? (e.gold ? GOLD_WORTH : 1) : 0), 0);
      if (n !== this.tally[b.id]) this.gain(b, n - this.tally[b.id], this.nests[b.id]);
    }
  }

  radar(): Spot[] {
    return [
      ...this.nests.map((n, of) => ({ what: 'nest' as const, x: n.x, z: n.z, of })),
      ...this.eggs.filter((e) => e.at !== -2).map((e) => ({ what: 'egg' as const, x: e.p.x, z: e.p.z, of: e.gold ? 1 : 0 })),
    ];
  }

  protected play(dt: number) {
    const gold = this.gold;
    if (gold.at === -2 && this.time >= GOLD_AT) {
      gold.at = -1;
      gold.p = v3();
      this.events.push({ type: 'mini', what: 'golden', ball: -1, p: v3() });
    }
    for (const b of this.balls) {
      this.fumble[b.id] = Math.max(0, this.fumble[b.id] - dt);
      const mine = this.carried(b);
      if (mine) {
        mine.p = v3(b.p.x, 0, b.p.z);
        if (flat(b.p, this.nests[b.id]) > NEST_R) continue;
        const k = this.eggs.filter((e) => e.at === b.id).length;
        const a = k * 2.4;
        const r = Math.min(1.9, 0.62 * Math.sqrt(k));
        mine.at = b.id;
        mine.p = v3(this.nests[b.id].x + Math.sin(a) * r, 0, this.nests[b.id].z + Math.cos(a) * r);
        this.fumble[b.id] = 0.2;
        continue;
      }
      if (this.fumble[b.id] > 0 || b.p.y > 2.2) continue;
      const nest = this.nests.findIndex((n, i) => i !== b.id && flat(n, b.p) < NEST_R);
      const near = this.eggs.filter((e) => (e.at === -1 && flat(e.p, b.p) < b.stats.radius + 0.7) || (nest >= 0 && e.at === nest));
      const e = near.find((o) => o.gold) ?? near.at(-1);
      if (!e) continue;
      if (e.at >= 0) this.events.push({ type: 'mini', what: 'steal', ball: b.id, p: { ...e.p } });
      e.at = HOME + b.id;
    }
    this.count();
  }

  think(b: Ball, brain: Brain): Wish {
    if (this.carried(b)) {
      brain.t = 0;
      return { to: this.nests[b.id] };
    }
    if (brain.t <= 0) {
      brain.t = brain.rng.range(0.7, 1.4) + brain.react;
      const rate = (p: Vec3, worth: number) => (worth / (flat(p, b.p) + flat(p, this.nests[b.id]) + 5)) * brain.rng.range(0.6, 1.4);
      let best = 0;
      const want = (p: Vec3, s: number) => {
        if (s <= best) return;
        best = s;
        brain.goal = p;
      };
      for (const e of this.eggs) if (e.at === -1) want(e.p, rate(e.p, e.gold ? 3 : 1.2));
      const most = Math.max(...this.tally);
      this.nests.forEach((n, i) => {
        if (i === b.id || !this.tally[i]) return;
        const gold = this.gold.at === i;
        want(n, rate(n, gold ? 2.6 : this.tally[i] === most ? 1.15 : 0.7));
      });
      // Go after whoever is carrying something nearby.
      for (const o of this.balls) if (o !== b && this.carried(o) && flat(o.p, b.p) < 7) want(v3(o.p.x + o.v.x * 0.3, 0, o.p.z + o.v.z * 0.3), rate(o.p, 0.9));
    }
    return { to: brain.goal };
  }
}
