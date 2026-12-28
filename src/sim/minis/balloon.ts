import { Ball, RaceEvent } from '../race';
import { Rng } from '../rng';
import { v3 } from '../vec';
import { Brain, Mini, Wish, row } from './base';

/** Balloon Bounce: every bounce on your pump is a point, as long as you stop before it bursts. */
export const PUMP_Z = 4;
export const BALLOON_ROUND = 9;
/** Seconds of pumping in each round. The rest is for counting. */
export const BALLOON_OPEN = 7.2;
export const BALLOON_ROUNDS = 5;

export class Balloon extends Mini {
  readonly kind = 'score';
  readonly limit = BALLOON_ROUND * BALLOON_ROUNDS;
  /** Pumps into each balloon this round, or -1 once it has burst. */
  pumps = this.balls.map(() => 0);
  readonly spots = row(this.players);

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 13.5, walls: true });
    for (const b of this.balls) {
      this.put(b, v3(this.spots[b.id], b.stats.radius, PUMP_Z));
      b.yaw = b.prevYaw = 0;
    }
  }

  protected packGame() {
    return this.pumps;
  }
  protected unpackGame(next: () => number) {
    this.pumps = this.pumps.map(next);
  }
  protected paceOf() {
    return 0;
  }

  get round(): number {
    return Math.min(BALLOON_ROUNDS - 1, Math.max(0, Math.floor(this.time / BALLOON_ROUND)));
  }
  /** Time into this round. */
  get into(): number {
    return this.time - this.round * BALLOON_ROUND;
  }
  get open(): boolean {
    return this.time > 0 && this.into < BALLOON_OPEN;
  }
  get clock() {
    return Math.max(0, BALLOON_OPEN - this.into);
  }
  note(me: number) {
    return this.time > 0 ? `Round ${this.round + 1} of ${BALLOON_ROUNDS}${this.pumps[me] < 0 ? '. It burst!' : this.open ? '' : '. Points in!'}` : '';
  }
  veiled(id: number, me: number) {
    return id !== me && this.open;
  }
  /** Nobody learns how the others are doing until the round is over. */
  secret(e: RaceEvent, me: number) {
    return this.open && 'ball' in e && e.ball !== me && (e.type === 'jump' || e.type === 'land' || (e.type === 'mini' && e.what === 'burst'));
  }

  /** All balloons of a round burst at the same number of pumps, and start to tremble a little before it. */
  private get limits(): { bursts: number; trembles: number } {
    const rng = new Rng((this.seed ^ Math.imul(this.round + 1, 0x85ebca6b)) >>> 0);
    const bursts = rng.int(5, 16);
    return { bursts, trembles: bursts - rng.int(2, 4) };
  }
  trembling(id: number): boolean {
    return this.open && this.pumps[id] >= this.limits.trembles;
  }

  protected press(b: Ball): boolean {
    if (!b.grounded || !this.open || this.pumps[b.id] < 0) return false;
    this.leap(b, 5.2);
    if (++this.pumps[b.id] >= this.limits.bursts) {
      this.pumps[b.id] = -1;
      this.events.push({ type: 'mini', what: 'burst', ball: b.id, p: v3(b.p.x, 3, PUMP_Z - 6) });
    }
    return true;
  }

  protected play(dt: number) {
    const was = this.time - dt;
    const start = this.round * BALLOON_ROUND;
    if (this.time >= start + BALLOON_OPEN && was < start + BALLOON_OPEN)
      for (const b of this.balls) if (this.pumps[b.id] > 0) this.gain(b, this.pumps[b.id]);
    if (this.round > 0 && this.time >= start && was < start) this.pumps = this.pumps.map(() => 0);
  }

  think(b: Ball, brain: Brain): Wish {
    if (brain.key !== this.round) {
      brain.key = this.round;
      // How far it dares to go this time.
      brain.goal = v3(brain.rng.range(5, 13), 0, 0);
      brain.wrong = brain.rng.chance(0.25 + brain.slip * 2);
      brain.t = brain.react;
    }
    const mine = this.pumps[b.id];
    // Like everyone else, it only knows about its own balloon.
    const scared = !brain.wrong && this.trembling(b.id);
    if (brain.t > 0 || mine >= brain.goal!.x || scared) return { to: null };
    brain.t = brain.react * brain.rng.range(0.5, 1.1);
    return { to: null, jump: true };
  }
}
