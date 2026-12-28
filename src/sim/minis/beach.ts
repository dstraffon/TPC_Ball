import { Ball } from '../race';
import { Rng } from '../rng';
import { Vec3, addScaled, clamp, dot, v3 } from '../vec';
import { Brain, Mini, Wish, flat, wallAt } from './base';

/** Beach Bash: a goal each, and any side without one is a wall. Knock beach balls into the others and keep them out of yours. */
export const BEACH_R = 1.5;
export const GOAL_HALF = 5;
const HALF = 13.5;
/** When each ball comes into play. */
const ARRIVE = [0.3, 9, 22];
const FRESH = 1.2;
const TOP = 24;
const START = 5;

export interface BeachBall {
  p: Vec3;
  v: Vec3;
  /** Seconds until it drops into the middle, or 0 when it is in play. */
  wait: number;
  /** Who touched it last, or -1. */
  by: number;
}

export class Beach extends Mini {
  readonly kind = 'score';
  readonly limit = 50;
  beach: BeachBall[] = ARRIVE.map((wait) => ({ p: v3(0, BEACH_R, 0), v: v3(), wait, by: -1 }));
  private served = 0;
  /** Which way each side of the floor lies from the middle. A square, or a pentagon for five. */
  readonly edges: Vec3[];
  /** The side each racer's goal is on. Two racers face each other. */
  readonly goals: number[];

  constructor(seed: number, players = 4) {
    const sides = Math.max(4, players);
    super(seed, players, { half: HALF, walls: true, ...(sides > 4 && { sides }) });
    this.edges = Array.from({ length: sides }, (_, i) => wallAt(i, sides));
    this.goals = this.balls.map((b) => (players === 2 ? b.id * 2 : b.id));
    this.tally = this.balls.map(() => START);
    for (const b of this.balls) {
      const g = this.mine(b.id);
      this.put(b, v3(g.x * 9.6, b.stats.radius, g.z * 9.6));
    }
  }

  /** Which way a racer's own goal lies. */
  private mine(id: number): Vec3 {
    return this.edges[this.goals[id]];
  }

  protected packGame() {
    return [this.served, ...this.beach.flatMap((o) => [o.p.x, o.p.z, o.v.x, o.v.z, o.wait, o.by])];
  }
  protected unpackGame(next: () => number) {
    this.served = next();
    for (const o of this.beach) {
      o.p = v3(next(), BEACH_R, next());
      o.v = v3(next(), 0, next());
      o.wait = next();
      o.by = next();
    }
  }

  protected play(dt: number) {
    for (const o of this.beach) {
      if (o.wait > 0) {
        if ((o.wait -= dt) > 0) continue;
        o.wait = 0;
        // Between two goals, so it is nobody's fault.
        const rng = new Rng((this.seed ^ Math.imul(++this.served, 0x9e3779b1)) >>> 0);
        const n = this.edges.length;
        const a = ((rng.int(0, n - 1) + 0.5) * Math.PI * 2) / n + rng.range(-0.25, 0.25);
        o.p = v3(0, BEACH_R, 0);
        o.v = v3(Math.sin(a) * 9, 0, -Math.cos(a) * 9);
        o.by = -1;
      }
      const pace = Math.hypot(o.v.x, o.v.z);
      // Slows to a steady roll, and never quite stops.
      const want = pace > 9 ? pace - (pace - 9) * dt * 0.6 : pace + dt * 4;
      if (pace > 0.01) addScaled(o.v, o.v, Math.min(want, TOP) / pace - 1);
      addScaled(o.p, o.v, dt);
      for (const b of this.balls) if (bat(o, b, this)) o.by = b.id;
      this.edge(o);
    }
    for (let i = 0; i < this.beach.length; i++)
      for (let j = i + 1; j < this.beach.length; j++) {
        const [a, b] = [this.beach[i], this.beach[j]];
        const d = flat(a.p, b.p) || 0.01;
        if (a.wait > 0 || b.wait > 0 || d > BEACH_R * 2) continue;
        const n = v3((b.p.x - a.p.x) / d, 0, (b.p.z - a.p.z) / d);
        const into = dot(a.v, n) - dot(b.v, n);
        addScaled(a.p, n, (d - BEACH_R * 2) / 2);
        addScaled(b.p, n, (BEACH_R * 2 - d) / 2);
        if (into <= 0) continue;
        addScaled(a.v, n, -into);
        addScaled(b.v, n, into);
      }
  }

