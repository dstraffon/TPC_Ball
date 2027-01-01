import { bareTrack } from '../arena';
import type { Difficulty } from '../bot';
import { Ball, IN_BATTLE, Input, Race, RaceEvent, TICK, noInput } from '../race';
import { Rng } from '../rng';
import { GRAVITY } from '../track';
import { emptyLoadout } from '../upgrades';
import { Vec3, addScaled, clamp, dot, v3, wrapAngle } from '../vec';

/**
 * A short game between rounds that decides who drafts first. It is a Race
 * underneath, so bumping, prediction and drawing work as they do on the road.
 * What differs: one small floor, no upgrades for anyone, and in most games a
 * camera that never moves with keys that push the ball up, down, left and right
 * on screen. Games with `behind` are seen from behind the ball and steer like a race.
 */

/** Time to read the rules before the start, in seconds. Ends with the usual 3, 2, 1. */
export const INTRO = 7;
const SPEED = 13;
/** Seen from behind: how fast it turns, in radians a second, and how fast it backs up. */
const TURN = 3.3;
const BACK = 0.6;
const JUMP = 13;
const FALL_DEPTH = 5;
/** Seconds between the end of play and the results. */
const VICTORY = 2.4;

/** A box that stands on the floor, in line with the walls. Balls can jump on top. */
export interface Block {
  x: number;
  z: number;
  /** Size along x and along z, and how high it is. */
  w: number;
  d: number;
  h: number;
}
export interface Floor {
  /** Half the side of a square floor, or the radius of a round one. */
  half: number;
  round?: boolean;
  walls?: boolean;
  /** Round posts in the way. */
  posts?: { x: number; z: number; r: number }[];
  blocks?: readonly Block[];
  /** How many metres more than usual the scenery keeps away, for a camera that hangs further out. */
  clear?: number;
  /** With walls: how many there are, when it is not a square. The first is at the top of the screen, and all are `half` away. */
  sides?: number;
}

/** Which way wall `i` of `n` lies from the middle, going round from the top of the screen. */
export const wallAt = (i: number, n: number) => v3(Math.sin((i * Math.PI * 2) / n), 0, -Math.cos((i * Math.PI * 2) / n));
/** Spot `i` of `n` around the middle, `r` metres out. With four, those are the corners. Nobody is ever straight down the screen. */
export function around(i: number, n: number, r: number): Vec3 {
  const a = Math.PI * (1.5 + (2 * i + 3) / n);
  return v3(-Math.cos(a) * r, 0, -Math.sin(a) * r);
}
/** `n` places next to each other, centred, `gap` metres apart. Five have to squeeze up a little. */
export const row = (n: number, gap = n > 4 ? 5.4 : 6) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

/** Something worth marking on the little radar, besides the racers. */
export interface Spot {
  what: 'bomb' | 'crown' | 'ball' | 'flag' | 'egg' | 'nest' | 'hole';
  x: number;
  z: number;
  /** Whose it is: a racer, or a side in a team game. */
  of?: number;
}

/** What a bot has in mind. Each game reads and writes this as it likes. */
export interface Brain {
  rng: Rng;
  /** Fraction of full speed, reaction time in seconds, and how often it gets something wrong. */
  pace: number;
  react: number;
  slip: number;
  /** Counts down to the next decision. */
  t: number;
  /** The last thing it decided about, and what it decided. */
  key: number;
  goal: Vec3 | null;
  wrong: boolean;
}
export interface Wish {
  /** Where to roll, or null to stay put. */
  to: Vec3 | null;
  jump?: boolean;
  /** One tap on a direction key, for games where nobody rolls. */
  key?: number;
}

export abstract class Mini extends Race {
  /** 'last': the last one left wins. 'score': the most points when time is up. */
  abstract readonly kind: 'last' | 'score';
  /** Seconds of play in a scoring game. */
  readonly limit: number = Infinity;
  /** Seen from behind the ball, with the keys of a race: forward, back and turning. */
  readonly behind: boolean = false;
  /** Whether it matters how long the space bar is down. */
  readonly holds: boolean = false;
  /** How high the view from behind hangs. */
  readonly above: number = 5.6;
  /** Points, by racer. */
  tally: number[];
  /** When each racer's points last changed. Whoever got there first wins a tie. */
  protected since: number[];
  /** Settles what is still level after that. */
  protected luck: number[];

