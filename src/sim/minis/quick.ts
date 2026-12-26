import { Ball } from '../race';
import { Rng } from '../rng';
import { v3 } from '../vec';
import { Brain, Wish } from './base';
import { Stand, fresh } from './stand';

/** Quick Draw: press when the lamp turns green, and not a moment sooner. */
export const QUICK_ROUND = 6.4;
export const QUICK_ROUNDS = 6;
/** How long after the signal a press still counts. */
const LATE = 1.3;
const PAYS = [4, 2, 1, 0];
/** What `react` holds for someone who has not pressed, and for one who was too early. */
export const WAITING = -1, FOUL = -2;

interface Call {
  /** When it turns green, and when it only pretends to, in seconds into the round. */
  green: number;
  fakes: number[];
}
/** How long a fake color stays on. */
export const FAKE = 0.45;

export class Quick extends Stand {
  readonly limit = QUICK_ROUND * QUICK_ROUNDS;
  private readonly calls: Call[];
  /** Seconds from the signal to each racer's press. */
  react = [WAITING, WAITING, WAITING, WAITING];

  constructor(seed: number) {
    super(seed, { half: 12, walls: true }, [-7.5, -2.5, 2.5, 7.5].map((x) => ({ x, z: 5 })));
    const rng = new Rng(seed ^ 0x9d1c);
    this.calls = Array.from({ length: QUICK_ROUNDS }, (_, i) => {
      const green = rng.range(1.8, 4.3);
      // No tricks in the first round.
      const fakes = i && rng.chance(0.65) ? [rng.range(0.9, green - 0.75)] : [];
      return { green, fakes };
    });
  }

  protected packGame() {
    return this.react;
  }
  protected unpackGame(next: () => number) {
    this.react = this.react.map(next);
  }

  get round(): number {
    return Math.min(QUICK_ROUNDS - 1, Math.max(0, Math.floor(this.time / QUICK_ROUND)));
  }
  get into(): number {
    return this.time - this.round * QUICK_ROUND;
  }
  get lamp(): 'red' | 'fake' | 'green' | 'off' {
    const { green, fakes } = this.calls[this.round];
    const t = this.into;
    if (this.time < 0 || t > green + LATE) return 'off';
    return t >= green ? 'green' : fakes.some((f) => t >= f && t < f + FAKE) ? 'fake' : 'red';
  }
  get clock() {
    return null;
  }
  get cue() {
    return { red: 'Wait for green…', fake: 'Wait for green…', green: 'Now!', off: `${this.round + 1} of ${QUICK_ROUNDS}` }[this.lamp];
  }
  note(me: number) {
    const r = this.react[me];
    return r === FOUL ? 'Too early!' : r >= 0 ? `${r.toFixed(2)} s` : '';
  }

  protected press(b: Ball): boolean {
    const { lamp } = this;
    if (lamp === 'off' || this.react[b.id] !== WAITING) return true;
    if (lamp === 'green') {
      this.react[b.id] = this.into - this.calls[this.round].green;
      this.nod(b, 6);
    } else {
      this.react[b.id] = FOUL;
      this.events.push({ type: 'mini', what: 'foul', ball: b.id, p: { ...b.p } });
    }
    return true;
  }

  protected play(dt: number) {
    const was = this.into - dt;
    const { green } = this.calls[this.round];
    if (was < green && this.into >= green) this.events.push({ type: 'mini', what: 'bell', ball: -1, p: v3(0, 3, -5) });
    if (was < green + LATE && this.into >= green + LATE)
      for (const b of this.balls) {
        const r = this.react[b.id];
        if (r < 0) continue;
        const pay = PAYS[this.react.filter((o) => o >= 0 && o < r).length];
        if (pay) this.gain(b, pay);
      }
    if (this.round > 0 && was < 0) this.react = this.react.map(() => WAITING);
  }

  think(b: Ball, brain: Brain): Wish {
    if (fresh(brain, this.round)) {
      brain.goal = v3(0.17 + brain.react * brain.rng.range(0.25, 0.95), 0, 0);
      brain.wrong = brain.rng.chance(0.04 + brain.slip);
    }
    if (this.react[b.id] !== WAITING) return { to: null };
    const { green, fakes } = this.calls[this.round];
    const from = brain.wrong && fakes.length ? fakes[0] : green;
    return { to: null, jump: this.into > from + brain.goal!.x };
  }
}
