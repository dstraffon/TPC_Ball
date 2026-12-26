import { Ball, Input } from '../race';
import { v3 } from '../vec';
import { Brain, Floor, Mini } from './base';

/** Direction keys, as one press at a time. */
export const UP = 1, RIGHT = 2, DOWN = 3, LEFT = 4;

/** Games where nobody rolls: everyone has their own spot, and only presses count. */
export abstract class Stand extends Mini {
  readonly kind = 'score';
  /** The direction each racer holds down, or 0. */
  held = [0, 0, 0, 0];

  constructor(seed: number, floor: Floor, readonly spots: { x: number; z: number }[]) {
    super(seed, floor);
    for (const b of this.balls) {
      this.put(b, v3(spots[b.id].x, b.stats.radius, spots[b.id].z));
      b.yaw = b.prevYaw = 0;
    }
  }

  protected tap(_b: Ball, _key: number) {}

  protected packMore() {
    return [...this.held, ...super.packMore()];
  }
  protected unpackMore(next: () => number) {
    this.held = this.held.map(next);
    super.unpackMore(next);
  }
  protected stepBall(b: Ball, input: Input, dt: number) {
    const { steer: x, throttle: y } = input;
    const key = Math.max(Math.abs(x), Math.abs(y)) < 0.5 ? 0 : Math.abs(x) > Math.abs(y) ? (x > 0 ? RIGHT : LEFT) : y > 0 ? UP : DOWN;
    if (key && key !== this.held[b.id]) this.tap(b, key);
    this.held[b.id] = key;
    super.stepBall(b, { ...input, steer: 0, throttle: 0 }, dt);
  }
  /** A press that counted: a small hop and a click. */
  protected nod(b: Ball, up = 0) {
    if (up && b.grounded) {
      b.v.y = up;
      b.grounded = false;
    }
    this.events.push({ type: 'mini', what: 'tick', ball: b.id, p: { ...b.p } });
  }
}

/** Starts a bot's thinking over when a new round begins. Says whether it just did. */
export function fresh(brain: Brain, round: number): boolean {
  if (brain.key === round) return false;
  brain.key = round;
  return true;
}