  constructor(protected seed: number, readonly players: number, readonly area: Floor, readonly tries = 1, start = 7) {
    super(bareTrack(seed, area.half - 1 + (area.clear ?? 0)), Array.from({ length: players }, emptyLoadout), seed);
    this.time = -INTRO;
    this.tally = this.balls.map(() => 0);
    this.since = this.balls.map(() => 0);
    this.luck = new Rng(seed ^ 0x1ce).shuffle(this.balls.map((b) => b.id));
    for (const b of this.balls) {
      b.lives = tries;
      const way = around(b.id, players, 1);
      // Not into the wall of a square floor.
      const room = (area.half - 2.5) / (area.round ? 1 : Math.max(Math.abs(way.x), Math.abs(way.z)));
      this.put(b, { ...around(b.id, players, Math.min(start, room)), y: b.stats.radius });
    }
  }

  /* ---- For each game to fill in ---- */

  protected abstract play(dt: number): void;
  abstract think(b: Ball, brain: Brain): Wish;
  /** Is there floor under this spot? */
  solid(x: number, z: number): boolean {
    const { half, round, sides } = this.area;
    if (sides) return Array.from({ length: sides }, (_, i) => wallAt(i, sides)).every((n) => x * n.x + z * n.z < half);
    return round ? Math.hypot(x, z) < half : Math.abs(x) < half && Math.abs(z) < half;
  }
  /** What stands in the way right now. */
  get blocks(): readonly Block[] {
    return this.area.blocks ?? [];
  }
  /** How high the ground is at this spot, for a ball whose lowest point is at `y`: a block counts once it is below that. */
  ground(x: number, z: number, y = Infinity): number {
    let top = 0;
    for (const o of this.blocks) if (o.h <= y + 0.3 && Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2) top = Math.max(top, o.h);
    return top;
  }
  /** How much of its speed a ball keeps when it bounces off a wall. */
  protected readonly spring: number = 0.35;
  /** Speed of a ball compared with usual. */
  protected paceOf(_b: Ball): number {
    return 1;
  }
  protected packGame(): number[] {
    return [];
  }
  protected unpackGame(_next: () => number) {}

  /* ---- The rest is the same for all ---- */

  /** Seconds left in a scoring game. */
  get left(): number {
    return clamp(this.limit - this.time, 0, this.limit);
  }
  /** What the clock shows, or null for no clock. */
  get clock(): number | null {
    return this.left;
  }
  /** A word or two at the top of the screen in place of the clock. */
  get cue(): string | null {
    return null;
  }
  /** A line at the bottom for one racer. */
  note(_me: number): string {
    return '';
  }
  /** Is this something that racer should not hear or see a rival do? */
  secret(_e: RaceEvent, _me: number): boolean {
    return false;
  }
  /** Is that racer behind a curtain for now? */
  veiled(_id: number, _me: number): boolean {
    return false;
  }
  /** What the radar shows, in games seen from behind. */
  radar(): Spot[] {
    return [];
  }
  /** Whether it can end when time is up. */
  protected get settled(): boolean {
    return true;
  }
  get alive(): Ball[] {
    return this.balls.filter((b) => b.lives > 0);
  }

  protected extras() {
    return IN_BATTLE;
  }
  protected packMore(): number[] {
    return [...this.tally, ...this.since, ...this.packGame()];
  }
  protected unpackMore(next: () => number) {
    this.tally = this.tally.map(next);
    this.since = this.since.map(next);
    this.unpackGame(next);
  }

  order(): number[] {
    const by = this.kind === 'last'
      ? (a: Ball, b: Ball) => (a.finishTime === b.finishTime ? b.lives - a.lives : b.finishTime - a.finishTime)
      : (a: Ball, b: Ball) => this.tally[b.id] - this.tally[a.id] || this.since[a.id] - this.since[b.id];
    return this.balls.slice().sort((a, b) => by(a, b) || this.luck.indexOf(a.id) - this.luck.indexOf(b.id)).map((b) => b.id);
  }

