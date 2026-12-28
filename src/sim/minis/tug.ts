import { Ball } from '../race';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { TeamMini } from './team';

/** Tug of War: press on the beat of the drum. The better your side hits it, the harder you pull. */
export const TUG_X = [4.2, 6.9, 9.6];
/** How far the rope can go either way. */
export const TUG_WIN = 3.4;
export const TUG_ROUNDS = 3;
/** Getting ready before each pull, and a breather after it. */
export const TUG_READY = 1.8;
const REST = 2.2;
const PULL = 15;
/** Extra pull when a whole side of one, two or three is perfect on the same beat. */
const TOGETHER = [0.15, 0.3, 0.5];
/** How far off the beat still counts, in seconds. */
export const PERFECT = 0.085;
export const GOOD = 0.19;

/** The beats of one pull, in seconds from its start. They come faster and faster. */
export const TUG_BEATS: number[] = [];
for (let t = TUG_READY + 0.8, gap = 0.92; t < TUG_READY + PULL; t += gap, gap = Math.max(0.52, gap * 0.972)) TUG_BEATS.push(t);

export type Pull = 'miss' | 'good' | 'perfect';

export class Tug extends TeamMini {
  readonly limit = TUG_ROUNDS * (TUG_READY + PULL + REST);
  readonly word: [string, string] = ['win', 'wins'];
  /** When this pull began, and when it was decided, or -1. */
  start = 0;
  won = -1;
  /** Where the middle of the rope is, and where it is being pulled to. Below zero is the orange side. */
  rope = 0;
  private to = 0;
  /** The last beat each racer pressed for, and how it went: 0 to 2, as in `Pull`. */
  beat = this.balls.map(() => -1);
  how = this.balls.map(() => 0);

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 14.5, walls: true });
    for (const b of this.balls) {
      const s = this.sides[b.id];
      this.put(b, v3(this.stand(b.id), b.stats.radius, 1.5));
      b.yaw = b.prevYaw = ((s ? -1 : 1) * Math.PI) / 2;
    }
  }

  protected packGame() {
    return [this.start, this.won, this.rope, this.to, ...this.beat, ...this.how];
  }
  protected unpackGame(next: () => number) {
    [this.start, this.won, this.rope, this.to] = [next(), next(), next(), next()];
    this.beat = this.beat.map(next);
    this.how = this.how.map(next);
  }
  protected paceOf() {
    return 0;
  }

  private stand(id: number): number {
    return (this.sides[id] ? 1 : -1) * TUG_X[this.slot(id)] + this.rope;
  }
  get into(): number {
    return this.time - this.start;
  }
  get pulling(): boolean {
    return this.time > 0 && this.won < 0 && this.into >= TUG_READY;
  }
  /** The beat closest to now. */
  get nearest(): number {
    const t = this.into;
    return TUG_BEATS.reduce((best, b, i) => (Math.abs(b - t) < Math.abs(TUG_BEATS[best] - t) ? i : best), 0);
  }

  protected press(b: Ball): boolean {
    if (!this.pulling) return true;
    const i = this.nearest;
    const off = Math.abs(TUG_BEATS[i] - this.into);
    // One press for each beat, so hammering does not help.
    if (this.beat[b.id] === i) return true;
    this.beat[b.id] = i;
    const how = off < PERFECT ? 2 : off < GOOD ? 1 : 0;
    this.how[b.id] = how;
    const dir = this.sides[b.id] ? 1 : -1;
    // Together it is worth more than the sum of everyone.
    const all = how === 2 && this.mates(b.id).every((o) => this.beat[o.id] === i && this.how[o.id] === 2);
    // A side pulls as hard as a pair, however many it has. The more there are, the harder it is to be perfect together.
    const n = this.size(this.sides[b.id]);
    this.to += dir * (([-0.2, 0.2, 0.42][how] * 2) / n + (all ? TOGETHER[n - 1] : 0));
    if (how) this.credit(b.id, how);
    this.events.push({ type: 'mini', what: how ? 'heave' : 'foul', ball: b.id, p: { ...b.p } });
    return true;
  }

  protected play(dt: number) {
    if (this.won >= 0) {
      if (this.time - this.won < REST) return this.stay();
      this.start = this.time;
      this.won = -1;
      this.rope = this.to = 0;
      this.beat = this.beat.map(() => -1);
      return this.stay();
    }
    const was = this.into - dt;
    if (TUG_BEATS.some((t) => was < t && this.into >= t)) this.events.push({ type: 'mini', what: 'drum', ball: -1, p: v3(0, 1, -5) });
    this.rope += (this.to - this.rope) * Math.min(1, dt * 7);
    this.stay();
    const late = this.into >= TUG_READY + PULL;
    if (Math.abs(this.rope) < TUG_WIN && !late) return;
    const side = this.rope === 0 ? this.sides[this.luck[0]] : this.rope > 0 ? 1 : 0;
    this.won = this.time;
    this.goal(side);
    this.events.push({ type: 'mini', what: 'goal', ball: side, p: v3(this.rope, 1, 1.5) });
    if (this.goals[side] * 2 > TUG_ROUNDS) this.end();
  }
  /** Everyone hangs on to the rope. */
  private stay() {
    for (const b of this.balls) {
      b.p.x = this.stand(b.id);
      b.p.z = 1.5;
      b.v.x = b.v.z = 0;
    }
  }

  get clock() {
    return null;
  }
  get cue() {
    return this.won >= 0 ? null : this.pulling ? 'On the beat!' : 'Get ready!';
  }
  note(me: number) {
    if (!this.pulling || this.beat[me] < 0) return this.time > 0 ? 'Press Space when the ring meets the drum' : '';
    return ['Off the beat!', 'Good', 'Perfect!'][this.how[me]];
  }

  think(b: Ball, brain: Brain): Wish {
    if (!this.pulling) return { to: null };
    const t = this.into;
    const next = TUG_BEATS.findIndex((x) => x > t - GOOD);
    if (next !== brain.key) {
      brain.key = next;
      brain.wrong = brain.rng.chance(brain.slip * 0.8);
      const spread = brain.react * 0.42;
      brain.goal = v3((brain.rng.range(-1, 1) + brain.rng.range(-1, 1)) * 0.5 * spread, 0, 0);
    }
    if (next < 0 || brain.wrong || this.beat[b.id] === next) return { to: null };
    return { to: null, jump: t >= TUG_BEATS[next] + brain.goal!.x };
  }
}
