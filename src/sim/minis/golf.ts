import { Ball, Input } from '../race';
import { Rng } from '../rng';
import { addScaled, clamp, v3, wrapAngle } from '../vec';
import { Block, Brain, Mini, Spot, Wish, flat } from './base';

/** Mini Golf: everyone plays the same three holes at once, and their ball is the golf ball. */
export const GOLF_HOLES = 3;
/** Seconds for each hole. */
export const GOLF_TIME = 22;
/** Seconds between two holes. */
const PAUSE = 2;
/** What a hole pays for one stroke, two strokes, and so on. The last one counts for everything after it. */
const PAYS = [6, 4, 3, 2, 1];
export const CUP_R = 1.45;
/** Faster than this and a ball skips over the cup. */
const SINKS = 15;
/** How fast a ball leaves, softest and hardest. */
const SOFT = 5, HARD = 36;
/** Seconds of holding for a full swing. Hold on and it goes down again. */
const SWING = 1;
/** Slow enough to be hit again. */
const SLOW = 2;
/** How a ball slows down: in proportion to its speed, and by this much anyhow. */
const DRAG = 0.75, GRASS = 3.2;
/** How fast it aims: gently at first, for the last bit, then faster. */
const AIM = [0.5, 2.4];
const HALF = 17;

interface Layout {
  tee: { x: number; z: number };
  cup: { x: number; z: number };
  blocks: Block[];
  /** The last block slides this far to both sides along x, once in this many seconds. */
  slide?: [number, number];
}
/** A wall, by its middle and its size. */
const wall = (x: number, z: number, w: number, d: number): Block => ({ x, z, w, d, h: 1.3 });
/** Everyone tees off at the bottom of the screen, towards the top. */
export const LAYOUTS: readonly Layout[] = [
  // An island in the middle: left, right, or off the side.
  { tee: { x: 0, z: 13.5 }, cup: { x: 0, z: -12 }, blocks: [wall(0, 1, 11, 2), wall(0, -5.5, 5, 1.6)] },
  // Two walls to weave through.
  { tee: { x: -9, z: 13.5 }, cup: { x: 10, z: -13 }, blocks: [wall(-8.5, 5, 17, 1.6), wall(8.5, -5, 17, 1.6)] },
  // Round the corner.
  { tee: { x: 9, z: 13.5 }, cup: { x: 10, z: -12 }, blocks: [wall(5, -2, 24, 1.8), wall(-3, -11, 1.6, 6)] },
  // Pinball.
  { tee: { x: 0, z: 13.5 }, cup: { x: 0, z: -13 }, blocks: [[0, 5], [-8, 3], [8, 3], [-4, -2], [4, -2], [-10, -5], [10, -5], [0, -7]].map(([x, z]) => wall(x, z, 2.4, 2.4)) },
  // A gate that slides across the gap.
  { tee: { x: 0, z: 13.5 }, cup: { x: 0, z: -11 }, blocks: [wall(-11.5, 0, 11, 1.8), wall(11.5, 0, 11, 1.8), wall(0, -2.4, 6, 1.6)], slide: [5, 4] },
  // The cup sits in a box that is open at the far side.
  { tee: { x: -8, z: 13.5 }, cup: { x: 3, z: -7 }, blocks: [wall(3, -2.6, 11, 1.6), wall(-1.7, -6.6, 1.6, 6.5), wall(7.7, -6.6, 1.6, 6.5), wall(-11, 2, 6, 1.6)] },
];

export class Golf extends Mini {
  readonly kind = 'score';
  readonly behind = true;
  readonly holds = true;
  /** High enough to look over our own ball, along the line of the shot. */
  readonly above = 10;
  protected readonly spring = 0.8;
  /** Which three of the layouts are played. The same for everyone, from the seed. */
  readonly course: Layout[];
  hole = 0;
  /** When this hole began, and when it was over, or -1. */
  began = 0;
  doneAt = -1;
  /** On this hole. */
  strokes = this.balls.map(() => 0);
  sunk = this.balls.map(() => false);
  /** Seconds the button has been down, or -1. */
  hold = this.balls.map(() => -1);
  /** How long each has been turning. */
  private turn = this.balls.map(() => 0);

  constructor(seed: number, players = 4) {
    super(seed, players, { half: HALF, walls: true, clear: 9 });
    this.course = new Rng(seed ^ 0x601f).shuffle([...LAYOUTS]).slice(0, GOLF_HOLES);
    this.teeUp();
  }

  protected packGame() {
    return [this.hole, this.began, this.doneAt, ...this.strokes, ...this.sunk.map(Number), ...this.hold, ...this.turn];
  }
  protected unpackGame(next: () => number) {
    this.hole = next();
    this.began = next();
    this.doneAt = next();
    this.strokes = this.strokes.map(next);
    this.sunk = this.sunk.map(() => !!next());
    this.hold = this.hold.map(next);
    this.turn = this.turn.map(next);
  }