  step(inputs: Input[]) {
    const dt = TICK;
    const before = this.time;
    this.tick++;
    this.time += dt;
    for (const b of this.balls) {
      b.prev = { ...b.p };
      b.prevYaw = b.yaw;
    }
    if (this.time < 0) {
      const n = Math.ceil(-this.time);
      if (n <= 3 && n !== Math.ceil(-before)) this.events.push({ type: 'count', n });
      return;
    }
    if (before < 0) this.events.push({ type: 'go' });
    const live = this.closing === Infinity;
    for (const b of this.balls) this.stepBall(b, live && b.state === 'racing' ? inputs[b.id] : noInput(), dt);
    this.collide(dt);
    if (live) {
      this.play(dt);
      if (this.closing === Infinity && this.time >= this.limit && this.settled) this.end();
    } else this.closing -= dt;
    if (!this.over && this.closing <= 0) {
      this.over = true;
      this.events.push({ type: 'over' });
    }
  }

  protected end() {
    this.closing = VICTORY;
    this.events.push({ type: 'finish', ball: this.order()[0], place: 1 });
  }

  protected gain(b: Ball, n: number, p: Vec3 = b.p) {
    const was = this.tally[b.id];
    this.tally[b.id] = Math.max(0, was + n);
    const got = this.tally[b.id] - was;
    if (!got) return;
    this.since[b.id] = this.time;
    this.events.push({ type: 'gain', ball: b.id, n: got, p: { ...p } });
  }

  protected stepBall(b: Ball, input: Input, dt: number) {
    if (b.state === 'out') return;
    b.reelT = Math.max(0, b.reelT - dt);
    b.shieldT = Math.max(0, b.shieldT - dt);
    if (b.state !== 'racing') {
      b.respawnT -= dt;
      if (b.state === 'falling') {
        b.v.y -= GRAVITY * dt;
        addScaled(b.p, b.v, dt);
      }
      if (b.respawnT <= 0) this.respawn(b);
      return;
    }
    // Keys are directions on screen: right is +x and up is -z.
    let [x, z] = [clamp(input.steer, -1, 1), -clamp(input.throttle, -1, 1)];
    if (this.behind) {
      b.yaw -= x * TURN * dt;
      const go = z > 0 ? -z * BACK : -z;
      [x, z] = [Math.sin(b.yaw) * go, Math.cos(b.yaw) * go];
    }
    const push = Math.hypot(x, z);
    const speed = (SPEED * this.paceOf(b)) / Math.max(1, push);
    const grip = 1 - Math.exp(-(b.reelT > 0 ? 0.8 : b.grounded ? 6.5 : 3) * dt);
    b.v.x += (x * speed - b.v.x) * grip;
    b.v.z += (z * speed - b.v.z) * grip;
    if (push > 0.1 && !this.behind) b.yaw += wrapAngle(Math.atan2(x, z) - b.yaw) * Math.min(1, dt * 12);

    b.coyote = b.grounded ? 0.1 : Math.max(0, b.coyote - dt);
    if (input.jump && !b.jumpHeld && this.press(b)) b.jumpHeld = true;
    if (!input.jump) b.jumpHeld = false;
    b.v.y -= GRAVITY * dt;
    addScaled(b.p, b.v, dt);
    this.settle(b);
  }

  /** The space bar: a jump, unless the game has other plans for it. Says whether anything happened. */
  protected press(b: Ball): boolean {
    if (b.coyote <= 0) return false;
    this.leap(b, JUMP);
    return true;
  }
  protected leap(b: Ball, speed: number) {
    b.v.y = speed;
    b.grounded = false;
    b.coyote = 0;
    this.events.push({ type: 'jump', ball: b.id });
  }

  floor(p: Vec3, drop = Infinity): { n: Vec3; d: number } | null {
    if (!this.solid(p.x, p.z) || p.y <= -0.5) return null;
    const d = p.y - this.ground(p.x, p.z, p.y);
    return d < drop ? { n: v3(0, 1, 0), d } : null;
  }

