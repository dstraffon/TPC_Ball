import { Ball } from '../race';
import { Rng } from '../rng';
import { Floor, Mini } from './base';

/** Extra time when the sides are level, in seconds. The next goal decides it. */
const EXTRA = 15;

/**
 * Two against two. The side with more goals wins, so its two players draft
 * first. Within a side it goes by `tally`, which counts what each one did.
 */
export abstract class TeamMini extends Mini {
  readonly kind = 'score';
  /** Which side each racer is on, 0 or 1. Different from game to game. */
  readonly sides: number[];
  goals = [0, 0];
  /** When each side last scored. */
  private scored = [0, 0];

  constructor(seed: number, floor: Floor) {
    super(seed, floor);
    const rng = new Rng(seed ^ 0x7ea3);
    const mate = rng.int(1, 3);
    const first = rng.int(0, 1);
    this.sides = this.balls.map((b) => (b.id === 0 || b.id === mate ? first : 1 - first));
  }

  /** What a goal is called, for one and for more. */
  readonly word: [string, string] = ['goal', 'goals'];

  protected packMore() {
    return [...this.goals, ...this.scored, ...super.packMore()];
  }
  protected unpackMore(next: () => number) {
    this.goals = this.goals.map(next);
    this.scored = this.scored.map(next);
    super.unpackMore(next);
  }

  mate(id: number): number {
    return this.sides.findIndex((s, i) => s === this.sides[id] && i !== id);
  }
  protected foes(id: number): Ball[] {
    return this.balls.filter((b) => this.sides[b.id] !== this.sides[id]);
  }
  /** 0 for the first of a side and 1 for the other, to share out places and jobs. */
  protected slot(id: number): number {
    return id < this.mate(id) ? 0 : 1;
  }

  protected goal(side: number, n = 1) {
    this.goals[side] += n;
    this.scored[side] = this.time;
  }
  /** Adds to what one player did for their side, without any fuss. */
  protected credit(id: number, n: number) {
    this.tally[id] += n;
    this.since[id] = this.time;
  }

  /** The side in front. Level sides go by who got there first, and then by chance. */
  get front(): number {
    const [a, b] = this.goals;
    if (a !== b) return a > b ? 0 : 1;
    const [s, t] = this.scored;
    return s !== t ? (s < t ? 0 : 1) : this.sides[this.luck[0]];
  }
  order(): number[] {
    const top = this.front;
    return super.order().sort((a, b) => Number(this.sides[b] === top) - Number(this.sides[a] === top));
  }

  protected get settled(): boolean {
    return this.goals[0] !== this.goals[1] || this.time >= this.limit + EXTRA;
  }
  get clock(): number | null {
    return this.time < this.limit ? this.left : null;
  }
  get cue(): string | null {
    return 'Next goal wins!';
  }
}
