import { Ball } from '../race';
import { Rng } from '../rng';
import { addScaled, v3 } from '../vec';
import { Brain, Mini, Spot, Wish, flat, passPosts } from './base';

/** Hot Potato: whoever holds the bomb when it goes off is out. Touch someone to hand it over. */
const FUSES: [number, number][] = [[15, 20], [13, 17], [11, 15]];
/** Between one bang and the next bomb. */
const LULL = 1.8;
/** It cannot be handed on again this soon. */
const STICKY = 0.8;
/** And it cannot go back to whoever handed it over until this much later. */
export const NO_RETURNS = 3;
export const POTATO_POSTS = [[-7.4, -7.4], [7.4, -7.4], [-7.4, 7.4], [7.4, 7.4]].map(([x, z]) => ({ x, z, r: 1.5 }));

export class Potato extends Mini {
  readonly kind = 'last';
  readonly behind = true;
  /** Who has it, or -1 between bombs. */
  holder = -1;
  fuse = 0;
  /** How long this one started with. */
  whole = 1;
  private bombs = 0;
  private wait = 0.6;
  private stickT = 0;
  /** Who handed it over, or -1, and for how long they are safe from it. */
  private giver = -1;
  private safeT = 0;

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 17, walls: true, posts: POTATO_POSTS }, 1, 16);
  }

  protected packGame() {
    return [this.holder, this.fuse, this.whole, this.bombs, this.wait, this.stickT, this.giver, this.safeT];
  }
  protected unpackGame(next: () => number) {
    [this.holder, this.fuse, this.whole, this.bombs, this.wait, this.stickT, this.giver, this.safeT] = Array.from({ length: 8 }, next);
  }

  protected paceOf(b: Ball) {
    return b.id === this.holder ? 1.12 : 1;
  }

  /** Who cannot be given the bomb right now, or -1. */
  get safe(): number {
    return this.holder >= 0 && this.safeT > 0 ? this.giver : -1;
  }

  private give(to: Ball) {
    this.giver = this.holder;
    this.safeT = NO_RETURNS;
    this.holder = to.id;
    this.stickT = STICKY;
    // A moment of shock, so whoever handed it over can get away.
    to.reelT = Math.max(to.reelT, 0.35);
    this.events.push({ type: 'mini', what: 'pass', ball: to.id, p: { ...to.p } });
  }

  radar(): Spot[] {
    const b = this.balls[this.holder];
    return b ? [{ what: 'bomb', x: b.p.x, z: b.p.z }] : [];
  }
  note(me: number) {
    return this.holder === me ? 'You have the bomb! Touch someone!' : this.safe === me ? 'You are safe for a moment' : '';
  }

  protected play(dt: number) {
    if (this.holder < 0) {
      if ((this.wait -= dt) > 0) return;
      const rng = new Rng((this.seed ^ Math.imul(this.bombs + 1, 0x85ebca6b)) >>> 0);
      this.whole = this.fuse = rng.range(...FUSES[Math.min(this.bombs, FUSES.length - 1)]);
      this.bombs++;
      this.give(rng.pick(this.alive));
      return;
    }
    const b = this.balls[this.holder];
    this.stickT -= dt;
    this.safeT = Math.max(0, this.safeT - dt);
    if (this.stickT <= 0) {
      const near = this.balls.find((o) => o !== b && o.id !== this.safe && o.state === 'racing' && Math.hypot(o.p.x - b.p.x, o.p.y - b.p.y, o.p.z - b.p.z) < o.stats.radius + b.stats.radius + 0.3);
      if (near) return this.give(near);
    }
    if ((this.fuse -= dt) > 0) return;
    this.holder = -1;
    this.wait = LULL;
    this.events.push({ type: 'blast', p: { ...b.p }, owner: b.id });
    b.state = 'popped';
    b.v = v3();
    this.events.push({ type: 'pop', ball: b.id, by: -1, with: 'bomb' });
    for (const o of this.balls) {
      const d = flat(o.p, b.p) || 1;
      if (o === b || o.state !== 'racing' || d > 7) continue;
      addScaled(o.v, v3((o.p.x - b.p.x) / d, 0, (o.p.z - b.p.z) / d), 24 - d * 2);
      o.v.y = 8;
      o.reelT = 0.5;
    }
    this.lost(b);
  }

  think(b: Ball, brain: Brain): Wish {
    const chaser = this.balls[this.holder];
    if (!chaser) return { to: v3(b.p.x * 0.5, 0, b.p.z * 0.5) };
    if (chaser === b) {
      // Pick someone, and stay on them for a bit.
      if (brain.t <= 0 || brain.key < 0 || this.balls[brain.key]?.state !== 'racing' || brain.key === b.id || (brain.key === this.safe && this.alive.length > 2)) {
        brain.t = brain.rng.range(1, 2.2);
        const others = this.balls.filter((o) => o !== b && o.state === 'racing');
        const open = others.filter((o) => o.id !== this.safe);
        const rivals = open.length ? open : others;
        if (!rivals.length) return { to: null };
        brain.key = rivals.reduce((p, o) => (flat(o.p, b.p) * brain.rng.range(0.7, 1.4) < flat(p.p, b.p) ? o : p)).id;
      }
      const o = this.balls[brain.key];
      const lead = Math.min(0.45, flat(o.p, b.p) / 24);
      return { to: passPosts(b, v3(o.p.x + o.v.x * lead, 0, o.p.z + o.v.z * lead), POTATO_POSTS), jump: o.p.y > 2.2 && b.grounded && flat(o.p, b.p) < 4 };
    }
    // Run, away from the bomb and out of the corners.
    if (brain.t <= 0 || !brain.goal || flat(brain.goal, b.p) < 1) {
      brain.t = brain.react * brain.rng.range(0.5, 1);
      let best = -Infinity;
      const lim = this.area.half - 1.5;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6 + brain.rng.range(-0.2, 0.2);
        const p = v3(b.p.x + Math.sin(a) * 5, 0, b.p.z + Math.cos(a) * 5);
        if (Math.abs(p.x) > lim || Math.abs(p.z) > lim || POTATO_POSTS.some((o) => flat(o, p) < 2.6)) continue;
        const from = Math.min(flat(p, chaser.p), flat(v3((p.x + b.p.x) / 2, 0, (p.z + b.p.z) / 2), chaser.p) * 1.4);
        const s = from - Math.hypot(p.x, p.z) * 0.35 + brain.rng.range(0, 1 + brain.slip * 20);
        if (s > best) {
          best = s;
          brain.goal = p;
        }
      }
    }
    const close = flat(chaser.p, b.p);
    return { to: close > 11 ? null : brain.goal && passPosts(b, brain.goal, POTATO_POSTS), jump: close < 3.6 && b.grounded && brain.rng.chance(0.012) };
  }
}
