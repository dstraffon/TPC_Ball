import { Ball } from '../race';
import { Rng } from '../rng';
import { Floor, Mini } from './base';

/** Who is on which side, 0 or 1, by racer. The same for everyone, from the seed. */
export function sidesFor(seed: number, players: number): number[] {
  const rng = new Rng(seed ^ 0x7ea3);
  const first = rng.int(0, 1);
  const sides: number[] = [];
  rng.shuffle(Array.from({ length: players }, (_, i) => i)).forEach((id, k) => (sides[id] = k * 2 < players ? first : 1 - first));
  return sides;
}

/** Extra time when the sides are level, in seconds. The next goal decides it. */
const EXTRA = 15;
/** Extra speed for a side that has to take on twice as many. */
const HANDICAP = 0.4;

/**
 * Two teams, as even as they can be. The side with more goals wins, so its players
 * draft first. Within a side it goes by `tally`, which counts what each one did.
 */
export abstract class TeamMini extends Mini {
  readonly kind = 'score';
  /** Which side each racer is on, 0 or 1. Different from game to game. */
  readonly sides: number[];
  goals = [0, 0];
  /** When each side last scored. */
  private scored = [0, 0];

  constructor(seed: number, players: number, floor: Floor) {
    super(seed, players, floor);
    this.sides = sidesFor(seed, players);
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

  mates(id: number): Ball[] {
    return this.balls.filter((b) => b.id !== id && this.sides[b.id] === this.sides[id]);
  }
  /** How many are on a side. */
  protected size(side: number): number {
    return this.sides.filter((s) => s === side).length;
  }
  /** A side that is a player short is faster to make up for it. */
  protected paceOf(b: Ball): number {
    const s = this.sides[b.id];
    return 1 + HANDICAP * Math.max(0, this.size(1 - s) / this.size(s) - 1);
  }
  protected foes(id: number): Ball[] {
    return this.balls.filter((b) => this.sides[b.id] !== this.sides[id]);
  }
  /** 0 for the first of a side, 1 for the next and so on, to share out places and jobs. */
  protected slot(id: number): number {
    return this.mates(id).filter((b) => b.id < id).length;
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
