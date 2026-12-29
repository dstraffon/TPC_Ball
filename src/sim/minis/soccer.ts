import { Ball } from '../race';
import { Vec3, addScaled, clamp, dot, v3 } from '../vec';
import { Brain, Spot, Wish, flat } from './base';
import { BEACH_R, bat } from './beach';
import { TEAMS } from '../../teams';
import { TeamMini } from './team';

/** Soccer: one big ball and two goals, at the left and at the right. */
export const SOCCER_HALF = 17;
export const SOCCER_GOAL = 7.2;
/** The first side to get this many wins at once. */
export const SOCCER_ENOUGH = 5;
/** From a goal to the next kick-off. */
const PAUSE = 1.8;
const REACH = 1.1;
const RELOAD = 0.45;
const TOP = 30;
/** Where the first, second and third of a side kick off: how far from the middle, and how far to the side. */
const LINE_UP = [[6.5, 2.5], [13, -2.5], [9.5, -8]];

export class Soccer extends TeamMini {
  readonly limit = 55;
  readonly behind = true;
  p = v3(0, BEACH_R, 0);
  v = v3();
  /** Seconds until the ball is in play again, or 0. */
  wait = 0;
  /** Who touched it last, or -1. */
  by = -1;
  /** For each side, who of them touched it last, and which mate did before that, or -1. */
  private last = [-1, -1];
  private helped = [-1, -1];
  /** Only for the noise: seconds since the last thud. */
  private hush = 0;
  private reload = this.balls.map(() => 0);

  constructor(seed: number, players = 4) {
    super(seed, players, { half: SOCCER_HALF, walls: true });
    this.lineUp();
  }

  protected packGame() {
    return [this.p.x, this.p.z, this.v.x, this.v.z, this.wait, this.by, ...this.last, ...this.helped, ...this.reload];
  }
  protected unpackGame(next: () => number) {
    this.p = v3(next(), BEACH_R, next());
    this.v = v3(next(), 0, next());
    this.wait = next();
    this.by = next();
    this.last = this.last.map(next);
    this.helped = this.helped.map(next);
    this.reload = this.reload.map(next);
  }

  /** Which way a side plays: 1 is to the right. */
  way(side: number): number {
    return side ? -1 : 1;
  }
  private lineUp() {
    for (const b of this.balls) {
      const w = this.way(this.sides[b.id]);
      const [back, z] = LINE_UP[this.slot(b.id)];
      this.put(b, v3(-w * back, b.stats.radius, z));
      b.v = v3();
      b.yaw = b.prevYaw = (w * Math.PI) / 2;
    }
  }

  radar(): Spot[] {
    return [{ what: 'ball', x: this.p.x, z: this.p.z }];
  }

  protected press(b: Ball): boolean {
    if (this.wait > 0 || flat(b.p, this.p) > BEACH_R + b.stats.radius + REACH) return super.press(b);
    if (this.reload[b.id] > 0) return true;
    this.reload[b.id] = RELOAD;
    const d = flat(this.p, b.p) || 1;
    // Where it lies counts more than which way we face, like a real kick.
    const n = v3(((this.p.x - b.p.x) / d) * 1.5 + Math.sin(b.yaw), 0, ((this.p.z - b.p.z) / d) * 1.5 + Math.cos(b.yaw));
    const l = Math.hypot(n.x, n.z) || 1;
    this.v = v3((n.x / l) * 28, 0, (n.z / l) * 28);
    this.touch(b.id);
    this.events.push({ type: 'mini', what: 'kick', ball: b.id, p: { ...this.p } });
    return true;
  }
  private touch(id: number) {
    this.by = id;
    const s = this.sides[id];
    if (this.last[s] === id) return;
    this.helped[s] = this.last[s];
    this.last[s] = id;
  }

  protected play(dt: number) {
    this.reload = this.reload.map((t) => Math.max(0, t - dt));
    if (this.wait > 0) {
      this.wait = Math.max(0, this.wait - dt);
      if (!this.wait) this.lineUp();
      return;
    }
    const pace = Math.hypot(this.v.x, this.v.z);
    if (pace > 0.01) addScaled(this.v, this.v, Math.min(TOP, pace * Math.exp(-0.55 * dt)) / pace - 1);
    // Rolls out of the corners by itself, where nobody could get behind it.
    for (const k of ['x', 'z'] as const)
      if (Math.min(Math.abs(this.p.x), Math.abs(this.p.z)) > SOCCER_HALF - 3.4) this.v[k] -= Math.sign(this.p[k]) * 14 * dt;
    addScaled(this.p, this.v, dt);
    this.hush += dt;
    for (const b of this.balls)
      if (bat(this, b, this, this.hush > 0.15)) {
        this.touch(b.id);
        this.hush = 0;
      }
    this.edge();
  }

