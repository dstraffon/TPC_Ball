import { Ball, RaceEvent } from '../race';
import { Rng } from '../rng';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { Stand, fresh } from './stand';

/** Copy Cat: watch the arrows light up, then repeat them. One mistake ends your turn. */
const LENGTHS = [3, 4, 5, 6, 7];
const BONUS = 2;
const LEAD = 1;
const COUNTED = 1.5;

export interface Dance {
  /** Directions in order, as `stand.ts` numbers them. */
  steps: number[];
  /** Seconds each one is shown for. */
  beat: number;
  /** When it starts, when everyone may answer, when time is up, and when the next one starts. */
  from: number;
  ask: number;
  shut: number;
  to: number;
}

export class CopyCat extends Stand {
  readonly dances: Dance[];
  readonly limit: number;
  /** How many each racer has right this time, and whether they slipped up. */
  right = this.balls.map(() => 0);
  slipped = this.balls.map(() => 0);
  private stamp = this.balls.map(() => 0);

  constructor(seed: number, players = 4) {
    super(seed, players, 8);
    const rng = new Rng(seed ^ 0xca7ca7);
    let from = 0;
    this.dances = LENGTHS.map((n, i) => {
      const beat = 0.68 - i * 0.05;
      const ask = from + LEAD + n * beat + 0.2;
      const shut = ask + 1.6 + n * 0.62;
      const d = { steps: Array.from({ length: n }, () => rng.int(1, 4)), beat, from, ask, shut, to: shut + COUNTED };
      from = d.to;
      return d;
    });
    this.limit = from;
  }

  protected packGame() {
    return [...this.right, ...this.slipped, ...this.stamp];
  }
  protected unpackGame(next: () => number) {
    this.right = this.right.map(next);
    this.slipped = this.slipped.map(next);
    this.stamp = this.stamp.map(next);
  }

  get round(): number {
    const i = this.dances.findIndex((d) => this.time < d.to);
    return i < 0 ? this.dances.length - 1 : i;
  }
  get now(): Dance {
    return this.dances[this.round];
  }
  /** The arrow that is lit right now, or 0. There is a gap after each, so two alike look like two. */
  get lit(): number {
    const t = this.time - this.now.from - LEAD;
    const k = Math.floor(t / this.now.beat);
    return this.time > 0 && t >= 0 && k < this.now.steps.length && t - k * this.now.beat < this.now.beat * 0.72 ? this.now.steps[k] : 0;
  }
  get open(): boolean {
    return this.time >= this.now.ask && this.time < this.now.shut;
  }
  complete(id: number): boolean {
    return this.right[id] === this.now.steps.length;
  }
  get clock() {
    return this.open ? this.now.shut - this.time : null;
  }
  get cue() {
    return this.open ? null : this.time < this.now.ask ? 'Watch!' : 'Stop!';
  }
  note(me: number) {
    return this.slipped[me] ? 'Wrong one!' : this.time > 0 && this.complete(me) ? 'All right!' : this.open ? 'Your turn! Repeat the arrows' : '';
  }
  secret(e: RaceEvent, me: number) {
    return e.type === 'mini' && e.what === 'tick' && e.ball !== me;
  }

  protected press() {
    return true;
  }
  protected tap(b: Ball, key: number) {
    const i = b.id;
    if (!this.open || this.slipped[i] || this.complete(i)) return;
    this.stamp[i] = this.time;
    if (key === this.now.steps[this.right[i]]) {
      this.right[i]++;
      return this.nod(b);
    }
    this.slipped[i] = 1;
    this.events.push({ type: 'mini', what: 'foul', ball: i, p: { ...b.p } });
  }

  protected play(dt: number) {
    const d = this.now;
    const was = this.time - dt;
    if (was < d.ask && this.time >= d.ask) this.events.push({ type: 'mini', what: 'bell', ball: -1, p: v3(0, 1, -4) });
    if (was < d.shut && this.time >= d.shut)
      for (const b of this.balls) {
        const n = this.right[b.id] + (this.complete(b.id) ? BONUS : 0);
        if (!n) continue;
        this.gain(b, n);
        this.since[b.id] = this.stamp[b.id];
      }
    if (d.from > 0 && was < d.from) {
      this.right = this.right.map(() => 0);
      this.slipped = this.slipped.map(() => 0);
    }
  }

  think(b: Ball, brain: Brain): Wish {
    const { steps, ask } = this.now;
    if (fresh(brain, this.round)) {
      // Where it loses the thread, if it does.
      const at = steps.findIndex((_, i) => brain.rng.chance(brain.slip * (0.3 + i * 0.2)));
      brain.goal = v3(at, 0, 0);
    }
    if (!this.open || this.slipped[b.id] || this.complete(b.id)) return { to: null };
    if (this.time - ask < brain.react * 0.8 || brain.t > 0 || this.held[b.id]) return { to: null };
    brain.t = 0.14 + brain.react * brain.rng.range(0.4, 0.9);
    const i = this.right[b.id];
    return { to: null, key: i === brain.goal!.x ? (steps[i] % 4) + 1 : steps[i] };
  }
}
