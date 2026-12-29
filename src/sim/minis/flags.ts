import { Ball } from '../race';
import { v3 } from '../vec';
import { Brain, Spot, Wish, flat, passPosts } from './base';
import { TEAMS } from '../../teams';
import { TeamMini } from './team';

/** Flag Heist: carry the other side's flag home. Touch a thief to send the flag back. */
export const BASE_X = 13.2;
export const BASE_R = 2.5;
export const FLAG_POSTS = [[0, -9.6, 1.5], [0, 9.6, 1.5], [-5.7, -3.4, 1.2], [5.7, 3.4, 1.2], [-5.7, 6.8, 1.2], [5.7, -6.8, 1.2]].map(([x, z, r]) => ({ x, z, r }));
export const FLAGS_ENOUGH = 5;
/** A flag that just came home cannot be taken for a moment. */
const RESTS = 1.6;

export class Flags extends TeamMini {
  readonly limit = 55;
  readonly behind = true;
  readonly word: [string, string] = ['flag', 'flags'];
  /** Who carries each side's flag, or -1 while it is at home. */
  carrier = [-1, -1];
  rest = [0, 0];

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 17, walls: true, posts: FLAG_POSTS });
    for (const b of this.balls) this.line(b);
  }

  protected packGame() {
    return [...this.carrier, ...this.rest];
  }
  protected unpackGame(next: () => number) {
    this.carrier = this.carrier.map(next);
    this.rest = this.rest.map(next);
  }
  protected paceOf(b: Ball) {
    return super.paceOf(b) * (this.carrier.includes(b.id) ? 0.97 : 1);
  }

  base(side: number) {
    return { x: side ? BASE_X : -BASE_X, z: 0 };
  }
  private line(b: Ball) {
    const s = this.sides[b.id];
    this.put(b, v3(this.base(s).x, b.stats.radius, [-9, 9, 0][this.slot(b.id)]));
    b.yaw = b.prevYaw = ((s ? -1 : 1) * Math.PI) / 2;
  }

  radar(): Spot[] {
    return [0, 1].map((of) => {
      const { x, z } = this.balls[this.carrier[of]]?.p ?? this.base(of);
      return { what: 'flag', x, z, of };
    });
  }

  protected play(dt: number) {
    for (const s of [0, 1]) {
      this.rest[s] = Math.max(0, this.rest[s] - dt);
      const c = this.balls[this.carrier[s]];
      if (!c) {
        const thief = this.rest[s] > 0 ? undefined : this.balls.find((b) => this.sides[b.id] !== s && b.state === 'racing' && b.reelT <= 0 && b.p.y < 2.4 && flat(b.p, this.base(s)) < 1.6);
        if (!thief) continue;
        this.carrier[s] = thief.id;
        // A head start, or nobody would get away.
        thief.shieldT = 0.8;
        this.events.push({ type: 'mini', what: 'steal', ball: thief.id, p: { ...thief.p } });
        continue;
      }
      const guard = c.shieldT > 0 ? undefined : this.balls.find((b) => this.sides[b.id] === s && b.state === 'racing' && b.reelT <= 0.2 && Math.hypot(b.p.x - c.p.x, b.p.y - c.p.y, b.p.z - c.p.z) < b.stats.radius + c.stats.radius + 0.15);
      if (guard) {
        this.carrier[s] = -1;
        this.rest[s] = RESTS;
        const d = flat(c.p, guard.p) || 1;
        c.v = v3(((c.p.x - guard.p.x) / d) * 17, 6, ((c.p.z - guard.p.z) / d) * 17);
        c.grounded = false;
        c.reelT = 0.8;
        // The guard loses a step too, so the other thief has a chance.
        guard.reelT = 0.5;
        this.gain(guard, 1);
        this.events.push({ type: 'mini', what: 'pass', ball: guard.id, p: { ...c.p } });
        continue;
      }
      if (flat(c.p, this.base(1 - s)) > BASE_R) continue;
      this.carrier[s] = -1;
      this.rest[s] = RESTS;
      this.goal(1 - s);
      this.gain(c, 3);
      this.events.push({ type: 'mini', what: 'goal', ball: 1 - s, p: { ...c.p } });
      if (this.goals[1 - s] >= FLAGS_ENOUGH || this.time > this.limit) return this.end();
    }
  }

  get cue() {
    return 'Next flag wins!';
  }
  note(me: number) {
    const mine = this.sides[me];
    return this.time <= 0 ? '' : this.carrier[1 - mine] === me ? 'You have their flag! Bring it home!'
      : this.carrier[mine] >= 0 ? 'Your flag is being stolen! Touch the thief!'
      : this.time < 5 ? `Steal the ${TEAMS[1 - mine].name.toLowerCase()} flag!` : '';
  }

  think(b: Ball, brain: Brain): Wish {
    const s = this.sides[b.id];
    const thief = this.balls[this.carrier[s]];
    const [home, there] = [this.base(s), this.base(1 - s)];
    if (brain.t <= 0 || !brain.goal) {
      brain.t = brain.react * brain.rng.range(0.7, 1.6);
      const off = () => brain.rng.range(-1, 1) * (0.5 + brain.slip * 8);
      brain.goal = v3(off(), 0, off());
      brain.wrong = brain.rng.chance(brain.slip * 2);
      // One steals and one stays, and they swap every so often.
      brain.key = (this.slot(b.id) + Math.floor(this.time / 13)) % 2;
    }
    const off = brain.goal;
    const go = (x: number, z: number, jump = false): Wish => ({ to: passPosts(b, v3(x, 0, z), FLAG_POSTS), jump });
    const foes = this.foes(b.id);
    if (this.carrier[1 - s] === b.id) {
      // Home, but around whoever is in the way.
      const near = foes.reduce((p, o) => (flat(o.p, b.p) < flat(p.p, b.p) ? o : p));
      const d = flat(near.p, b.p);
      const dodge = d < 6 && (near.p.x - b.p.x) * (home.x - b.p.x) > 0 ? (b.p.z > near.p.z || (Math.abs(b.p.z - near.p.z) < 0.5 && b.id % 2) ? 1 : -1) * (7 - d) : 0;
      return go(home.x, home.z + dodge * 1.6, d < 3.4 && b.grounded && brain.rng.chance(0.03));
    }
    if (thief && !brain.wrong && (brain.key === 1 || flat(thief.p, b.p) < 9)) {
      const t = Math.min(0.6, flat(thief.p, b.p) / 20);
      return go(thief.p.x + thief.v.x * t + off.x * 0.4, thief.p.z + thief.v.z * t + off.z * 0.4);
    }
    if (brain.key === 1) {
      // On guard, between the flag and whoever is closest to it.
      const near = foes.reduce((p, o) => (flat(o.p, home) < flat(p.p, home) ? o : p));
      const k = Math.min(0.75, 5.5 / (flat(near.p, home) || 1));
      return go(home.x + (near.p.x - home.x) * k + off.x, home.z + (near.p.z - home.z) * k + off.z);
    }
    if (this.rest[1 - s] > 0 || this.carrier[1 - s] >= 0) return go(off.x * 2, off.z * 4);
    // In from one side, so that the guard has to choose.
    const wide = flat(b.p, there) > 7 ? (Math.floor(this.time / 6 + b.id) % 2 ? 6 : -6) : 0;
    return go(there.x, wide + off.z * 0.3);
  }
}
