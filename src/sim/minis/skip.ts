import { Ball } from '../race';
import { addScaled, v3, wrapAngle } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Bar Hop: jump the bar that sweeps the floor. It gets faster, turns back, and brings a friend. */
export const SKIP_RADIUS = 12.4;
export const BAR_Y = 0.55;
export const BAR_R = 0.35;
export const POST_R = 1.2;
/** It stops and turns back at these times, in seconds. */
const TURNS = [11, 20, 31, 42];
/** How long it stands still first. */
const PAUSE = 0.9;
/** The second arm comes up during this turn. */
export const SECOND_ARM = TURNS[1];
const START = 1.75;
const FASTER = 0.04;

/** How far the bar has turned after `t` seconds, and how fast and which way it is going. */
export function barAt(t: number): { angle: number; speed: number } {
  let angle = 0;
  let from = 0;
  let dir = 1;
  for (const stop of [...TURNS, Infinity]) {
    const to = Math.min(t, stop);
    if (to > from) angle += dir * (START * (to - from) + (FASTER / 2) * (to * to - from * from));
    if (t < stop) return { angle, speed: t < from ? 0 : dir * (START + FASTER * t) };
    from = stop + PAUSE;
    dir = -dir;
  }
  return { angle, speed: 0 };
}

export class Skip extends Mini {
  readonly kind = 'last';

  constructor(seed: number, players = 4) {
    super(seed, players, { half: SKIP_RADIUS, round: true, posts: [{ x: 0, z: 0, r: POST_R }] }, 3, 8.4);
  }

  get bar() {
    return barAt(this.time);
  }
  get arms(): number {
    return this.time >= SECOND_ARM + PAUSE ? 2 : 1;
  }
  /** Which way each arm points. The first one starts between two balls. */
  directions(t = this.time): number[] {
    const { angle } = barAt(t);
    return Array.from({ length: this.arms }, (_, k) => angle + k * Math.PI);
  }

  protected play(dt: number) {
    for (const t of TURNS) if (this.time >= t && this.time - dt < t) this.events.push({ type: 'mini', what: 'flip', ball: -1, p: v3() });
    const { speed } = this.bar;
    if (!speed) return;
    for (const a of this.directions()) {
      const [ux, uz] = [Math.sin(a), Math.cos(a)];
      for (const b of this.balls) {
        if (b.state !== 'racing' || b.shieldT > 0 || b.reelT > 0.5) continue;
        const along = b.p.x * ux + b.p.z * uz;
        if (along < POST_R || along > SKIP_RADIUS + 0.5) continue;
        const aside = Math.hypot(b.p.x - ux * along, b.p.z - uz * along);
        if (Math.hypot(aside, b.p.y - BAR_Y) > b.stats.radius + BAR_R) continue;
        // Swept along and out over the edge.
        const push = Math.sign(speed) * (Math.abs(speed) * along * 0.7 + 9);
        b.v = v3(uz * push, 8, -ux * push);
        addScaled(b.v, v3(ux, 0, uz), 10);
        b.grounded = false;
        b.reelT = 1.2;
        this.events.push({ type: 'bonk', ball: b.id, kind: 'sweeper', p: v3(ux * along, BAR_Y, uz * along) });
      }
    }
  }

  think(b: Ball, brain: Brain): Wish {
    const here = Math.atan2(b.p.x, b.p.z);
    const { speed } = this.bar;
    let soon = Infinity;
    if (speed)
      for (const a of this.directions()) {
        let gap = wrapAngle(here - a) * Math.sign(speed);
        if (gap < 0) gap += Math.PI * 2;
        soon = Math.min(soon, gap / Math.abs(speed));
      }
    // Decides once for each pass whether to get it right.
    if (soon > 0.75) brain.key = -1;
    else if (brain.key < 0) {
      brain.key = 1;
      brain.wrong = brain.rng.chance(brain.slip * (0.45 + this.time / 60));
      brain.t = brain.rng.range(0.26, 0.42);
    }
    // Keeps its distance from the post, the edge and the others.
    if (!brain.goal || brain.rng.chance(0.004)) {
      const a = here + brain.rng.range(-0.5, 0.5);
      const r = brain.rng.range(7.3, 9.7);
      brain.goal = v3(Math.sin(a) * r, 0, Math.cos(a) * r);
    }
    const near = this.balls.find((o) => o !== b && o.state === 'racing' && flat(o.p, b.p) < 3);
    if (near) brain.goal = v3(b.p.x * 1.2 - near.p.x * 0.2, 0, b.p.z * 1.2 - near.p.z * 0.2);
    const r = Math.hypot(brain.goal.x, brain.goal.z) || 1;
    if (r > 10 || r < 5.5) brain.goal = v3((brain.goal.x / r) * 8.5, 0, (brain.goal.z / r) * 8.5);
    return { to: brain.goal, jump: b.grounded && !brain.wrong && brain.key > 0 && soon < (brain.t > 0.26 ? brain.t : 0.36) };
  }
}