  protected settle(b: Ball) {
    const R = b.stats.radius;
    const was = b.grounded;
    b.grounded = false;
    if (this.solid(b.p.x, b.p.z) && b.p.y < R + (was && b.v.y <= 0 ? 0.1 : 0) && (this.area.walls || b.p.y > R - 0.7) && b.v.y <= 0) {
      if (!was && b.v.y < -6) this.events.push({ type: 'land', ball: b.id, speed: -b.v.y });
      b.p.y = R;
      b.v.y = 0;
      b.grounded = true;
    }
    for (const o of this.blocks) this.lean(b, o, was);
    const { half, walls, posts, sides } = this.area;
    if (walls && sides)
      for (let i = 0; i < sides; i++) {
        const n = wallAt(i, sides);
        const over = dot(b.p, n) - (half - R);
        if (over <= 0) continue;
        addScaled(b.p, n, -over);
        const vn = dot(b.v, n);
        if (vn > 0) addScaled(b.v, n, -vn * (1.05 + this.spring));
      }
    else if (walls)
      for (const k of ['x', 'z'] as const) {
        const lim = half - R;
        if (Math.abs(b.p[k]) <= lim) continue;
        const side = Math.sign(b.p[k]);
        b.p[k] = side * lim;
        if (b.v[k] * side > 0) b.v[k] *= -0.05 - this.spring;
      }
    for (const o of posts ?? []) {
      const [dx, dz] = [b.p.x - o.x, b.p.z - o.z];
      const d = Math.hypot(dx, dz) || 0.001;
      const n = v3(dx / d, 0, dz / d);
      const over = o.r + R - d;
      if (over <= 0) continue;
      addScaled(b.p, n, over);
      const vn = dot(b.v, n);
      if (vn < 0) addScaled(b.v, n, -vn * (0.95 + this.spring));
    }
    if (b.p.y < -FALL_DEPTH) this.fall(b);
  }

  /** Keeps a ball out of a block: it rests on top, slips off the edge, or bounces off the side. */
  private lean(b: Ball, o: Block, was: boolean) {
    const R = b.stats.radius;
    const x = clamp(b.p.x, o.x - o.w / 2, o.x + o.w / 2);
    const z = clamp(b.p.z, o.z - o.d / 2, o.z + o.d / 2);
    const over = x === b.p.x && z === b.p.z;
    if (over && b.p.y > o.h) {
      if (b.v.y > 0 || b.p.y >= o.h + R + (was ? 0.1 : 0)) return;
      if (!was && b.v.y < -6) this.events.push({ type: 'land', ball: b.id, speed: -b.v.y });
      b.p.y = o.h + R;
      b.v.y = 0;
      b.grounded = true;
      return;
    }
    let n = v3(b.p.x - x, b.p.y - clamp(b.p.y, 0, o.h), b.p.z - z);
    let d = Math.hypot(n.x, n.y, n.z);
    if (d >= R) return;
    if (d < 0.001) {
      // Right inside, which only a hard shove can do: out by the nearest side.
      const [dx, dz] = [o.w / 2 - Math.abs(b.p.x - o.x), o.d / 2 - Math.abs(b.p.z - o.z)];
      n = dx < dz ? v3(Math.sign(b.p.x - o.x) || 1, 0, 0) : v3(0, 0, Math.sign(b.p.z - o.z) || 1);
      d = -Math.min(dx, dz);
    } else n = v3(n.x / d, n.y / d, n.z / d);
    addScaled(b.p, n, R - d);
    const vn = dot(b.v, n);
    // No bounce off an edge, or a jump that is almost high enough would be thrown back.
    if (vn < 0) addScaled(b.v, n, -vn * (n.y > 0.3 ? 1 : 1 + this.spring));
  }

  /** Nobody gets hurt in here. */
  protected bruises(_a: Ball, _b: Ball, _d: Vec3, _impact: number): [number, number] {
    return [0, 0];
  }
  protected knocked(b: Ball, speed: number) {
    if (speed > 7) b.reelT = Math.max(b.reelT, 0.28);
  }

