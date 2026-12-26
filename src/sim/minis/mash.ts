import { Ball } from '../race';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { Stand, fresh } from './stand';

/** Button Basher: hammer the space bar. Every press lifts your rocket. */
export const MASH_X = [-9, -3, 3, 9];
export const MASH_Z = 5;
export const MASH_ROUND = 11;
/** Seconds of hammering in each heat. */
export const MASH_OPEN = 7;
export const MASH_ROUNDS = 3;

export class Mash extends Stand {
  readonly limit = MASH_ROUND * MASH_ROUNDS;
  presses = [0, 0, 0, 0];

  constructor(seed: number) {
    super(seed, { half: 12, walls: true }, MASH_X.map((x) => ({ x, z: MASH_Z })));
  }

  protected packGame() {
    return this.presses;
  }
  protected unpackGame(next: () => number) {
    this.presses = this.presses.map(next);
  }

  get round(): number {
    return Math.min(MASH_ROUNDS - 1, Math.max(0, Math.floor(this.time / MASH_ROUND)));
  }
  /** Time into this heat. The first second and a half is for getting ready. */
  get into(): number {
    return this.time - this.round * MASH_ROUND - 1.5;
  }
  get open(): boolean {
    return this.into >= 0 && this.into < MASH_OPEN;
  }
  get clock() {
    return this.open ? MASH_OPEN - this.into : null;
  }
  get cue() {
    return this.open ? null : this.into < 0 ? 'Get ready!' : 'Stop!';
  }
  note() {
    return `Heat ${this.round + 1} of ${MASH_ROUNDS}${this.open ? '. Hammer Space!' : ''}`;
  }

  protected press(b: Ball): boolean {
    if (!this.open) return false;
    this.presses[b.id]++;
    this.nod(b, 2.6);
    return true;
  }

  protected play(dt: number) {
    const was = this.into - dt;
    if (was < 0 && this.into >= 0) this.events.push({ type: 'mini', what: 'bell', ball: -1, p: { ...this.balls[0].p } });
    if (was < MASH_OPEN && this.into >= MASH_OPEN) for (const b of this.balls) if (this.presses[b.id]) this.gain(b, this.presses[b.id]);
    // The next heat starts from the ground.
    if (this.round > 0 && was + 1.5 < 0.01) this.presses = [0, 0, 0, 0];
  }

  think(b: Ball, brain: Brain): Wish {
    if (fresh(brain, this.round)) {
      brain.wrong = brain.rng.chance(0.3);
      brain.goal = v3(brain.rng.range(0.82, 1.06), 0, 0);
    }
    if (!this.open) {
      brain.t = brain.react * 0.5;
      return { to: null };
    }
    if (brain.t > 0 || b.jumpHeld) return { to: null };
    // Arms get tired.
    const rate = (1.5 + 6.2 * brain.pace) * brain.goal!.x * (1 - (brain.wrong ? 0.035 : 0.015) * this.into);
    brain.t = brain.rng.range(0.75, 1.25) / rate;
    return { to: null, jump: true };
  }
}
