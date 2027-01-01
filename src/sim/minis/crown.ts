import { Ball } from '../race';
import { Vec3, addScaled, clamp, v3 } from '../vec';
import { Block, Brain, Mini, Spot, Wish, flat, passPosts } from './base';

/** Crown Thief: a point for every second with the crown on. Touch whoever has it to take it. */
const STICKY = 1.5;
/** One jump up, and two jumps up. */
const LOW = 1.7, HIGH = 3.3;
/** A throne in the middle, where the crown waits, with low platforms at the corners and high ones between them. */
export const CROWN_BLOCKS: readonly Block[] = [
  { x: 0, z: 0, w: 7, d: 7, h: LOW },
  ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x: x * 8.7, z: z * 8.7, w: 5.6, d: 5.6, h: LOW })),
  ...[[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, z]) => ({ x: x * 8.7, z: z * 8.7, w: 4.6, d: 4.6, h: HIGH })),
];
/** What a jump can clear, with a little to spare. */
const CLIMB = 2.3;

export class Crown extends Mini {
  readonly kind = 'score';
  readonly limit = 45;
  readonly behind = true;
  /** Who wears it, or -1 while it waits in the middle. */
  holder = -1;
  private stickT = 0;
  /** Parts of a second not yet paid out. */
  private worn = 0;

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 17, walls: true, blocks: CROWN_BLOCKS }, 1, 19.5);
  }

  protected packGame() {
    return [this.holder, this.stickT, this.worn];
  }
  protected unpackGame(next: () => number) {
    this.holder = next();
    this.stickT = next();
    this.worn = next();
  }
  protected paceOf(b: Ball) {
    return b.id === this.holder ? 0.98 : 1;
  }

  radar(): Spot[] {
    const p = this.balls[this.holder]?.p ?? v3();
    return [{ what: 'crown', x: p.x, z: p.z }];
  }

  protected play(dt: number) {
    const had = this.balls[this.holder];
    this.stickT -= dt;
    const thief = this.stickT > 0 ? undefined : this.balls.find((o) => o !== had && o.state === 'racing' &&
      (had ? Math.hypot(o.p.x - had.p.x, o.p.y - had.p.y, o.p.z - had.p.z) < o.stats.radius + had.stats.radius + 0.3 : flat(o.p, v3()) < o.stats.radius + 0.9 && o.p.y < LOW + o.stats.radius + 1.2));
    if (thief) {
      this.holder = thief.id;
      this.stickT = STICKY;
      this.worn = 0;
      if (had) {
        // Knocked back, so the thief has a head start.
        const d = flat(had.p, thief.p) || 1;
        had.reelT = 0.7;
        addScaled(had.v, v3((had.p.x - thief.p.x) / d, 0, (had.p.z - thief.p.z) / d), 12);
      }
      this.events.push({ type: 'mini', what: 'steal', ball: thief.id, p: { ...thief.p } });
      return;
    }
    if (!had) return;
    this.worn += dt;
    if (this.worn < 1) return;
    this.worn -= 1;
    this.gain(had, 1);
  }

  think(b: Ball, brain: Brain): Wish {
    const king = this.balls[this.holder];
    if (!king) return this.hop(b, v3(0, LOW, 0));
    if (king !== b) {
      const lead = Math.min(0.5, flat(king.p, b.p) / 22);
      // Not everyone cuts the corner equally well.
      if (brain.t <= 0) {
        brain.t = brain.rng.range(0.4, 1);
        const off = () => brain.rng.range(-1, 1) * (1 + brain.slip * 14);
        brain.goal = v3(off(), 0, off());
      }
      const near = Math.min(1, flat(king.p, b.p) / 6);
      const o = brain.goal!;
      const lim = this.area.half - 1;
      const [x, z] = [clamp(king.p.x + king.v.x * lead + o.x * near, -lim, lim), clamp(king.p.z + king.v.z * lead + o.z * near, -lim, lim)];
      return this.hop(b, v3(x, this.ground(king.p.x, king.p.z, this.feet(king)), z));
    }
    if (brain.t <= 0 || !brain.goal || flat(brain.goal, b.p) < 1) {
      brain.t = brain.react * brain.rng.range(0.5, 1);
      let best = -Infinity;
      const lim = this.area.half - 1.5;
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8 + brain.rng.range(-0.2, 0.2);
        const far = k % 2 ? 7.5 : 5;
        const p = v3(b.p.x + Math.sin(a) * far, 0, b.p.z + Math.cos(a) * far);
        p.y = this.ground(p.x, p.z);
        if (Math.abs(p.x) > lim || Math.abs(p.z) > lim || p.y > this.feet(b) + CLIMB) continue;
        const from = this.balls.reduce((t, o) => (o === b ? t : t - 14 / (flat(p, o.p) + 0.5) - 9 / (flat(v3((p.x + b.p.x) / 2, 0, (p.z + b.p.z) / 2), o.p) + 0.5)), 0);
        // Higher up is harder to reach for the rest.
        const s = from + p.y * 0.5 - Math.hypot(p.x, p.z) * 0.08 + brain.rng.range(0, 0.5 + brain.slip * 8);
        if (s > best) {
          best = s;
          brain.goal = p;
        }
      }
    }
    return brain.goal ? this.hop(b, brain.goal) : { to: null };
  }

  private feet(b: Ball) {
    return b.p.y - b.stats.radius;
  }
  /** The way to a spot, whose height is its `y`: up onto platforms, across gaps, and around what is too high. */
  private hop(b: Ball, spot: Vec3): Wish {
    const feet = this.feet(b);
    let to = spot;
    // Too high for one jump: by way of the low platform that is the smallest detour.
    if (spot.y > feet + CLIMB) to = CROWN_BLOCKS.filter((o) => o.h === LOW).reduce((p, o) => (flat(o, b.p) + flat(o, spot) < flat(p, b.p) + flat(p, spot) ? v3(o.x, o.h, o.z) : p), v3(0, LOW, 0));
    to = passPosts(b, to, CROWN_BLOCKS.filter((o) => o.h > feet + CLIMB && !(Math.abs(to.x - o.x) < o.w / 2 && Math.abs(to.z - o.z) < o.d / 2)).map((o) => ({ x: o.x, z: o.z, r: 2.9 })));
    const d = flat(to, b.p) || 1;
    const ahead = (m: number) => this.ground(b.p.x + ((to.x - b.p.x) / d) * m, b.p.z + ((to.z - b.p.z) / d) * m);
    const up = Math.min(3, d);
    const wall = ahead(up) > feet + 0.3 && ahead(up) < feet + CLIMB;
    // Across a gap, unless the way is down.
    const gap = feet > 1 && spot.y > feet - 0.5 && d > 2.5 && ahead(1) < feet - 1;
    return { to, jump: b.grounded && (wall || gap) };
  }
}
