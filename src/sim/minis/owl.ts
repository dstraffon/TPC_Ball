import { Ball, Input } from '../race';
import { Rng } from '../rng';
import { v3 } from '../vec';
import { Brain, Mini, Wish, passPosts } from './base';

/** Night Owl: sneak across and back while the owl sleeps. Hands off the keys when it looks. */
export const OWL_LINE = 8.6;
/** The owl itself sits in the middle, and the rest are posts. */
export const OWL_POSTS = [[0, 0, 2.3], [-5.5, -4.5, 1], [5.5, -4.5, 1], [-5.5, 4.5, 1], [5.5, 4.5, 1]].map(([x, z, r]) => ({ x, z, r }));
/** From the first blink to wide awake. */
export const OWL_STIRS = 0.65;
const START_Z = 10;
const START_X = [-7.5, -2.5, 2.5, 7.5];

export interface Look {
  /** When it stirs, and when it nods off again. */
  at: number;
  to: number;
}

export class Owl extends Mini {
  readonly kind = 'score';
  readonly limit = 45;
  readonly looks: Look[] = [];
  /** Which end each racer is heading for: -1 is the far one. */
  heading = [-1, -1, -1, -1];

  constructor(seed: number) {
    super(seed, { half: 12, walls: true, posts: OWL_POSTS });
    const rng = new Rng(seed ^ 0x0317);
    for (let t = rng.range(2, 3.5); t < 45; ) {
      const to = t + OWL_STIRS + rng.range(0.9, 1.9);
      this.looks.push({ at: t, to });
      t = to + rng.range(1.1, 3.4);
    }
    for (const b of this.balls) this.home(b);
  }

  protected packGame() {
    return this.heading;
  }
  protected unpackGame(next: () => number) {
    this.heading = this.heading.map(next);
  }
  protected paceOf() {
    return 0.6;
  }

  private home(b: Ball) {
    this.put(b, v3(START_X[b.id], b.stats.radius, -this.heading[b.id] * START_Z));
    b.yaw = b.prevYaw = this.heading[b.id] > 0 ? 0 : Math.PI;
  }

  get look(): Look | undefined {
    return this.looks.find((l) => this.time >= l.at && this.time < l.to);
  }
  get watching(): boolean {
    const l = this.look;
    return !!l && this.time >= l.at + OWL_STIRS;
  }
  note() {
    return this.time <= 0 || this.time >= this.limit ? '' : this.watching ? 'Hands off the keys!' : this.look ? 'It is waking up!' : '';
  }

  protected stepBall(b: Ball, input: Input, dt: number) {
    super.stepBall(b, input, dt);
    // Only pressing a key counts. Whoever gets shoved is not to blame.
    if (!this.watching || b.state !== 'racing' || b.reelT > 0 || (!input.jump && Math.hypot(input.steer, input.throttle) < 0.25)) return;
    this.events.push({ type: 'mini', what: 'foul', ball: b.id, p: { ...b.p } });
    this.home(b);
    b.v = v3();
    b.reelT = 1;
  }

  protected play(dt: number) {
    const { look } = this;
    if (look && this.time - dt < look.at + OWL_STIRS && this.watching) this.events.push({ type: 'mini', what: 'wake', ball: -1, p: v3(0, 3, 0) });
    for (const b of this.balls) {
      if (b.p.z * this.heading[b.id] < OWL_LINE) continue;
      this.heading[b.id] *= -1;
      this.gain(b, 1);
    }
  }

  think(b: Ball, brain: Brain): Wish {
    const n = this.looks.findIndex((l) => this.time < l.to);
    if (n !== brain.key) {
      brain.key = n;
      brain.wrong = brain.rng.chance(brain.slip * 0.8);
      brain.goal = v3(brain.react * brain.rng.range(0.4, 0.9), 0, brain.rng.range(-3, 3));
    }
    const l = this.look;
    if (l && this.time - l.at > brain.goal!.x + (brain.wrong ? OWL_STIRS : 0)) return { to: null };
    const h = this.heading[b.id];
    const x = Math.max(-10, Math.min(10, START_X[b.id] + brain.goal!.z));
    return { to: passPosts(b, v3(x, 0, h * 11), OWL_POSTS) };
  }
}