  private edge() {
    const { p, v } = this;
    const side = Math.sign(p.x);
    if (Math.abs(p.z) < SOCCER_GOAL - 0.5) {
      if (Math.abs(p.x) > SOCCER_HALF + 0.7) this.into(side > 0 ? 0 : 1);
    } else if (Math.abs(p.x) > SOCCER_HALF - BEACH_R) {
      p.x = side * (SOCCER_HALF - BEACH_R);
      if (v.x * side > 0) v.x *= -0.8;
    }
    const lim = (Math.abs(p.x) > SOCCER_HALF - 0.5 ? SOCCER_GOAL : SOCCER_HALF) - BEACH_R;
    if (Math.abs(p.z) > lim) {
      const s = Math.sign(p.z);
      p.z = s * lim;
      if (v.z * s > 0) v.z *= -0.8;
    }
  }

  /** The side whose way the ball went in scores, whoever touched it. */
  private into(side: number) {
    this.goal(side);
    this.events.push({ type: 'mini', what: 'goal', ball: side, p: { ...this.p } });
    const scorer = this.last[side];
    if (scorer >= 0) {
      this.gain(this.balls[scorer], 3);
      if (this.helped[side] >= 0) this.gain(this.balls[this.helped[side]], 1);
    }
    this.wait = PAUSE;
    this.by = -1;
    this.last = [-1, -1];
    this.helped = [-1, -1];
    this.p = v3(0, BEACH_R, 0);
    this.v = v3();
    if (this.goals[side] >= SOCCER_ENOUGH || this.time > this.limit) this.end();
  }

  note(me: number) {
    return this.time <= 0 ? '' : this.wait > 0 ? 'Goal!' : this.time < 6 ? `Score in the ${TEAMS[1 - this.sides[me]].name.toLowerCase()} goal. Space kicks` : '';
  }

  think(b: Ball, brain: Brain): Wish {
    if (this.wait > 0) return { to: null };
    const w = this.way(this.sides[b.id]);
    const mates = this.mates(b.id);
    if (brain.t <= 0 || !brain.goal) {
      brain.t = brain.react * brain.rng.range(0.6, 1.4);
      const off = () => brain.rng.range(-1, 1) * (0.35 + brain.slip * 6);
      brain.goal = v3(off(), 0, off());
      brain.wrong = brain.rng.chance(brain.slip * 2);
      // Whoever is closer to a shot goes for it, and the other minds the goal.
      const cost = (o: Ball) => flat(o.p, this.p) + ((o.p.x - this.p.x) * w > 0 ? 5 : 0);
      const attacks = mates.every((o) => cost(b) < cost(o) + (brain.key === 1 ? 1 : -1));
      // A third one waits in the middle for a loose ball.
      const deeper = mates.some((o) => (o.p.x - b.p.x) * w < 0 && mates.some((q) => q !== o && cost(q) < cost(o)));
      brain.key = attacks ? 1 : deeper ? 2 : 0;
    }
    const off = brain.goal;
    const t = clamp(flat(this.p, b.p) / 22, 0, 0.5);
    const at: Vec3 = v3(this.p.x + this.v.x * t, 0, this.p.z + this.v.z * t);
    if (brain.key === 2) return { to: v3(clamp(at.x - w * 7, -SOCCER_HALF + 4, SOCCER_HALF - 4) + off.x, 0, (at.z > 0 ? -1 : 1) * 5 + off.z * 2) };
    if (brain.key === 0) return { to: v3(-w * (SOCCER_HALF - 3) + off.x, 0, at.z * 0.3 + off.z * 2) };
    // Behind the ball as seen from their goal, then straight through it.
    // Away from whoever minds that goal.
    const keeper = this.foes(b.id).reduce((p, o) => (o.p.x * w > p.p.x * w ? o : p));
    const aim = v3(w * SOCCER_HALF - at.x, 0, (keeper.p.z > 0 ? -1 : 1) * 3.4 + off.z - at.z);
    const l = Math.hypot(aim.x, aim.z) || 1;
    const n = v3(aim.x / l, 0, aim.z / l);
    const rel = v3(at.x - b.p.x, 0, at.z - b.p.z);
    const lined = dot(rel, n) / (Math.hypot(rel.x, rel.z) || 1);
    if (lined > 0.8) return { to: v3(at.x + n.x, 0, at.z + n.z), jump: !brain.wrong && lined > 0.9 && flat(this.p, b.p) < 3.2 };
    const back = v3(at.x - n.x * 3.6 + off.x, 0, at.z - n.z * 3.6 + off.z);
    // In front of it: go around, on the nearer side.
    if (lined < 0) {
      const side = rel.x * n.z - rel.z * n.x > 0 ? 1 : -1;
      back.x -= n.z * side * 3;
      back.z += n.x * side * 3;
    }
    const lim = SOCCER_HALF - 1;
    return { to: v3(clamp(back.x, -lim, lim), 0, clamp(back.z, -lim, lim)) };
  }
}