  get layout(): Layout {
    return this.course[this.hole];
  }
  get cup() {
    return this.layout.cup;
  }
  get blocks(): readonly Block[] {
    // The floor asks for these before there is a course.
    return this.course ? this.blocksAt(this.time) : [];
  }
  private blocksAt(time: number): readonly Block[] {
    const { blocks, slide } = this.layout;
    if (!slide) return blocks;
    const last = blocks[blocks.length - 1];
    return [...blocks.slice(0, -1), { ...last, x: last.x + slide[0] * Math.sin((Math.max(0, time) * Math.PI * 2) / slide[1]) }];
  }
  get playing(): boolean {
    return this.time > 0 && this.doneAt < 0;
  }
  get clock() {
    return this.doneAt < 0 ? clamp(this.began + GOLF_TIME - this.time, 0, GOLF_TIME) : null;
  }
  get cue() {
    return this.hole < GOLF_HOLES - 1 ? 'Next hole!' : 'All done!';
  }
  /** How hard that racer is about to hit, from 0 to 1, or -1. */
  power(id: number): number {
    const t = this.hold[id];
    return t < 0 ? -1 : 1 - Math.abs(((t / SWING) % 2) - 1);
  }
  /** Can that racer hit right now? */
  ready(id: number): boolean {
    const { v } = this.balls[id];
    return this.playing && !this.sunk[id] && Math.hypot(v.x, v.z) < SLOW;
  }
  note(me: number) {
    if (this.time <= 0) return '';
    const n = this.strokes[me];
    const hole = `Hole ${this.hole + 1} of ${GOLF_HOLES}`;
    if (this.sunk[me]) return n === 1 ? 'Hole in one!' : `In the hole with ${n} strokes`;
    if (!this.playing) return hole;
    if (this.hold[me] >= 0) return 'Let go to hit';
    return n ? `${hole}, ${n} ${n === 1 ? 'stroke' : 'strokes'}` : `${hole}. Aim with A and D, hold Space to swing`;
  }
  radar(): Spot[] {
    return [{ what: 'hole', ...this.cup }];
  }

  private teeUp() {
    const { tee } = this.layout;
    for (const b of this.balls) {
      this.put(b, v3(tee.x + (b.id - (this.players - 1) / 2) * 2.5, b.stats.radius, tee.z));
      b.v = v3();
      b.yaw = b.prevYaw = Math.PI;
    }
  }

  protected stepBall(b: Ball, input: Input, dt: number) {
    const i = b.id;
    b.reelT = 0;
    if (this.sunk[i]) {
      // Drops out of sight, and out of everyone's way.
      b.v = v3();
      b.p.y = Math.max(-2.6, b.p.y - 9 * dt);
      return;
    }
    const x = clamp(input.steer, -1, 1);
    this.turn[i] = x ? this.turn[i] + dt : 0;
    b.yaw = wrapAngle(b.yaw - x * (AIM[0] + (AIM[1] - AIM[0]) * clamp(this.turn[i] / 0.6, 0, 1)) * dt);

    if (input.jump) {
      if (this.hold[i] >= 0) this.hold[i] += dt;
      else if (this.ready(i)) this.hold[i] = 0;
    } else if (this.hold[i] >= 0) {
      const speed = SOFT + (HARD - SOFT) * this.power(i);
      this.hold[i] = -1;
      if (this.playing) {
        b.v = v3(Math.sin(b.yaw) * speed, 0, Math.cos(b.yaw) * speed);
        this.strokes[i]++;
        this.events.push({ type: 'mini', what: 'kick', ball: i, p: { ...b.p } });
      }
    }
    this.roll(b, dt);
    this.settle(b);
  }
  private roll(b: { v: Ball['v']; p: Ball['p'] }, dt: number) {
    b.v.y = 0;
    const pace = Math.hypot(b.v.x, b.v.z);
    if (pace > 0) addScaled(b.v, b.v, Math.max(0, pace - (pace * DRAG + GRASS) * dt) / pace - 1);
    addScaled(b.p, b.v, dt);
  }
  private falls(p: { x: number; z: number }, v: { x: number; z: number }) {
    return flat(p, this.cup) < CUP_R && Math.hypot(v.x, v.z) < SINKS;
  }

  protected play() {
    if (this.playing) {
      for (const b of this.balls) {
        if (this.sunk[b.id] || !this.falls(b.p, b.v)) continue;
        this.sunk[b.id] = true;
        this.hold[b.id] = -1;
        b.v = v3();
        b.p.x = this.cup.x;
        b.p.z = this.cup.z;
        // Shoved in by someone else before the first stroke still counts as one.
        this.gain(b, PAYS[clamp(this.strokes[b.id] - 1, 0, PAYS.length - 1)], v3(this.cup.x, 1, this.cup.z));
        this.events.push({ type: 'mini', what: 'sink', ball: b.id, p: v3(this.cup.x, 0.5, this.cup.z) });
      }
      if (this.time - this.began < GOLF_TIME && this.sunk.includes(false)) return;
      this.doneAt = this.time;
      this.hold = this.hold.map(() => -1);
      if (this.hole === GOLF_HOLES - 1) this.end();
      return;
    }
    if (this.time - this.doneAt < PAUSE) return;
    this.hole++;
    this.began = this.time;
    this.doneAt = -1;
    this.strokes = this.strokes.map(() => 0);
    this.sunk = this.sunk.map(() => false);
    this.teeUp();
  }