  private edge(o: BeachBall) {
    for (const [side, n] of this.edges.entries()) {
      const g = this.goals.indexOf(side);
      const out = dot(o.p, n);
      const aside = Math.abs(o.p.x * n.z + o.p.z * n.x);
      if (g >= 0 && aside < GOAL_HALF - 0.4) {
        if (out < HALF + 0.6) continue;
        this.gain(this.balls[g], -1, v3(n.x * HALF, 1, n.z * HALF));
        if (o.by >= 0 && o.by !== g) this.gain(this.balls[o.by], 1);
        this.events.push({ type: 'mini', what: 'burst', ball: g, p: { ...o.p } });
        o.wait = FRESH;
        o.p = v3(0, BEACH_R, 0);
        o.v = v3();
        return;
      }
      if (out < HALF - BEACH_R) continue;
      addScaled(o.p, n, HALF - BEACH_R - out);
      const vn = dot(o.v, n);
      if (vn > 0) addScaled(o.v, n, -vn * 1.95);
    }
  }

  think(b: Ball, brain: Brain): Wish {
    const g = this.mine(b.id);
    const home = v3(g.x * 10.8, 0, g.z * 10.8);
    // The ball that would get here first, or the nearest one.
    let best: BeachBall | null = null;
    let worst = Infinity;
    for (const o of this.beach) {
      if (o.wait > 0) continue;
      const toward = dot(o.v, g);
      const eta = toward > 1 ? (HALF - dot(o.p, g)) / toward : 4 + flat(o.p, home) / 6;
      if (eta < worst) {
        worst = eta;
        best = o;
      }
    }
    if (brain.t <= 0) {
      brain.t = brain.rng.range(0.3, 0.8);
      brain.goal = v3(brain.rng.range(-1, 1), 0, brain.rng.range(-1, 1));
    }
    const off = brain.goal!;
    const wild = 0.4 + brain.slip * 7;
    if (!best) return { to: home };
    const deep = dot(best.p, g);
    const t = clamp(flat(best.p, b.p) / 20, 0, 0.6);
    const ahead = v3(best.p.x + best.v.x * t, 0, best.p.z + best.v.z * t);
    // Get behind it, on the goal's side, then drive through it.
    if (deep > -2 && dot(b.p, g) > deep - 0.3) return { to: v3(ahead.x + off.x * wild * 0.5, 0, ahead.z + off.z * wild * 0.5) };
    const along = v3(-g.z, 0, g.x);
    const across = clamp(dot(ahead, along), -GOAL_HALF, GOAL_HALF) * 0.8;
    return { to: v3(home.x + along.x * across + off.x * wild, 0, home.z + along.z * across + off.z * wild) };
  }
}

/** A racer runs into a big light ball. Says whether they touched it. */
export function bat(o: { p: Vec3; v: Vec3; by: number }, b: Ball, game: Pick<Mini, 'events'>, loud = true): boolean {
  const d = v3(o.p.x - b.p.x, (o.p.y - b.p.y) * 0.6, o.p.z - b.p.z);
  const over = BEACH_R + b.stats.radius - (Math.hypot(d.x, d.y, d.z) || 0.01);
  if (over <= 0) return false;
  const far = Math.hypot(d.x, d.z) || 0.01;
  const n = v3(d.x / far, 0, d.z / far);
  addScaled(o.p, n, over);
  const into = dot(b.v, n) - dot(o.v, n);
  if (into <= 0) return false;
  addScaled(o.v, n, into * 1.5 + 2);
  addScaled(b.v, n, -into * 0.25);
  if (loud && (into > 4 || (o.by !== b.id && into > 1.5))) game.events.push({ type: 'bump', a: b.id, b: b.id, power: into * 0.6, p: v3(b.p.x + n.x, 1.2, b.p.z + n.z) });
  return true;
}
