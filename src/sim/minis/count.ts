import { Ball, RaceEvent } from '../race';
import { Rng } from '../rng';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { DOWN, Stand, fresh } from './stand';

/** Critter Count: a crowd hurries past. Count one kind, and keep your number to yourself. */
export const CRITTERS = ['Ducks', 'Pigs', 'Frogs'] as const;
export const COUNT_LANES = [-9, -6.4, -3.8, -1.2];
/** They come in at one side and leave at the other. */
export const COUNT_EDGE = 13;
export const COUNT_ROUND = 16;
export const COUNT_ROUNDS = 3;
/** When the first one sets off, and when the counting has to be done. */
const FIRST = 1.8;
export const COUNT_CLOSES = 12.6;
/** Points by how far off you are. */
const PAYS = [5, 3, 2, 1];

export interface Critter {
  kind: number;
  lane: number;
  /** When it sets off, in seconds into the round, how fast, and which way. */
  at: number;
  speed: number;
  way: number;
}
export interface Parade {
  /** The kind to count, and how many there are. */
  kind: number;
  answer: number;
  critters: Critter[];
}

function parade(rng: Rng, round: number, kind: number): Parade {
  const answer = rng.int(5 + round * 2, 9 + round * 3);
  const others = rng.int(5 + round * 2, 8 + round * 3);
  const kinds = rng.shuffle([
    ...Array.from({ length: answer }, () => kind),
    ...Array.from({ length: others }, () => (kind + rng.int(1, 2)) % 3),
  ]);
  const lanes = COUNT_LANES.map(() => ({ speed: rng.range(8, 9.5) + round * 1.6, way: rng.chance(0.5) ? 1 : -1, free: FIRST }));
  const last = COUNT_CLOSES - 1 - (COUNT_EDGE * 2) / 8;
  const critters = kinds.map((k, i) => {
    const wish = FIRST + ((last - FIRST) * i) / kinds.length + rng.range(0, 0.25);
    // The first lane with room.
    const lane = rng.shuffle([0, 1, 2, 3]).reduce((p, l) => (Math.max(lanes[l].free, wish) < Math.max(lanes[p].free, wish) ? l : p));
    const l = lanes[lane];
    const at = Math.max(wish, l.free);
    l.free = at + 2.9 / l.speed;
    return { kind: k, lane, at, speed: l.speed, way: l.way };
  });
  return { kind, answer, critters };
}

export class Count extends Stand {
  readonly limit = COUNT_ROUND * COUNT_ROUNDS;
  /** What passes in each round. The same for everyone, from the seed. */
  readonly parades: Parade[];
  counts = [0, 0, 0, 0];
  /** When each racer last changed their number, which settles a tie. */
  private stamp = [0, 0, 0, 0];

  constructor(seed: number) {
    super(seed, { half: 12, walls: true }, [-9, -3, 3, 9].map((x) => ({ x, z: 7.5 })));
    const rng = new Rng(seed ^ 0xd0c5);
    this.parades = rng.shuffle([0, 1, 2]).map((kind, i) => parade(rng, i, kind));
  }

  protected packGame() {
    return [...this.counts, ...this.stamp];
  }
  protected unpackGame(next: () => number) {
    this.counts = this.counts.map(next);
    this.stamp = this.stamp.map(next);
  }

  get round(): number {
    return Math.min(COUNT_ROUNDS - 1, Math.max(0, Math.floor(this.time / COUNT_ROUND)));
  }
  get into(): number {
    return this.time - this.round * COUNT_ROUND;
  }
  get now(): Parade {
    return this.parades[this.round];
  }
  get open(): boolean {
    return this.time > 0 && this.into < COUNT_CLOSES;
  }
  get clock() {
    return null;
  }
  get cue() {
    return this.open ? `Count the ${CRITTERS[this.now.kind].toLowerCase()}!` : `${this.now.answer} ${CRITTERS[this.now.kind].toLowerCase()}!`;
  }
  note(me: number) {
    return this.time <= 0 ? '' : this.open ? 'Space adds one, S takes one back' : `You counted ${this.counts[me]}`;
  }
  secret(e: RaceEvent, me: number) {
    return e.type === 'mini' && e.what === 'tick' && e.ball !== me;
  }

  private change(b: Ball, n: number) {
    if (!this.open || this.counts[b.id] + n < 0) return;
    this.counts[b.id] += n;
    this.stamp[b.id] = this.time;
    this.nod(b);
  }
  protected press(b: Ball): boolean {
    this.change(b, 1);
    return true;
  }
  protected tap(b: Ball, key: number) {
    if (key === DOWN) this.change(b, -1);
  }

  protected play(dt: number) {
    const was = this.into - dt;
    if (was < COUNT_CLOSES && this.into >= COUNT_CLOSES) {
      this.events.push({ type: 'mini', what: 'bell', ball: -1, p: v3(0, 1, -4) });
      for (const b of this.balls) {
        const pay = PAYS[Math.abs(this.counts[b.id] - this.now.answer)] ?? 0;
        if (!pay) continue;
        this.gain(b, pay);
        this.since[b.id] = this.stamp[b.id];
      }
    }
    if (this.round > 0 && was < 0) this.counts = [0, 0, 0, 0];
  }

  think(b: Ball, brain: Brain): Wish {
    // How many it misses, or sees twice.
    if (fresh(brain, this.round)) {
      const off = brain.rng.chance(0.25 + brain.slip * 2.5) ? brain.rng.int(1, 2) * (brain.rng.chance(0.6) ? -1 : 1) : 0;
      brain.goal = v3(off, 0, 0);
    }
    if (!this.open || brain.t > 0) return { to: null };
    const { answer, critters, kind } = this.now;
    const seen = critters.filter((c) => c.kind === kind && this.into > c.at + COUNT_EDGE / c.speed).length;
    if (this.counts[b.id] >= Math.round((seen * (answer + brain.goal!.x)) / answer)) return { to: null };
    brain.t = brain.react * brain.rng.range(0.3, 0.7);
    return { to: null, jump: true };
  }
}