  /* ---- Bots ---- */

  private fields = new Map<Layout, Float32Array>();
  /** Metres to roll from a spot to the cup, around the walls. */
  private toCup(x: number, z: number): number {
    let far = this.fields.get(this.layout);
    if (!far) this.fields.set(this.layout, (far = this.survey()));
    const at = (v: number) => clamp(Math.floor(v + HALF), 0, HALF * 2 - 1);
    return far[at(z) * HALF * 2 + at(x)];
  }
  private survey(): Float32Array {
    const n = HALF * 2;
    const { blocks, slide } = this.layout;
    const walls = slide ? blocks.slice(0, -1) : blocks;
    const shut = (x: number, z: number) => x < 1 || z < 1 || x > n - 2 || z > n - 2 || walls.some((o) => Math.abs(x + 0.5 - HALF - o.x) < o.w / 2 + 0.7 && Math.abs(z + 0.5 - HALF - o.z) < o.d / 2 + 0.7);
    const far = new Float32Array(n * n).fill(99);
    const start = Math.floor(this.cup.z + HALF) * n + Math.floor(this.cup.x + HALF);
    far[start] = 0;
    const todo = [start];
    for (let k = 0; k < todo.length; k++) {
      const [x, z] = [todo[k] % n, Math.floor(todo[k] / n)];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (shut(x + dx, z + dz)) continue;
        const to = (z + dz) * n + x + dx;
        const d = far[todo[k]] + Math.hypot(dx, dz);
        if (d >= far[to] - 0.01) continue;
        far[to] = d;
        todo.push(to);
      }
    }
    return far;
  }
  /** Where a shot would end up: how far from the cup, or below zero when it drops. */
  private tryOut(b: Ball, yaw: number, power: number): number {
    const speed = SOFT + (HARD - SOFT) * power;
    const q = { p: { ...b.p }, v: v3(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed) };
    const R = b.stats.radius;
    const dt = 1 / 40;
    for (let t = 0; t < 6; t += dt) {
      this.roll(q, dt);
      if (this.falls(q.p, q.v)) return t / 10 - 1;
      if (q.v.x === 0 && q.v.z === 0) break;
      for (const k of ['x', 'z'] as const)
        if (Math.abs(q.p[k]) > HALF - R) {
          q.p[k] = Math.sign(q.p[k]) * (HALF - R);
          q.v[k] *= -0.05 - this.spring;
        }
      for (const o of this.blocksAt(this.time + SWING + t)) {
        const [dx, dz] = [q.p.x - clamp(q.p.x, o.x - o.w / 2, o.x + o.w / 2), q.p.z - clamp(q.p.z, o.z - o.d / 2, o.z + o.d / 2)];
        const d = Math.hypot(dx, dz);
        if (d >= R || d < 0.001) continue;
        addScaled(q.p, v3(dx / d, 0, dz / d), R - d);
        const vn = (q.v.x * dx + q.v.z * dz) / d;
        if (vn < 0) addScaled(q.v, v3(dx / d, 0, dz / d), -vn * (1 + this.spring));
      }
    }
    return this.toCup(q.p.x, q.p.z);
  }

  think(b: Ball, brain: Brain): Wish {
    const i = b.id;
    const shot = this.hole * 100 + this.strokes[i];
    if (this.hold[i] < 0 && !this.ready(i)) return { to: null };
    if (brain.key !== shot) {
      brain.key = shot;
      brain.t = brain.react * brain.rng.range(0.8, 2);
      // A handful of ideas, and the best of them, not quite as planned.
      let best = Infinity;
      for (let k = 0; k < 20; k++) {
        const yaw = brain.rng.range(-Math.PI, Math.PI);
        const power = brain.rng.range(0.15, 1);
        const s = this.tryOut(b, yaw, power);
        if (s >= best) continue;
        best = s;
        brain.goal = v3(yaw, power, 0);
      }
      const straight = Math.atan2(this.cup.x - b.p.x, this.cup.z - b.p.z);
      for (let k = 0; k < 8; k++) {
        const power = (k + 1) / 9;
        const s = this.tryOut(b, straight, power);
        if (s < best) {
          best = s;
          brain.goal = v3(straight, power, 0);
        }
      }
      brain.goal!.x += brain.rng.range(-1, 1) * (0.02 + brain.slip * 0.7);
      brain.goal!.y = clamp(brain.goal!.y + brain.rng.range(-1, 1) * (0.02 + brain.slip * 0.6), 0.05, 0.97);
    }
    const { x: yaw, y: power } = brain.goal!;
    const to = v3(b.p.x + Math.sin(yaw) * 9, 0, b.p.z + Math.cos(yaw) * 9);
    if (this.hold[i] >= 0) return { to, jump: this.power(i) < power };
    return { to, jump: brain.t <= 0 && Math.abs(wrapAngle(b.yaw - yaw)) < 0.03 };
  }
}