  protected lost(b: Ball) {
    b.respawnT = 0.9;
    // Once it is decided, a tumble no longer counts.
    if (this.closing < Infinity) return;
    b.lives--;
    if (b.lives > 0) return;
    b.finishTime = this.time;
    const left = this.alive;
    this.events.push({ type: 'out', ball: b.id, place: left.length + 1 });
    if (left.length <= 1 && this.closing === Infinity) this.end();
  }

  /** Where a ball comes back, or null while there is no good spot. */
  protected comeback(b: Ball): Vec3 | null {
    return around(b.id, this.players, 6);
  }
  protected respawn(b: Ball) {
    if (b.lives <= 0) {
      b.state = 'out';
      b.v = v3();
      return;
    }
    const at = this.comeback(b);
    if (!at) return;
    this.put(b, v3(at.x, 7, at.z));
    b.v = v3();
    b.state = 'racing';
    b.shieldT = 1.6;
    b.reelT = 0;
    this.events.push({ type: 'respawn', ball: b.id });
  }
  protected put(b: Ball, p: Vec3) {
    b.p = p;
    b.prev = { ...p };
    b.yaw = b.prevYaw = Math.atan2(-p.x, -p.z);
  }
}

export const isMini = (r: Race): r is Mini => r instanceof Mini;
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const SKILL: Record<Difficulty, { pace: number; react: number; slip: number }> = {
  chill: { pace: 0.7, react: 0.62, slip: 0.2 },
  normal: { pace: 0.85, react: 0.42, slip: 0.1 },
  wild: { pace: 1, react: 0.24, slip: 0.04 },
};

/** Turns what a game's `think` wants into key presses. */
export class MiniBot {
  private brain: Brain;
  constructor(private id: number, seed: number, difficulty: Difficulty) {
    this.brain = { ...SKILL[difficulty], rng: new Rng(seed * 31 + id * 977), t: 0, key: -1, goal: null, wrong: false };
  }
  think(race: Race, dt: number): Input {
    const out = noInput();
    const b = race.balls[this.id];
    if (!isMini(race) || race.time < 0 || b.state !== 'racing') return out;
    this.brain.t -= dt;
    const { to, jump, key } = race.think(b, this.brain);
    out.jump = !!jump && !b.jumpHeld;
    if (key) {
      out.steer = key === 2 ? 1 : key === 4 ? -1 : 0;
      out.throttle = key === 1 ? 1 : key === 3 ? -1 : 0;
    }
    if (!to) return out;
    const [dx, dz] = [to.x - b.p.x, to.z - b.p.z];
    const d = Math.hypot(dx, dz);
    // Ease off close by, and not before.
    const k = (this.brain.pace * Math.min(1, d / 1.8)) / (d || 1);
    if (race.behind) {
      const off = wrapAngle(b.yaw - Math.atan2(dx, dz));
      out.steer = clamp(off * 3.5, -1, 1);
      // Slows down to turn around, or it would only circle.
      out.throttle = k * d * clamp(Math.cos(off) + 0.25, 0.1, 1);
      return out;
    }
    out.steer = dx * k;
    out.throttle = -dz * k;
    return out;
  }
}

/** Steers past a post that stands in the way. */
export function passPosts(b: Ball, to: Vec3, posts: readonly { x: number; z: number; r: number }[]): Vec3 {
  const d = flat(to, b.p) || 1;
  const [ux, uz] = [(to.x - b.p.x) / d, (to.z - b.p.z) / d];
  for (const o of posts) {
    const along = (o.x - b.p.x) * ux + (o.z - b.p.z) * uz;
    const aside = (o.x - b.p.x) * uz - (o.z - b.p.z) * ux;
    if (along < 0 || along > Math.min(d, 5) || Math.abs(aside) > o.r + 1.1) continue;
    const side = aside > 0 ? -1 : 1;
    return v3(o.x + uz * side * (o.r + 1.7), 0, o.z - ux * side * (o.r + 1.7));
  }
  return to;
}
