import { Ball, RaceEvent } from '../race';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { Question, quiz } from './dota';
import { Stand, fresh } from './stand';

/** Ancient Trivia: questions about Dota 2, each with four answers, one on every direction key. */
export const TRIVIA_ROUNDS = 6;
/** Seconds to read and answer. */
export const TRIVIA_ANSWER = 10;
/** Seconds the right answer stays up. */
const SHOW = 2.8;
/** A right answer pays this much at once, and less and less down to the second number. */
const PAYS = [5, 2];

export class Trivia extends Stand {
  readonly questions: Question[];
  round = 0;
  /** When this question came up, and when it was settled, or -1. */
  asked = 0;
  settledAt = -1;
  /** What everyone answered, as a direction key, or 0. It cannot be taken back. */
  picks = this.balls.map(() => 0);
  /** What their answer would pay. */
  private worth = this.balls.map(() => 0);
  /** Seconds everyone took for their right answers, which settles a tie. */
  private took = this.balls.map(() => 0);

  constructor(seed: number, players = 4) {
    super(seed, players, 7.5);
    this.questions = quiz(seed, TRIVIA_ROUNDS);
  }

  protected packGame() {
    return [this.round, this.asked, this.settledAt, ...this.picks, ...this.worth, ...this.took];
  }
  protected unpackGame(next: () => number) {
    this.round = next();
    this.asked = next();
    this.settledAt = next();
    this.picks = this.picks.map(next);
    this.worth = this.worth.map(next);
    this.took = this.took.map(next);
  }

  get now(): Question {
    return this.questions[this.round];
  }
  get open(): boolean {
    return this.time > 0 && this.settledAt < 0;
  }
  /** How much of the time to answer is left, from 1 to 0. */
  get rest(): number {
    return Math.max(0, 1 - ((this.open ? this.time : this.settledAt) - this.asked) / TRIVIA_ANSWER);
  }
  /** Was that racer's answer right? */
  knew(id: number): boolean {
    return this.picks[id] === this.now.right + 1;
  }
  get clock() {
    return null;
  }
  note(me: number) {
    if (this.time <= 0) return '';
    if (!this.open) return this.knew(me) ? 'Right!' : this.picks[me] ? 'Wrong!' : 'Too late!';
    return this.picks[me] ? 'Locked in. Waiting for the others' : 'Answer with W, A, S or D. Quick answers pay more';
  }
  secret(e: RaceEvent, me: number) {
    return e.type === 'mini' && e.what === 'tick' && e.ball !== me;
  }

  protected press() {
    return true;
  }
  protected tap(b: Ball, key: number) {
    if (!this.open || this.picks[b.id]) return;
    this.picks[b.id] = key;
    this.worth[b.id] = PAYS[1] + Math.ceil((PAYS[0] - PAYS[1]) * this.rest - 0.3);
    if (this.knew(b.id)) this.took[b.id] += this.time - this.asked;
    this.nod(b, 6);
  }

  protected play(_dt: number) {
    if (this.open) {
      if (this.time - this.asked < TRIVIA_ANSWER && this.picks.includes(0)) return;
      this.settledAt = this.time;
      this.events.push({ type: 'mini', what: 'bell', ball: -1, p: v3(0, 1, -4) });
      for (const b of this.balls) {
        if (this.knew(b.id)) this.gain(b, this.worth[b.id]);
        else if (this.picks[b.id]) this.events.push({ type: 'mini', what: 'foul', ball: b.id, p: { ...b.p } });
      }
      this.since = [...this.took];
      return;
    }
    if (this.time - this.settledAt < SHOW) return;
    if (this.round === TRIVIA_ROUNDS - 1) return this.end();
    this.round++;
    this.asked = this.time;
    this.settledAt = -1;
    this.picks = this.picks.map(() => 0);
  }

  think(b: Ball, brain: Brain): Wish {
    // Bots do not read: they know it or they guess, and need about as long as we do.
    if (fresh(brain, this.round)) {
      brain.wrong = brain.rng.chance(0.25 + this.round * 0.05 + brain.slip * 2);
      brain.t = brain.rng.range(2.6, 5) + brain.react * 3;
      brain.goal = v3(brain.rng.int(1, 3), 0, 0);
    }
    if (!this.open || this.picks[b.id] || brain.t > 0) return { to: null };
    return { to: null, key: ((this.now.right + (brain.wrong ? brain.goal!.x : 0)) % 4) + 1 };
  }
}
