import { Ball } from '../race';
import { Vec3, addScaled, v3 } from '../vec';
import { Brain, Mini, Spot, Wish, flat, passPosts } from './base';

/** Crown Thief: a point for every second with the crown on. Touch whoever has it to take it. */
const STICKY = 1.5;
export const CROWN_POSTS = [[0, -8.5], [8.5, 0], [0, 8.5], [-8.5, 0]].map(([x, z]) => ({ x, z, r: 1.6 }));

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
    super(seed, players, { half: 17, walls: true, posts: CROWN_POSTS }, 1, 19.5);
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
      (had ? Math.hypot(o.p.x - had.p.x, o.p.y - had.p.y, o.p.z - had.p.z) < o.stats.radius + had.stats.radius + 0.3 : flat(o.p, v3()) < o.stats.radius + 0.9));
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
    if (!king) return { to: v3() };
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
      return { to: this.past(b, v3(king.p.x + king.v.x * lead + o.x * near, 0, king.p.z + king.v.z * lead + o.z * near)) };
    }
    if (brain.t <= 0 || !brain.goal || flat(brain.goal, b.p) < 1) {
      brain.t = brain.react * brain.rng.range(0.5, 1);
      let best = -Infinity;
      const lim = this.area.half - 1.5;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6 + brain.rng.range(-0.2, 0.2);
        const p = v3(b.p.x + Math.sin(a) * 5, 0, b.p.z + Math.cos(a) * 5);
        if (Math.abs(p.x) > lim || Math.abs(p.z) > lim || CROWN_POSTS.some((o) => flat(o, p) < 2.7)) continue;
        const from = this.balls.reduce((s, o) => (o === b ? s : s - 14 / (flat(p, o.p) + 0.5) - 9 / (flat(v3((p.x + b.p.x) / 2, 0, (p.z + b.p.z) / 2), o.p) + 0.5)), 0);
        const s = from - Math.hypot(p.x, p.z) * 0.12 + brain.rng.range(0, 0.5 + brain.slip * 8);
        if (s > best) {
          best = s;
          brain.goal = p;
        }
      }
    }
    return { to: brain.goal && this.past(b, brain.goal) };
  }
  private past(b: Ball, to: Vec3) {
    return passPosts(b, to, CROWN_POSTS);
  }
}
