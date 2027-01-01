import { Rng } from './rng';
import { Hazard, HazardKind, LIFT_OPEN, RIDE_ROOM, RIDE_STEP, Ride, bodyOf, liftClock, nearestOn } from './toys';
import { GRAVITY, LEVEL, Projection, Track, WALL_HEIGHT, holeAt, progressAt, project, roadBelow } from './track';
import { Twist, twisted } from './twist';
import { ActiveId, Loadout, Stats, UPGRADES, levelCooldown, levelPower, statsFor, turnBoost } from './upgrades';
import { BLAST, BOMB_RADIUS, BOX_REACH, GLOVE_REACH, GLOVE_WIDTH, IN_RACE_BOX, MEGA_SIZE, MEGA_TIME, WEAPONS, WeaponId, weaponIndex } from './weapons';
import { Vec3, addScaled, clamp, dot, len, lerp, v3, wrapAngle } from './vec';

/**
 * The whole race, with no rendering and no DOM. Feed `step` one input per racer
 * and it advances by a fixed tick, so the same code can later run on a host.
 */
export const TICK = 1 / 120;

export interface Input {
  /** -1 (brake or reverse) to 1. */
  throttle: number;
  /** -1 (left) to 1 (right). */
  steer: number;
  jump: boolean;
  /** Ability slot to fire this tick, WEAPON_SLOT for whatever came out of a weapon box, or -1. */
  use: number;
}
/** In a battle, one more slot after the five abilities. */
export const WEAPON_SLOT = 5;
export const noInput = (): Input => ({ throttle: 0, steer: 0, jump: false, use: -1 });

export type BallState = 'racing' | 'falling' | 'popped' | 'finished' | 'out';

export interface Ball {
  id: number;
  stats: Stats;
  loadout: Loadout;
  state: BallState;
  p: Vec3;
  /** Position one tick ago, for smooth rendering. */
  prev: Vec3;
  v: Vec3;
  yaw: number;
  prevYaw: number;
  /** How fast it is turning right now, in radians a second. */
  spin: number;
  grounded: boolean;
  coyote: number;
  jumpHeld: boolean;
  health: number;
  cooldowns: number[];
  boostT: number;
  boostPower: number;
  pullT: number;
  pullPower: number;
  reversedT: number;
  /** Just back on the road: nothing can touch this ball and it touches nobody. */
  shieldT: number;
  /** Bubble Shield: still solid, but hits and abilities do nothing. */
  bubbleT: number;
  slowT: number;
  /** Wings are out: glides, and flaps on each jump. */
  wingT: number;
  /** Mid-air jumps left before landing. */
  airJumps: number;
  respawnT: number;
  /** Index into `Track.rides`, or -1, with the time spent on it and how far to the side and ahead it started. */
  ride: number;
  rideT: number;
  rideLat: number;
  rideFwd: number;
  idx: number;
  s: number;
  lat: number;
  /** The last sound road it touched. */
  safeIdx: number;
  finishTime: number;
  /** Last rival to hit this ball, for crediting knock-offs. */
  lastHitBy: number;
  lastHitT: number;
  /** Index into HITS. */
  lastHitWith: number;
  /** One bit for each rival the current Gravity Pull has caught. */
  pulled: number;
  falls: number;
  /** Checkpoints passed, and falls since the last one. */
  marks: number;
  tries: number;
  /** Lives left and rivals knocked out, in battles, and the box weapon in hand (an index into WEAPONS, or -1). */
  lives: number;
  kos: number;
  weapon: number;
  ammo: number;
  /** Knocked silly: no grip and little drive, so a good hit carries. */
  reelT: number;
  megaT: number;
}

export interface Missile {
  id: number;
  owner: number;
  target: number;
  p: Vec3;
  prev: Vec3;
  v: Vec3;
  idx: number;
  dir: 1 | -1;
  ttl: number;
  power: number;
  /** 1 for a rocket from a box, 0 for the Missile Launch ability. */
  box: number;
}

/** A cherry bomb. */
export interface Bomb {
  id: number;
  owner: number;
  p: Vec3;
  prev: Vec3;
  v: Vec3;
  fuse: number;
}

/** A puddle lying on the road until a rival rolls into it. */
export interface Goo {
  id: number;
  owner: number;
  p: Vec3;
  /** The road's up direction there. */
  n: Vec3;
  ttl: number;
  power: number;
}

/** What a ball can be hit with. */
export const HITS = ['bump', 'missile', 'pull', 'pulse', 'reverse', 'freeze', 'goo', 'swap', 'rockets', 'glove', 'bomb'] as const satisfies readonly ('bump' | ActiveId | WeaponId)[];
export type HitWith = (typeof HITS)[number];

export type RaceEvent =
  | { type: 'count'; n: number }
  | { type: 'go' }
  | { type: 'jump'; ball: number }
  | { type: 'land'; ball: number; speed: number }
  | { type: 'pad'; ball: number; kind: 'boost' | 'bounce' }
  | { type: 'bump'; a: number; b: number; power: number; p: Vec3 }
  | { type: 'use'; ball: number; ability: ActiveId; target: number }
  | { type: 'boom'; p: Vec3; target: number; owner: number }
  | { type: 'hit'; by: number; target: number; with: HitWith; damage: number; blocked: boolean }
  | { type: 'pop'; ball: number; by: number; with: HitWith }
  | { type: 'fall'; ball: number; by: number; with: HitWith }
  /** `skip` is how many metres of road the ride saves; mystery pipes can go backwards. */
  | { type: 'ride'; ball: number; kind: Ride['kind']; skip: number; mystery: boolean }
  | { type: 'bonk'; ball: number; kind: HazardKind; p: Vec3 }
  | { type: 'checkpoint'; ball: number; n: number }
  /** Went past a checkpoint or the finish without going through its hoop. */
  | { type: 'missed'; ball: number; finish: boolean }
  | { type: 'respawn'; ball: number }
  | { type: 'finish'; ball: number; place: number }
  /** Through the finish in a free drive, which then starts over. */
  | { type: 'lap'; ball: number }
  /** A box picked up, a box weapon fired and a bomb going off. In battles also a life lost for good, and the rim giving way. */
  | { type: 'box'; ball: number; weapon: WeaponId; p: Vec3 }
  | { type: 'weapon'; ball: number; weapon: WeaponId }
  | { type: 'blast'; p: Vec3; owner: number }
  | { type: 'out'; ball: number; place: number }
  | { type: 'crumble'; ring: number }
  /** Mini games: points won or lost, and whatever else is worth a sound. */
  | { type: 'gain'; ball: number; n: number; p: Vec3 }
  | { type: 'mini'; what: 'call' | 'drop' | 'flip' | 'splash' | 'pass' | 'steal' | 'golden' | 'throw' | 'splat' | 'burst' | 'fire' | 'tick' | 'bell' | 'foul' | 'wake' | 'kick' | 'goal' | 'heave' | 'drum' | 'sink'; ball: number; p: Vec3 }
  | { type: 'over' };

const COUNTDOWN = 3;
/** Seconds to get home once someone has won. */
export const FINISH_WINDOW = 30;
/** The same in sudden death, where only the winner counts. */
const SUDDEN_WINDOW = 3.5;
const FALL_DEPTH = 15;
/** From the road at the finish to its banner. */
const FINISH_HEIGHT = 9;
/** The most metres of road a lucky drop onto a lower deck can skip. */
const LUCK = 350;
/** Metres of road a respawned ball gets before a jump. */
const RUN_UP = 32;
/** Mystery pipes swap destinations this often, in seconds. */
const SHUFFLE = 1.5;
/** How hard each thing in the way knocks a ball back. */
const KNOCK: Record<HazardKind, number> = { bumper: 17, wrecker: 26, sweeper: 12, boulder: 14, geyser: 0, stomper: 14, pillar: 6, slider: 15, puncher: 24, windmill: 20, mole: 15, log: 12, peg: 7, fence: 3 };
/** How fast a geyser throws a ball up. */
const GUSH = 27;
/** Fall this often without reaching a checkpoint and you are carried on to it. */
const MERCY = 3;
const SWAP_REACH = 150;
export const PULSE_RADIUS = 28;
/** How much of its top speed a frozen or gooey ball keeps. */
const SLOWED = 0.18;
/** Speed Boost starts with a kick, as a share of top speed. */
const BLAST_OFF = 0.45;
/** Jumps in mid-air push off this much harder. */
const AIR_JUMP = 1.25;
/** Upward speed of the beat that starts a flight and of each flap after it, and how fast a glide sinks. */
const TAKE_OFF = 17;
const FLAP = 13;
const GLIDE = 3;
/** Seconds until the Turning upgrade is at its full strength, and about how long it takes to let go. */
const TURN_IN = 0.4;
const TURN_OUT = 0.06;
export const GOO_RADIUS = 3.6;
const GOO_LIFE = 25;
/** Puddles one ball can have out at once. */
const GOO_LIMIT = 3;
const SLIPSTREAM_REACH = 30;
/** Rockets and bombs from a box hurt this much more on the road, where chances to use them are rarer. */
const ROAD_HARM = 1.7;
/** Seconds until a box on the road is back. */
export const CRATE_BACK = 4;
/** Nobody outgrows the road, however mega. */
const ROAD_SIZE = 2.9;
const STATES: readonly BallState[] = ['racing', 'falling', 'popped', 'finished', 'out'];
type NumberKey = { [K in keyof Ball]: Ball[K] extends number ? K : never }[keyof Ball];
const PACKED = [
  'yaw', 'spin', 'coyote', 'health', 'boostT', 'boostPower', 'pullT', 'pullPower', 'reversedT', 'shieldT', 'bubbleT', 'slowT', 'wingT', 'airJumps', 'respawnT',
  'finishTime', 'lastHitBy', 'lastHitT', 'lastHitWith', 'pulled',
] as const satisfies readonly NumberKey[];
/** What only means something on a road, and what only means something in a battle. Leaving the other out keeps packets small. */
const ON_ROAD = ['ride', 'rideT', 'rideLat', 'rideFwd', 'idx', 's', 'lat', 'safeIdx', 'falls', 'marks', 'tries', 'megaT'] as const satisfies readonly NumberKey[];
export const IN_BATTLE = ['lives', 'kos', 'reelT', 'megaT'] as const satisfies readonly NumberKey[];
export const PULL_RADIUS = 45;

export class Race {
  balls: Ball[];
  missiles: Missile[] = [];
  goos: Goo[] = [];
  /** Cherry bombs that have been thrown. */
  cherries: Bomb[] = [];
  /** Item boxes on the road that someone has taken, by index into `Track.crates`, and the seconds until each is back. */
  cratesTaken = new Map<number, number>();
  events: RaceEvent[] = [];
  time = -COUNTDOWN;
  /** Steps taken so far. Online, this is the clock everyone agrees on. */
  tick = 0;
  /** Seconds until stragglers are cut off, once someone has finished. */
  closing = Infinity;
  over = false;
  private rng: Rng;
  protected missileId = 0;
  protected nextId = 0;
  private gooId = 0;
  /** What everyone is like without a Mega. */
  protected bases: Stats[];
  /** A fall this soon after a hit counts as the hitter's doing, in seconds. */
  protected grudge = 3;
  /** Falls without a checkpoint until a ball is carried on to the next one. */
  protected mercy = MERCY;
  private contacts = new Map<number, number>();

  /** `sudden` is who takes part in a sudden death race, which ends with its winner. Everyone else is out from the start. */
  constructor(public track: Track, loadouts: Loadout[], protected seed: number, readonly twist: Twist = 'none', readonly sudden: readonly number[] | null = null) {
    this.rng = new Rng(seed ^ 0x5bd1e995);
    const racers = sudden ?? loadouts.map((_, i) => i);
    const lanes = this.rng.shuffle(racers.map((_, i) => i));
    this.balls = loadouts.map((loadout, id) => {
      const stats = twisted(statsFor(loadout), twist);
      const on = racers.includes(id);
      const lane = on ? lanes[racers.indexOf(id)] : 0;
      // Five do not fit side by side, so every other one starts a little ahead.
      const five = racers.length > 4;
      const at = track.startIdx + (five && lane % 2 ? 4 : 0);
      const smp = track.samples[at];
      const lat = (lane - (racers.length - 1) / 2) * (five ? 2 : 2.6);
      const p = v3(smp.p.x, smp.p.y, smp.p.z);
      addScaled(p, smp.r, lat);
      addScaled(p, smp.n, stats.radius);
      return {
        id, stats, loadout, state: on ? 'racing' : 'out', p, prev: { ...p }, v: v3(), yaw: smp.heading, prevYaw: smp.heading, spin: 0,
        grounded: true, coyote: 0, jumpHeld: false, health: stats.maxHealth,
        cooldowns: loadout.actives.map(() => 0),
        boostT: 0, boostPower: 0, pullT: 0, pullPower: 0, reversedT: 0, shieldT: 0, bubbleT: 0, slowT: 0, wingT: 0, airJumps: stats.airJumps, respawnT: 0,
        ride: -1, rideT: 0, rideLat: 0, rideFwd: 0, idx: at, s: at, lat, safeIdx: at,
        finishTime: Infinity, lastHitBy: -1, lastHitT: -99, lastHitWith: 0, pulled: 0, falls: 0, marks: 0, tries: 0,
        lives: 0, kos: 0, weapon: -1, ammo: 0, reelT: 0, megaT: 0,
      } satisfies Ball;
    });
    this.bases = this.balls.map((b) => ({ ...b.stats }));
  }

  /** Everything that changes during a race as plain numbers, for sending to other players. */
  pack(): number[] {
    const out = [this.tick, this.time, this.closing, this.over ? 1 : 0, this.missileId, this.missiles.length, this.contacts.size, this.gooId, this.goos.length];
    for (const b of this.balls) {
      // Small whole numbers share one, to keep packets small.
      out.push(STATES.indexOf(b.state) + (b.grounded ? 8 : 0) + (b.jumpHeld ? 16 : 0) + (b.weapon + 1) * 32 + b.ammo * 256, b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z);
      for (const k of PACKED) out.push(b[k]);
      for (const k of this.extras()) out.push(b[k]);
      out.push(...b.cooldowns);
    }
    for (const m of this.missiles) out.push(m.id, m.owner, m.target, m.p.x, m.p.y, m.p.z, m.v.x, m.v.y, m.v.z, m.idx, m.dir * (m.box + 1), m.ttl, m.power);
    for (const [k, t] of this.contacts) out.push(k, t);
    for (const g of this.goos) out.push(g.id, g.owner, g.p.x, g.p.y, g.p.z, g.n.x, g.n.y, g.n.z, g.ttl, g.power);
    return out.concat(this.packMore());
  }

  /** Puts a race with the same track and loadouts into a state made by `pack`. */
  unpack(data: ArrayLike<number>) {
    let i = 0;
    const next = () => data[i++];
    const vec = () => v3(next(), next(), next());
    this.tick = next();
    this.time = next();
    this.closing = next();
    this.over = next() === 1;
    this.missileId = next();
    const missiles = next();
    const contacts = next();
    this.gooId = next();
    const goos = next();
    for (const b of this.balls) {
      const all = next();
      b.state = STATES[all & 7];
      b.grounded = !!(all & 8);
      b.jumpHeld = !!(all & 16);
      b.weapon = ((all >> 5) & 7) - 1;
      b.ammo = all >> 8;
      b.p = vec();
      b.v = vec();
      for (const k of PACKED) b[k] = next();
      for (const k of this.extras()) b[k] = next();
      for (let c = 0; c < b.cooldowns.length; c++) b.cooldowns[c] = next();
      b.prev = { ...b.p };
      b.prevYaw = b.yaw;
    }
    this.missiles = Array.from({ length: missiles }, () => {
      const [id, owner, target, p, v] = [next(), next(), next(), vec(), vec()];
      const [idx, dir] = [next(), next()];
      return { id, owner, target, p, prev: { ...p }, v, idx, dir: dir > 0 ? 1 : -1, ttl: next(), power: next(), box: Math.abs(dir) - 1 };
    });
    this.contacts = new Map(Array.from({ length: contacts }, () => [next(), next()]));
    this.goos = Array.from({ length: goos }, () => ({ id: next(), owner: next(), p: vec(), n: vec(), ttl: next(), power: next() }));
    this.unpackMore(next);
  }
  protected extras(): readonly NumberKey[] {
    return ON_ROAD;
  }
  /** What only some kinds of round have. */
  protected packMore(): number[] {
    return [...this.packBombs(), this.cratesTaken.size, ...[...this.cratesTaken].flat()];
  }
  protected unpackMore(next: () => number) {
    this.unpackBombs(next);
    this.cratesTaken = new Map(Array.from({ length: next() }, () => [next(), next()]));
    for (const b of this.balls) this.resize(b);
  }
  protected packBombs(): number[] {
    return [this.nextId, this.cherries.length, ...this.cherries.flatMap((b) => [b.id, b.owner, b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z, b.fuse])];
  }
  protected unpackBombs(next: () => number) {
    const vec = () => v3(next(), next(), next());
    this.nextId = next();
    this.cherries = Array.from({ length: next() }, () => {
      const [id, owner, p] = [next(), next(), vec()];
      return { id, owner, p, prev: { ...p }, v: vec(), fuse: next() };
    });
  }

  /** What lies straight below a point: its upward direction and how far down it is. */
  floor(p: Vec3, drop = Infinity): { n: Vec3; d: number } | null {
    return roadBelow(this.track, p, drop);
  }
  /** The upward direction of whatever this ball is rolling on. */
  protected slope(b: Ball): Vec3 {
    return project(this.track, b.idx, b.p).n;
  }
  /** After a ball has moved: rest it on the ground, bounce it off the walls and notice when it is gone. */
  protected settle(b: Ball, from: Vec3) {
    this.contact(b, project(this.track, b.idx, b.p));
    if (b.state === 'racing' && b.ride < 0) this.throughHoops(b, from);
  }
  /** Whether swapping with this rival would gain anything. */
  protected worthSwapping(me: Ball, rival: Ball): boolean {
    return rival.s > me.s;
  }
  /** How much further than usual a hit sends this ball. */
  protected flight(_b: Ball): number {
    return 1;
  }
  /** Damage each of two balls takes when they meet at `impact` along `d`, which points from a to b. */
  protected bruises(_a: Ball, _b: Ball, _d: Vec3, impact: number): [number, number] {
    const hurt = Math.max(0, impact - 1) * 3;
    return [hurt, hurt];
  }
  /** Called when something sends a ball flying at `speed`. */
  protected knocked(_b: Ball, _speed: number) {}
  /** Called when a ball falls off or pops. */
  protected lost(b: Ball, _by: number) {
    b.megaT = 0;
    this.resize(b);
  }
  /** The rest of a tick. */
  protected stepMore(dt: number) {
    this.stepMega(dt);
    this.stepCrates(dt);
    this.stepBombs(dt);
  }
  protected done(): boolean {
    return this.balls.every((b) => b.state === 'finished' || b.state === 'out');
  }

  /** Racer ids from first to last. Anyone who sits out a sudden death race comes after those in it. */
  order(): number[] {
    const sits = (b: Ball) => (this.sudden && b.state === 'out' ? 1 : 0);
    return this.balls
      .slice()
      .sort((a, b) => sits(a) - sits(b) || (a.finishTime === b.finishTime ? b.s - a.s : a.finishTime - b.finishTime))
      .map((b) => b.id);
  }

  progress(id: number): number {
    const { startIdx, finishIdx } = this.track;
    return clamp((this.balls[id].s - startIdx) / (finishIdx - startIdx), 0, 1);
  }

  /** The closest rival ahead, or the closest behind when leading. */
  targetFor(id: number, reach: number): number {
    const me = this.balls[id];
    let ahead = -1;
    let behind = -1;
    for (const b of this.balls) {
      if (b.id === id || b.state !== 'racing' || b.shieldT > 0) continue;
      const gap = b.s - me.s;
      if (Math.abs(gap) > reach) continue;
      if (gap >= 0 && (ahead < 0 || gap < this.balls[ahead].s - me.s)) ahead = b.id;
      if (gap < 0 && (behind < 0 || gap > this.balls[behind].s - me.s)) behind = b.id;
    }
    return ahead >= 0 ? ahead : behind;
  }

  /** Rivals this ability would reach if it were fired now. */
  aim(id: number, slot: number): number[] {
    if (slot === WEAPON_SLOT) return this.aimWeapon(id);
    const me = this.balls[id];
    const a = me.loadout.actives[slot];
    if (!a || me.state !== 'racing') return [];
    const one = (t: number) => (t >= 0 ? [t] : []);
    const within = (caught: (b: Ball) => boolean) =>
      this.balls.filter((b) => b !== me && b.state === 'racing' && b.shieldT <= 0 && caught(b)).map((b) => b.id);
    switch (a.id) {
      case 'missile': return one(this.targetFor(id, 140));
      case 'reverse': return within((b) => this.inEarshot(me, b));
      case 'freeze': return one(this.targetFor(id, 120));
      case 'swap': {
        const t = this.targetFor(id, SWAP_REACH);
        return t >= 0 && this.worthSwapping(me, this.balls[t]) ? [t] : [];
      }
      case 'pulse': return within((b) => len(v3(b.p.x - me.p.x, b.p.y - me.p.y, b.p.z - me.p.z)) <= PULSE_RADIUS * Math.sqrt(levelPower(a.level)));
      case 'pull': return within((b) => this.inPull(me, b));
      default: return [];
    }
  }

  /** Close enough for Reverse Controls. */
  protected inEarshot(a: Ball, b: Ball) {
    return Math.abs(a.s - b.s) <= 90;
  }

  /** Rivals behind are left alone in a race, as pulling them would only help them. */
  protected inPull(a: Ball, b: Ball) {
    return b.s > a.s - 2 && Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) <= PULL_RADIUS && Math.abs(a.p.y - b.p.y) <= 9;
  }

  /** Close enough behind someone to ride their slipstream. */
  inSlipstream(b: Ball): boolean {
    return b.stats.slipstream > 0 && b.state === 'racing' && this.balls.some((o) => {
      const gap = o.s - b.s;
      return o !== b && o.state === 'racing' && gap > 1 && gap < SLIPSTREAM_REACH && Math.abs(o.lat - b.lat) < 2.5 &&
        Math.hypot(o.p.x - b.p.x, o.p.y - b.p.y, o.p.z - b.p.z) < SLIPSTREAM_REACH + 2;
    });
  }

  /** Top speed right now, with everything that is speeding this ball up or slowing it down. */
  topSpeedOf(b: Ball): number {
    return b.stats.topSpeed * (b.boostT > 0 ? 1 + b.boostPower : 1) * (this.inSlipstream(b) ? 1 + b.stats.slipstream : 1) * (b.slowT > 0 ? SLOWED : 1);
  }

  step(inputs: Input[]) {
    const dt = TICK;
    const before = this.time;
    this.tick++;
    this.time += dt;
    if (this.time < 0) {
      const n = Math.ceil(-this.time);
      if ((n <= COUNTDOWN && n !== Math.ceil(-before)) || before === -COUNTDOWN) this.events.push({ type: 'count', n });
      return;
    }
    if (before < 0) this.events.push({ type: 'go' });

    for (const b of this.balls) {
      b.prev = { ...b.p };
      b.prevYaw = b.yaw;
      const input = b.state === 'racing' ? inputs[b.id] : noInput();
      this.stepBall(b, input, dt);
    }
    this.collide(dt);
    this.stepHazards();
    for (const m of this.missiles) this.stepMissile(m, dt);
    this.missiles = this.missiles.filter((m) => m.ttl > 0);
    this.stepGoos(dt);
    this.stepMore(dt);

    if (this.closing < Infinity) this.closing -= dt;
    if (!this.over && (this.closing <= 0 || this.done())) {
      this.over = true;
      this.events.push({ type: 'over' });
    }
  }

  protected stepBall(b: Ball, input: Input, dt: number) {
    if (b.state === 'out') return;
    for (let i = 0; i < b.cooldowns.length; i++) b.cooldowns[i] = Math.max(0, b.cooldowns[i] - dt);
    b.boostT = Math.max(0, b.boostT - dt);
    b.pullT = Math.max(0, b.pullT - dt);
    b.reversedT = Math.max(0, b.reversedT - dt);
    b.shieldT = Math.max(0, b.shieldT - dt);
    b.bubbleT = Math.max(0, b.bubbleT - dt);
    b.slowT = Math.max(0, b.slowT - dt);
    b.wingT = Math.max(0, b.wingT - dt);
    b.reelT = Math.max(0, b.reelT - dt);
    if (b.state === 'racing') b.health = Math.min(b.stats.maxHealth, b.health + b.stats.regen * dt);

    if (b.state === 'falling' || b.state === 'popped') {
      b.respawnT -= dt;
      if (b.state === 'falling') {
        b.v.y -= GRAVITY * dt;
        addScaled(b.p, b.v, dt);
      }
      if (b.respawnT <= 0) this.respawn(b);
      return;
    }

    if (b.ride >= 0) {
      if (input.use >= 0) this.useAbility(b, input.use);
      // Swap Places can end a ride.
      if (b.ride >= 0) this.stepRide(b, clamp(input.steer, -1, 1) * (b.reversedT > 0 ? -1 : 1), dt);
      return;
    }

    const flip = b.reversedT > 0 ? -1 : 1;
    const steer = clamp(input.steer, -1, 1) * flip;
    let throttle = clamp(input.throttle, -1, 1) * flip;
    if (b.state === 'finished') throttle = 0;

    if (input.use >= 0) this.useAbility(b, input.use);

    // Heading and drive. Wings give as much hold on the air as wheels do on the road.
    const flying = b.wingT > 0 && !b.grounded && b.state === 'racing';
    b.spin = this.turning(b, steer * b.stats.turn * (b.grounded || flying ? 1 : 0.75), dt);
    b.yaw -= b.spin * dt;
    const n = b.grounded ? this.slope(b) : v3(0, 1, 0);
    const f = v3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    addScaled(f, n, -dot(f, n));
    const fl = len(f) || 1;
    f.x /= fl;
    f.y /= fl;
    f.z /= fl;
    const side = v3(f.y * n.z - f.z * n.y, f.z * n.x - f.x * n.z, f.x * n.y - f.y * n.x);
    let along = dot(b.v, f);
    const slide = dot(b.v, side);
    const vn = dot(b.v, n);

    const top = this.topSpeedOf(b);
    const accel = b.stats.accel * (b.boostT > 0 ? 3 : 1) * (b.grounded || flying ? 1 : 0.35) * (b.reelT > 0 ? 0.35 : 1);
    if (throttle > 0 && along < top) along += accel * throttle * clamp(((top - along) / top) * 3, 0.05, 1) * dt;
    else if (throttle < 0) along = along > 0 ? along - 32 * dt * (b.grounded ? 1 : 0.4) : Math.max(along - 12 * dt, Math.min(along, -9));
    // Coasting drag, stronger once finished; overspeed bleeds off gently.
    const drag = b.state === 'finished' ? 1.6 : throttle === 0 && b.grounded ? 0.5 : along > top ? (b.slowT > 0 ? 2.5 : 0.7) : 0;
    along -= along * drag * dt;
    const keep = Math.exp(-(b.grounded ? (b.reelT > 0 ? 1.1 : b.stats.grip) : flying && b.reelT <= 0 ? 4 : 1.1) * dt);
    b.v.x = f.x * along + side.x * slide * keep + n.x * vn;
    b.v.y = f.y * along + side.y * slide * keep + n.y * vn;
    b.v.z = f.z * along + side.z * slide * keep + n.z * vn;

    // Jump, with a little grace after rolling off an edge.
    b.coyote = b.grounded ? 0.12 : Math.max(0, b.coyote - dt);
    if (b.grounded) b.airJumps = b.stats.airJumps;
    if (input.jump && !b.jumpHeld && flying && b.coyote <= 0) {
      // Any number of flaps, but beating faster does not climb faster.
      if (b.v.y < FLAP * 0.5) {
        b.v.y = FLAP;
        this.events.push({ type: 'jump', ball: b.id });
      }
      b.jumpHeld = true;
    } else if (input.jump && !b.jumpHeld && (b.coyote > 0 || b.airJumps > 0)) {
      const inAir = b.coyote <= 0;
      if (inAir) b.airJumps--;
      b.v.y = Math.max(b.v.y, 0) + b.stats.jump * (inAir ? AIR_JUMP : 1);
      b.grounded = false;
      b.coyote = 0;
      this.events.push({ type: 'jump', ball: b.id });
      b.jumpHeld = true;
    }
    // Space pressed just before landing still counts, but each press jumps once.
    if (!input.jump) b.jumpHeld = false;

    const wind = b.state === 'racing' && b.shieldT <= 0 ? this.track.winds.find((w) => b.idx >= w.i0 && b.idx < w.i1) : undefined;
    // Heavy ones and bubbles stand firmer.
    if (wind) addScaled(b.v, this.track.samples[b.idx].r, (wind.push * (b.grounded ? 1 : 0.4) * dt) / (b.bubbleT > 0 ? 2 : Math.sqrt(Math.max(0.7, b.stats.mass))));

    b.v.y -= GRAVITY * dt;
    if (flying && b.v.y < -GLIDE) b.v.y += GRAVITY * dt + (-GLIDE - b.v.y) * Math.min(1, 10 * dt);
    const from = { ...b.p };
    addScaled(b.p, b.v, dt);

    this.settle(b, from);
  }

  /**
   * How fast a ball turns, on its way to turning at `want`. Anyone turns at the usual rate at once. What the Turning
   * upgrade adds on top builds up while the key is held, and is let go of gently, so that a tap stays a small nudge.
   */
  private turning(b: Ball, want: number, dt: number): number {
    const way = Math.sign(want);
    const boost = turnBoost(b.loadout);
    const usual = b.stats.turn / boost;
    const now = Math.abs(b.spin);
    if (boost === 1) return want;
    if (way && way !== -Math.sign(b.spin)) return way * Math.min(Math.abs(want), Math.max(now, usual) + ((b.stats.turn - usual) / TURN_IN) * dt);
    // Letting go, or turning the other way.
    return now > usual ? b.spin * Math.exp(-dt / TURN_OUT) : want && way * Math.min(Math.abs(want), usual);
  }

  private contact(b: Ball, near: Projection) {
    let pr = near;
    const R = b.stats.radius;
    // In the air, any deck of the course will do, so dropping off a spiral onto
    // the loop below is a legal shortcut.
    if (!b.grounded && b.v.y < 0 && !(pr.over && pr.d > -0.9 && pr.d < R + 0.05)) {
      const hit = roadBelow(this.track, b.p, R + 0.05);
      if (hit) pr = hit;
    }
    b.idx = pr.idx;
    b.s = pr.s;
    b.lat = pr.lat;
    const hole = holeAt(this.track, pr.idx, pr.lat);
    if (b.state === 'racing') {
      if (hole && hole.ride >= 0 && pr.d < 0.2 && pr.d > -6) return this.board(b, hole.ride);
      if (this.enterRide(b, pr)) return;
    }
    // Holes swallow whatever rolls over them, however fast.
    if (hole && b.grounded) b.v.y = Math.min(b.v.y, -20);

    const vn = dot(b.v, pr.n);
    const was = b.grounded;
    const snap = was && vn < 3 ? 0.14 : 0;
    const touching = pr.over && pr.d < R + snap && pr.d > -0.9 && vn < 3 && !(pr.d < 0 && vn > 0.5);
    // Dropping onto a deck below may skip ahead a bit, but not half the course, and it never undoes a checkpoint.
    if (touching && !was && b.state === 'racing' && b.shieldT <= 0 && (pr.s > progressAt(this.track, b.safeIdx) + LUCK || (b.marks > 0 && pr.s < this.track.checkpoints[b.marks - 1] - 70))) return this.fall(b);
    b.grounded = touching;
    if (touching) {
      addScaled(b.p, pr.n, R - pr.d);
      if (vn < 0 || was) {
        const bounce = this.twist === 'bouncy' && vn < -4 ? 0.7 : vn < -9 ? 0.22 : 0;
        addScaled(b.v, pr.n, -vn * (1 + bounce));
        if (bounce) b.grounded = false;
      }
      if (!was && vn < -5) this.events.push({ type: 'land', ball: b.id, speed: -vn });

      const smp = this.track.samples[pr.idx];
      if ((smp.strip === 0 || this.track.forks.some((f) => f.ways.includes(smp.strip))) && Math.abs(pr.lat) < pr.hw - 0.4) b.safeIdx = pr.idx;

      if (b.state === 'racing') this.movingFloor(b, pr);

      for (const pad of this.track.pads) {
        if (pr.idx < pad.i0 || pr.idx >= pad.i1 || Math.abs(pr.lat - pad.lat) > pad.halfWidth + 0.4) continue;
        if (pad.kind === 'bounce') {
          const h = smp.heading;
          const slide = dot(b.v, pr.r) * 0.3;
          b.v = v3(Math.sin(h) * pad.forward, pad.up, Math.cos(h) * pad.forward);
          addScaled(b.v, pr.r, slide);
          b.grounded = false;
          this.events.push({ type: 'pad', ball: b.id, kind: 'bounce' });
        } else if (pad.kind === 'jelly') {
          b.v.y = Math.max(b.v.y, 0) + pad.up;
          b.grounded = false;
          this.events.push({ type: 'pad', ball: b.id, kind: 'bounce' });
        } else if (pad.kind === 'launch') {
          // Keeps the ball's own speed, so a slow ball falls short.
          const speed = Math.hypot(b.v.x, b.v.z);
          const h = b.yaw + wrapAngle(pad.yaw! - b.yaw) * 0.8;
          b.v = v3(Math.sin(h) * speed, pad.up, Math.cos(h) * speed);
          b.grounded = false;
          this.events.push({ type: 'pad', ball: b.id, kind: 'bounce' });
        } else if (b.boostT < 0.7) {
          b.boostT = pad.jackpot ? 2.5 : 1;
          b.boostPower = Math.max(b.boostPower, pad.jackpot ? 0.8 : 0.4);
          addScaled(b.v, pr.t, 5);
          this.events.push({ type: 'pad', ball: b.id, kind: 'boost' });
        }
        break;
      }
    }
    if (b.boostT <= 0) b.boostPower = 0;
    this.walls(b, pr);

    // Rails, low enough to jump.
    const smp = this.track.samples[pr.idx];
    if (pr.d > 0 && pr.d < R + 1.2 && Math.abs(pr.lat) < pr.hw + R) {
      const lim = pr.hw - R * 0.6;
      const out = pr.lat > lim && smp.railR ? 1 : pr.lat < -lim && smp.railL ? -1 : 0;
      if (out) {
        addScaled(b.p, pr.r, out * lim - pr.lat);
        const vr = dot(b.v, pr.r);
        if (vr * out > 0) addScaled(b.v, pr.r, -vr * 1.3);
      }
    }

    this.closeIn(b, pr);

    if (b.p.y < this.track.samples[b.idx].p.y - FALL_DEPTH && !roadBelow(this.track, b.p, 30)) {
      if (b.state === 'finished') {
        b.v = v3();
        this.place(b, this.track.finishIdx + 8);
      } else {
        this.fall(b);
      }
    }
  }

  /** Counts the checkpoint or finish a ball has just gone through, coming from `from`. Going round or over it does not count. */
  private throughHoops(b: Ball, from: Vec3) {
    const { samples: S, checkpoints, finishIdx } = this.track;
    /** 1 for through, -1 for past on the outside, 0 for neither. */
    const passed = (i: number, inside: (lat: number, up: number) => boolean) => {
      if (Math.abs(b.idx - i) > 12) return 0;
      const s = S[i];
      const f = v3(Math.sin(s.heading), 0, Math.cos(s.heading));
      const [z0, z1] = [from, b.p].map((p) => (p.x - s.p.x) * f.x + (p.z - s.p.z) * f.z);
      if (z0 < 0 === z1 < 0) return 0;
      const u = z0 / (z0 - z1);
      const [x, y, z] = [lerp(from.x, b.p.x, u) - s.p.x, lerp(from.y, b.p.y, u) - s.p.y, lerp(from.z, b.p.z, u) - s.p.z];
      if (y > -1 && inside(Math.abs(z * f.x - x * f.z), y)) return 1;
      return z1 >= 0 ? -1 : 0;
    };
    for (let k = b.marks; k < checkpoints.length; k++) {
      const w = S[checkpoints[k]].hw + 1;
      const went = passed(checkpoints[k], (lat, up) => Math.hypot(lat, Math.max(0, up - 0.6)) < w);
      if (went > 0) {
        b.marks = k + 1;
        b.tries = 0;
        this.events.push({ type: 'checkpoint', ball: b.id, n: k + 1 });
      }
      if (went < 0) this.events.push({ type: 'missed', ball: b.id, finish: false });
      if (went) break;
    }
    const home = passed(finishIdx, (lat, up) => lat < S[finishIdx].hw + 0.8 && up < FINISH_HEIGHT);
    if (home < 0) this.events.push({ type: 'missed', ball: b.id, finish: true });
    if (home > 0) this.arrive(b);
  }

  /** A ball has made it through the finish. */
  protected arrive(b: Ball) {
    b.state = 'finished';
    b.finishTime = this.time;
    const place = this.balls.filter((o) => o.state === 'finished').length;
    if (this.closing === Infinity) this.closing = this.sudden ? SUDDEN_WINDOW : FINISH_WINDOW;
    this.events.push({ type: 'finish', ball: b.id, place });
  }

  /** Belts carry a ball along, and turntables swing it round. */
  private movingFloor(b: Ball, pr: Projection) {
    const belt = this.track.belts.find((o) => pr.idx >= o.i0 && pr.idx < o.i1 && pr.lat > o.l0 && pr.lat < o.l1);
    if (belt) addScaled(b.p, pr.t, belt.push * TICK);
    for (const d of this.track.discs) {
      const c = this.track.samples[d.idx].p;
      const [x, z] = [b.p.x - c.x, b.p.z - c.z];
      if (Math.abs(pr.idx - d.idx) > d.r + 1 || x * x + z * z > d.r * d.r) continue;
      const a = d.spin * TICK;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      b.p.x = c.x + x * cos + z * sin;
      b.p.z = c.z + z * cos - x * sin;
      b.v = v3(b.v.x * cos + b.v.z * sin, b.v.y, b.v.z * cos - b.v.x * sin);
      b.yaw += a;
    }
  }

  protected fall(b: Ball) {
    b.state = 'falling';
    b.grounded = false;
    b.respawnT = 0.9;
    b.falls++;
    b.tries++;
    const by = this.time - b.lastHitT < this.grudge ? b.lastHitBy : -1;
    this.events.push({ type: 'fall', ball: b.id, by, with: HITS[b.lastHitWith] });
    this.lost(b, by);
  }

  /** How many checkpoints lie behind progress `s`. */
  private marksAt(s: number): number {
    let n = 0;
    while (n < this.track.checkpoints.length && this.track.checkpoints[n] <= s) n++;
    return n;
  }

  /** Walls stop a ball that comes at them anywhere but the opening. */
  private walls(b: Ball, pr: Projection) {
    const R = b.stats.radius;
    this.liftDoors(b, pr);
    const w = this.track.walls.find((o) => Math.abs(pr.idx - o.i) < 5);
    if (!w || pr.d < -0.5 || pr.d > WALL_HEIGHT + R * 0.5 || Math.abs(pr.lat) > pr.hw + R) return;
    if (pr.lat > w.l0 + R * 0.5 && pr.lat < w.l1 - R * 0.5) return;
    const s = this.track.samples[w.i];
    const into = dot(b.v, s.t);
    const past = dot(v3(b.p.x - s.p.x, b.p.y - s.p.y, b.p.z - s.p.z), s.t) + R + 0.3;
    if (into <= 0 || past < 0 || past > 2 * R + 1) return;
    addScaled(b.p, s.t, -past);
    addScaled(b.v, s.t, -into * 1.35);
    // A hard slam knocks the wind out of it.
    if (into > 18) b.v = v3(b.v.x * 0.5, b.v.y, b.v.z * 0.5);
    if (into > 8) this.events.push({ type: 'bonk', ball: b.id, kind: 'bumper', p: { ...b.p } });
  }

  /** The front of a row of lifts is solid, but for the doors that are open. */
  private liftDoors(b: Ball, pr: Projection) {
    const { lifts, samples } = this.track;
    const first = lifts.find((o) => Math.abs(pr.idx - o.i) < 4);
    if (!first || pr.d < -0.5 || pr.d > 16) return;
    if (lifts.some((o) => o.i === first.i && Math.abs(pr.lat - o.lat) < o.half && liftClock(o, this.time) < LIFT_OPEN)) return;
    const s = samples[first.i];
    const past = dot(v3(b.p.x - s.p.x, b.p.y - s.p.y, b.p.z - s.p.z), s.t) + b.stats.radius;
    if (past < 0 || past > 4) return;
    addScaled(b.p, s.t, -past);
    const into = dot(b.v, s.t);
    if (into <= 0) return;
    addScaled(b.v, s.t, -into * 1.15);
    if (into > 8) this.events.push({ type: 'bonk', ball: b.id, kind: 'bumper', p: { ...b.p } });
  }

  /** Keeps a ball between the walls and under the roof of a closed-in stretch. */
  private closeIn(b: Ball, pr: Projection) {
    const c = this.track.covers.find((o) => pr.idx >= o.i0 && pr.idx < o.i1);
    if (!c || pr.d < -0.5 || pr.d > c.high + 1 || Math.abs(pr.lat) > c.half + 1.5) return;
    const R = b.stats.radius;
    const lim = c.half - R * 0.9;
    if (c.kind !== 'bridge' && Math.abs(pr.lat) > lim) {
      const out = Math.sign(pr.lat);
      addScaled(b.p, pr.r, out * lim - pr.lat);
      const into = dot(b.v, pr.r) * out;
      if (into > 0) {
        // Scraping along a wall is slower than steering clear of it.
        const keep = 1 - Math.min(0.4, into * 0.018);
        b.v = v3(b.v.x * keep, b.v.y, b.v.z * keep);
        addScaled(b.v, pr.r, -out * into * 1.4);
        if (into > 9) this.events.push({ type: 'bonk', ball: b.id, kind: 'pillar', p: { ...b.p } });
      }
    }
    if (c.kind !== 'alley' && pr.d > c.high - R) {
      addScaled(b.p, pr.n, c.high - R - pr.d);
      const up = dot(b.v, pr.n);
      if (up > 0) addScaled(b.v, pr.n, -up * 1.2);
    }
  }

  private board(b: Ball, ride: number, skip = 0, mystery = false) {
    const r = this.track.rides[ride];
    const from = v3(b.p.x - r.pts[0].x, 0, b.p.z - r.pts[0].z);
    b.ride = ride;
    // A lift leaves on its own clock, whenever a ball got in.
    const gate = r.kind === 'lift' ? this.track.gates.find((g) => g.lift !== undefined && g.rides[0] === ride) : undefined;
    b.rideT = gate ? Math.min(LIFT_OPEN, liftClock(this.track.lifts[gate.lift!], this.time)) : 0;
    // From wherever on the road the ball went in.
    b.rideLat = dot(from, r.side);
    b.rideFwd = dot(from, v3(r.side.z, 0, -r.side.x));
    b.grounded = false;
    this.events.push({ type: 'ride', ball: b.id, kind: r.kind, skip, mystery });
  }

  private enterRide(b: Ball, pr: Projection): boolean {
    for (const g of this.track.gates) {
      if (pr.idx < g.i0 || pr.idx >= g.i1 || Math.abs(pr.lat - g.lat) > g.halfWidth + 0.3 || dot(b.v, pr.t) < 0) continue;
      if (g.up === undefined ? pr.d > 6 || pr.d < -1 : Math.abs(pr.d - g.up) > 1.7) continue;
      if (g.lift !== undefined && liftClock(this.track.lifts[g.lift], this.time) >= LIFT_OPEN) continue;
      const turn = Math.floor(this.time / SHUFFLE);
      const ride = g.rides[(g.slot + ((turn * 7 + (turn >> 2)) % g.rides.length)) % g.rides.length];
      const r = this.track.rides[ride];
      this.board(b, ride, g.halfWidth > 90 || g.lift !== undefined ? 0 : r.s1 - r.s0, g.rides.length > 1);
      return true;
    }
    return false;
  }

  /** Carries a ball along its ride. Nothing can push it off, but it can steer from side to side. */
  private stepRide(b: Ball, steer: number, dt: number) {
    const r = this.track.rides[b.ride];
    const last = r.pts.length - 1;
    // Boosted balls go round faster.
    const pace = b.boostT > 0 && r.kind !== 'lift' ? 1.4 : 1;
    const from = b.rideT / RIDE_STEP;
    b.rideT += dt * pace;
    b.rideFwd *= Math.exp(-dt * pace * 6);
    const lat = b.rideLat + steer * 11 * dt;
    if (Math.abs(lat) < RIDE_ROOM[r.kind]) b.rideLat = lat;
    const keep = r.spread + (1 - r.spread) * Math.exp(-b.rideT * 6);
    if (r.hoops.some((h) => h.k > from && h.k <= b.rideT / RIDE_STEP && Math.abs(h.lat - b.rideLat * keep) < h.r - 0.4 + b.stats.radius * 0.3)) {
      b.boostT = Math.max(b.boostT, 1);
      b.boostPower = Math.max(b.boostPower, 0.4);
      this.events.push({ type: 'pad', ball: b.id, kind: 'boost' });
    }
    const u = Math.min(b.rideT / RIDE_STEP, last);
    const i = Math.min(last - 1, Math.floor(u));
    const [p, q] = [r.pts[i], r.pts[i + 1]];
    const rate = pace / RIDE_STEP;
    b.v = v3((q.x - p.x) * rate, (q.y - p.y) * rate, (q.z - p.z) * rate);
    b.p = v3(p.x + (q.x - p.x) * (u - i), p.y + (q.y - p.y) * (u - i), p.z + (q.z - p.z) * (u - i));
    addScaled(b.p, r.side, b.rideLat * keep);
    addScaled(b.p, v3(r.side.z, 0, -r.side.x), b.rideFwd);
    // The path is for a ball of radius 1; others sit higher or lower on the loop.
    const speed = len(b.v);
    if ((r.kind === 'loop' || r.kind === 'wall') && speed) {
      const n = v3(r.side.y * b.v.z - r.side.z * b.v.y, r.side.z * b.v.x - r.side.x * b.v.z, r.side.x * b.v.y - r.side.y * b.v.x);
      addScaled(b.p, n, (b.stats.radius - 1) / len(n));
    } else {
      b.p.y += b.stats.radius - 1;
      if (r.kind === 'hole') b.yaw += wrapAngle(r.yaw - b.yaw) * Math.min(1, dt * 6);
      else if (Math.hypot(b.v.x, b.v.z) > 15) b.yaw += wrapAngle(Math.atan2(b.v.x, b.v.z) - b.yaw) * Math.min(1, dt * 8);
    }
    b.s = r.s0 + (r.s1 - r.s0) * (u / last);
    b.idx = Math.round(b.s);
    b.lat = 0;
    if (u < last) return;
    b.ride = -1;
    // The wrong mystery pipe is allowed to undo checkpoints.
    if (r.s1 < r.s0) b.marks = Math.min(b.marks, this.marksAt(r.s1));
    b.idx = b.safeIdx = r.s1;
    b.yaw = r.yaw;
    const out = r.kind === 'hole' ? 12 : r.kind === 'lift' ? 24 : Math.max(b.stats.topSpeed, 40);
    b.v = v3(Math.sin(r.yaw) * out, clamp(b.v.y, -14, 0), Math.cos(r.yaw) * out);
  }

  /** Whether this thing is still there to run into. */
  standing(_h: Hazard): boolean {
    return true;
  }

  private stepHazards() {
    const S = this.track.samples;
    for (const h of this.track.hazards) {
      if (!this.standing(h)) continue;
      const c = S[h.idx].p;
      const reach = h.kind === 'peg' ? 4 : h.idx - h.to + 22;
      if (!this.balls.some((b) => Math.abs(b.p.x - c.x) < reach && Math.abs(b.p.z - c.z) < reach)) continue;
      const body = bodyOf(S, h, this.time);
      for (const b of this.balls) {
        if (b.state !== 'racing' || b.shieldT > 0 || b.ride >= 0) continue;
        const q = nearestOn(body, b.p);
        const d = v3(b.p.x - q.x, b.p.y - q.y, b.p.z - q.z);
        const dist = len(d) || 0.001;
        const over = body.r + b.stats.radius - dist;
        if (over <= 0) continue;
        if (h.kind === 'geyser') {
          if (b.v.y > GUSH - 8) continue;
          b.v.y = GUSH;
          b.grounded = false;
          this.events.push({ type: 'bonk', ball: b.id, kind: h.kind, p: q });
          continue;
        }
        if (h.kind === 'stomper') {
          // Squirts out sideways, never down through the road.
          d.y = 0;
          const flat = Math.hypot(d.x, d.z) || 0.001;
          d.x *= dist / flat;
          d.z *= dist / flat;
        }
        d.x /= dist;
        d.y /= dist;
        d.z /= dist;
        // Too big to fit between the pegs: straight through.
        if (h.kind === 'peg' && b.stats.radius > 1.5) continue;
        addScaled(b.p, d, over);
        const into = -dot(b.v, d);
        if (h.kind === 'peg' || h.kind === 'fence') {
          // Clatters off, but stays against the wall.
          if (into > 0) {
            addScaled(b.v, d, into + KNOCK[h.kind]);
            // Nothing ever balances on top of a peg.
            const { r } = S[h.idx];
            const off = dot(d, r);
            if (h.kind === 'peg') addScaled(b.v, r, 4 * (Math.abs(off) > 0.2 ? Math.sign(off) : h.phase > Math.PI ? 1 : -1));
          }
          if (into > 5) this.events.push({ type: 'bonk', ball: b.id, kind: h.kind, p: q });
          continue;
        }
        // Heavy balls and bubbles shrug some of it off.
        const knock = KNOCK[h.kind] / (b.bubbleT > 0 ? 2.5 : Math.sqrt(Math.max(0.7, b.stats.mass)));
        if (into < -knock) continue;
        addScaled(b.v, d, into + knock);
        b.v.y = Math.max(b.v.y, 6);
        b.grounded = false;
        this.knocked(b, knock);
        this.events.push({ type: 'bonk', ball: b.id, kind: h.kind, p: q });
      }
    }
  }

  /**
   * The sample `by` metres along from `idx`, continuing on the main road where a
   * strip ends. At a fork it follows `way`, a strip or 0 for the main road, if given.
   */
  ahead(idx: number, by: number, way = -1): number {
    const { strips, samples, mainLen } = this.track;
    const on = samples[idx].strip;
    const fork = way >= 0 && way !== on ? this.track.forks.find((f) => (!on || f.ways.includes(on)) && (!way || f.ways.includes(way))) : undefined;
    const off = fork ? idx - (on ? strips[on].i0 : fork.i0) : LEVEL;
    if (off < LEVEL && off + by > 0) return this.ahead((way ? strips[way].i0 : fork!.i0) + Math.max(0, off), by + Math.min(0, off));
    const st = strips[samples[idx].strip];
    let i = idx + by;
    if (st.i0 > 0 && i >= st.i1 - 1) i = Math.round(st.s1) + i - st.i1 + 1;
    else if (st.i0 > 0 && i <= st.i0) i = Math.round(st.s0) + i - st.i0;
    else return clamp(i, st.i0, st.i1 - 1);
    return clamp(i, 0, mainLen - 1);
  }

  /** Where a ball dropped at `idx` should go: on road, with room to run up to any gap. */
  private respawnIdx(idx: number): number {
    const strip = this.track.strips[this.track.samples[idx].strip];
    let i = idx;
    for (let guard = 0; guard < 12; guard++) {
      const g = this.track.gaps.find((q) => i > q.i0 - RUN_UP && i < q.i1 + 1);
      if (!g) break;
      i = i >= g.i1 - 1 ? g.i1 + 2 : g.i0 - RUN_UP;
    }
    // Not into a hole, nor nose to a wall.
    for (const h of this.track.holes) if (h.ride < 0 && i > h.i0 - 8 && i < h.i1 + 1) i = h.i0 - 8;
    for (const w of this.track.walls) if (i > w.i - 10 && i <= w.i) i = w.i - 10;
    return clamp(i, strip.i0 || this.track.startIdx, strip.i1 - 1);
  }

  private place(b: Ball, idx: number) {
    const s = this.track.samples[idx];
    b.idx = idx;
    b.s = progressAt(this.track, idx);
    b.lat = 0;
    b.p = { ...s.p };
    addScaled(b.p, s.n, b.stats.radius + 1.5);
    b.prev = { ...b.p };
    b.yaw = b.prevYaw = s.heading;
    b.grounded = false;
    b.coyote = 0;
  }

  protected respawn(b: Ball) {
    b.ride = -1;
    const next = this.track.checkpoints[b.marks];
    if (b.tries >= this.mercy && next !== undefined) {
      b.marks++;
      b.tries = 0;
    }
    // Back to the furthest checkpoint, or the start.
    this.place(b, this.respawnIdx(this.track.checkpoints[b.marks - 1] ?? this.track.startIdx));
    b.safeIdx = b.idx;
    b.v = v3();
    addScaled(b.v, this.track.samples[b.idx].t, 8);
    if (b.state === 'popped') b.health = b.stats.maxHealth;
    b.state = 'racing';
    b.shieldT = 2;
    b.boostT = b.pullT = b.reversedT = b.slowT = b.wingT = b.bubbleT = b.spin = 0;
    this.events.push({ type: 'respawn', ball: b.id });
  }

  /** One ball does something to another. Says whether it got through. */
  protected hit(b: Ball, by: number, how: HitWith, amount = 0): boolean {
    if (b.state !== 'racing' || b.shieldT > 0) return false;
    const blocked = b.bubbleT > 0;
    this.events.push({ type: 'hit', by, target: b.id, with: how, damage: blocked ? 0 : amount * b.stats.armor, blocked });
    if (blocked) return false;
    this.blame(b, by, how);
    this.damage(b, amount, by, how);
    return true;
  }

  protected blame(b: Ball, by: number, how: HitWith) {
    b.lastHitBy = by;
    b.lastHitT = this.time;
    b.lastHitWith = HITS.indexOf(how);
  }

  damage(b: Ball, amount: number, by: number, how: HitWith = 'bump') {
    if (b.state !== 'racing' || b.shieldT > 0 || b.bubbleT > 0 || amount <= 0) return;
    this.blame(b, by, how);
    b.health -= amount * b.stats.armor;
    if (b.health > 0) return;
    b.health = 0;
    b.state = 'popped';
    b.respawnT = 2;
    b.v = v3();
    this.events.push({ type: 'pop', ball: b.id, by, with: how });
    this.lost(b, by);
  }

  protected collide(dt: number) {
    for (const [k, t] of this.contacts) {
      if (t <= dt) this.contacts.delete(k);
      else this.contacts.set(k, t - dt);
    }
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const b = this.balls[j];
        if (a.state !== 'racing' || b.state !== 'racing' || a.shieldT > 0 || b.shieldT > 0 || a.ride >= 0 || b.ride >= 0) continue;
        const d = v3(b.p.x - a.p.x, b.p.y - a.p.y, b.p.z - a.p.z);
        const dist = len(d) || 0.001;
        const over = a.stats.radius + b.stats.radius - dist;
        if (over <= 0) continue;
        d.x /= dist;
        d.y /= dist;
        d.z /= dist;
        // A bubble makes a ball hard to shove.
        const ma = a.stats.mass * (a.bubbleT > 0 ? 12 : 1);
        const mb = b.stats.mass * (b.bubbleT > 0 ? 12 : 1);
        const wa = mb / (ma + mb);
        const wb = 1 - wa;
        addScaled(a.p, d, -over * wa);
        addScaled(b.p, d, over * wb);
        const impact = dot(a.v, d) - dot(b.v, d);
        if (impact <= 0) continue;
        // Extra kick on top of the bounce: this is a party game.
        const key = i * 8 + j;
        const fresh = !this.contacts.has(key);
        const j0 = (impact * 1.7 + (fresh ? 3 : 0)) * (this.twist === 'bumper' ? 2.2 : 1);
        const [hurtA, hurtB] = this.bruises(a, b, d, impact);
        const [ka, kb] = [j0 * wa * this.flight(a), j0 * wb * this.flight(b)];
        addScaled(a.v, d, -ka);
        addScaled(b.v, d, kb);
        this.knocked(a, ka);
        this.knocked(b, kb);
        this.contacts.set(key, 0.35);
        if (!fresh || impact < 1.5) continue;
        const mid = v3(a.p.x + d.x * a.stats.radius, a.p.y + d.y * a.stats.radius, a.p.z + d.z * a.stats.radius);
        this.events.push({ type: 'bump', a: i, b: j, power: impact, p: mid });
        this.hit(a, j, 'bump', hurtA * wa * b.stats.spikes);
        this.hit(b, i, 'bump', hurtB * wb * a.stats.spikes);
      }
    }
    for (const a of this.balls) {
      if (a.pullT <= 0 || a.state !== 'racing') continue;
      for (const b of this.balls) {
        if (b === a || b.state !== 'racing' || b.shieldT > 0 || !this.inPull(a, b)) continue;
        // Say so once for each pull, not on every tick of it.
        if (!(a.pulled & (1 << b.id))) {
          a.pulled |= 1 << b.id;
          this.hit(b, a.id, 'pull');
        }
        if (b.bubbleT > 0) continue;
        const d = v3(a.p.x - b.p.x, 0, a.p.z - b.p.z);
        const dist = Math.hypot(d.x, d.z);
        if (dist < 2.5) continue;
        const f = (38 * a.pullPower * dt) / dist;
        addScaled(b.v, d, f);
        // Only ever towards someone in front.
        if (d.x * Math.sin(a.yaw) + d.z * Math.cos(a.yaw) < 0) addScaled(a.v, d, -f * 0.5);
        this.blame(b, a.id, 'pull');
      }
    }
  }

  protected useAbility(b: Ball, slot: number) {
    if (slot === WEAPON_SLOT) return this.fire(b);
    const a = b.loadout.actives[slot];
    if (!a || b.cooldowns[slot] > 0) return;
    const power = levelPower(a.level);
    const aimed = this.aim(b.id, slot);
    const target = aimed[0] ?? -1;
    switch (a.id) {
      case 'boost': {
        b.boostT = 4 * power;
        b.boostPower = 1;
        addScaled(b.v, v3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), BLAST_OFF * b.stats.topSpeed * power);
        break;
      }
      case 'superjump':
        // Works in the air too, so it can save a fall.
        b.v.y = Math.max(b.v.y, 0) * 0.3 + 34 * Math.sqrt(power);
        b.grounded = false;
        b.coyote = 0;
        break;
      case 'missile': {
        const dir = target >= 0 && this.balls[target].s < b.s ? -1 : 1;
        const p = { ...b.p };
        p.y += 0.6;
        this.missiles.push({ id: this.missileId++, owner: b.id, target, p, prev: { ...p }, v: v3(), idx: b.idx, dir, ttl: 4.5, power, box: 0 });
        break;
      }
      case 'pull':
        b.pullT = 3.2;
        b.pullPower = power;
        b.pulled = 0;
        break;
      case 'pulse':
        for (const o of aimed.map((i) => this.balls[i])) {
          const d = v3(o.p.x - b.p.x, o.p.y - b.p.y, o.p.z - b.p.z);
          const dist = len(d) || 0.001;
          const R = PULSE_RADIUS * Math.sqrt(power);
          if (!this.hit(o, b.id, 'pulse', 50 * power)) continue;
          const kick = ((16 + 16 * (1 - dist / R)) * power * this.flight(o)) / Math.sqrt(o.stats.mass);
          addScaled(o.v, d, kick / dist);
          o.v.y += 10;
          o.grounded = false;
          this.knocked(o, kick);
        }
        break;
      case 'reverse':
        // Nobody in range: keep the charge.
        if (target < 0) return;
        for (const o of aimed.map((i) => this.balls[i])) if (this.hit(o, b.id, 'reverse')) o.reversedT = 4.5 * power;
        break;
      case 'freeze':
        if (target < 0) return;
        if (this.hit(this.balls[target], b.id, 'freeze')) this.balls[target].slowT = 3 * power;
        break;
      case 'shield':
        b.bubbleT = 7 * power;
        b.health = b.stats.maxHealth;
        b.reversedT = b.slowT = 0;
        break;
      case 'goo': {
        const road = this.floor(b.p, 12);
        if (!road) return;
        const p = { ...b.p };
        addScaled(p, road.n, -road.d);
        const mine = this.goos.filter((g) => g.owner === b.id);
        if (mine.length >= GOO_LIMIT) this.goos.splice(this.goos.indexOf(mine[0]), 1);
        this.goos.push({ id: this.gooId++, owner: b.id, p, n: { ...road.n }, ttl: GOO_LIFE, power });
        break;
      }
      case 'swap':
        if (target < 0) return;
        if (this.hit(this.balls[target], b.id, 'swap')) this.swap(b, this.balls[target]);
        break;
      case 'wings':
        // Like Super Jump, this can save a fall.
        b.wingT = 5 * power;
        b.v.y = Math.max(b.v.y, 0) * 0.3 + TAKE_OFF;
        b.grounded = false;
        b.coyote = 0;
        break;
    }
    b.cooldowns[slot] = this.cooldownOf(b, slot);
    this.events.push({ type: 'use', ball: b.id, ability: a.id, target: aimed.length === 1 ? target : -1 });
  }

  /** Each ball carries on exactly where the other one was, at the other one's speed. */
  private swap(a: Ball, b: Ball) {
    const spot = (o: Ball) => ({ p: { ...o.p }, v: { ...o.v }, yaw: o.yaw, idx: o.idx, s: o.s, lat: o.lat, safeIdx: o.safeIdx, ride: o.ride, rideT: o.rideT, rideLat: o.rideLat, rideFwd: o.rideFwd, grounded: o.grounded, coyote: o.coyote, marks: o.marks, tries: o.tries });
    const was = spot(a);
    const lift = a.stats.radius - b.stats.radius;
    const n = this.track.samples[a.idx].n;
    const m = this.track.samples[b.idx].n;
    Object.assign(a, spot(b));
    Object.assign(b, was);
    // Balls of different sizes sit at different heights.
    addScaled(a.p, m, lift);
    addScaled(b.p, n, -lift);
    for (const o of [a, b]) {
      o.prev = { ...o.p };
      o.prevYaw = o.yaw;
    }
  }

  private stepGoos(dt: number) {
    for (const g of this.goos) {
      g.ttl -= dt;
      for (const b of this.balls) {
        if (b.id === g.owner || !b.grounded || b.state !== 'racing' || b.shieldT > 0) continue;
        const d = v3(b.p.x - g.p.x, b.p.y - g.p.y, b.p.z - g.p.z);
        const up = dot(d, g.n);
        if (up < 0 || up > b.stats.radius + 0.6 || Math.sqrt(Math.max(0, dot(d, d) - up * up)) > GOO_RADIUS + b.stats.radius * 0.4) continue;
        g.ttl = 0;
        if (this.hit(b, g.owner, 'goo')) {
          b.v = v3(b.v.x * 0.15, b.v.y * 0.15, b.v.z * 0.15);
          b.slowT = Math.max(b.slowT, 3 * g.power);
        }
        break;
      }
    }
    this.goos = this.goos.filter((g) => g.ttl > 0);
  }

  cooldownOf(b: Ball, slot: number): number {
    const a = b.loadout.actives[slot];
    return UPGRADES[a.id].cooldown * levelCooldown(a.level) * b.stats.cooldown;
  }

  protected stepMissile(m: Missile, dt: number) {
    m.prev = { ...m.p };
    m.ttl -= dt;
    const S = this.track.samples;
    const pr = project(this.track, m.idx, m.p);
    m.idx = pr.idx;
    // At either end of a shortcut's road, carry on along the main one.
    const strip = this.track.strips[S[m.idx].strip];
    if (strip.i0 > 0 && m.idx === (m.dir > 0 ? strip.i1 - 1 : strip.i0)) m.idx = Math.round(m.dir > 0 ? strip.s1 : strip.s0);
    const target = m.target >= 0 ? this.balls[m.target] : null;
    let aim: Vec3;
    if (target && target.state === 'racing' && Math.abs(target.s - pr.s) < 14) aim = target.p;
    else {
      const q = S[this.ahead(m.idx, 7 * m.dir)];
      aim = v3(q.p.x, q.p.y + 1.6, q.p.z);
    }
    const d = v3(aim.x - m.p.x, aim.y - m.p.y, aim.z - m.p.z);
    const L = len(d) || 0.001;
    const speed = m.box ? 88 : 78;
    m.v = v3((d.x / L) * speed, (d.y / L) * speed, (d.z / L) * speed);
    addScaled(m.p, m.v, dt);
    for (const b of this.balls) {
      if (b.id === m.owner || b.state !== 'racing') continue;
      const q = v3(b.p.x - m.p.x, b.p.y - m.p.y, b.p.z - m.p.z);
      if (len(q) > b.stats.radius + 0.7) continue;
      m.ttl = 0;
      this.events.push({ type: 'boom', p: { ...m.p }, target: b.id, owner: m.owner });
      if (m.box ? this.hit(b, m.owner, 'rockets', 16 * ROAD_HARM) : this.hit(b, m.owner, 'missile', 100 * m.power)) {
        b.v.x *= m.box ? 0.6 : 0.2;
        b.v.z *= m.box ? 0.6 : 0.2;
        b.v.y += m.box ? 5 : 8;
        b.grounded = false;
      }
      return;
    }
    if (m.idx <= 1 || m.idx === this.track.mainLen - 1 || m.idx === this.track.mainLen - 2) m.ttl = 0;
    if (m.ttl <= 0) this.events.push({ type: 'boom', p: { ...m.p }, target: -1, owner: m.owner });
  }

  /* ---- Item boxes and what comes out of them ---- */

  /** Rivals the box weapon in hand would reach if it were fired now. */
  protected aimWeapon(id: number): number[] {
    const me = this.balls[id];
    const w = WEAPONS[me.weapon];
    if (!w || me.state !== 'racing') return [];
    const one = (reach: number) => [this.targetFor(id, reach)].filter((t) => t >= 0);
    switch (w.id) {
      case 'rockets': return one(110);
      case 'glove': return this.balls.filter((b) => this.inPunch(me, b)).map((b) => b.id);
      case 'bomb': return one(60);
      default: return [];
    }
  }
  /** In front of the boxing glove. */
  private inPunch(me: Ball, b: Ball): boolean {
    if (b === me || b.state !== 'racing' || b.shieldT > 0) return false;
    const f = v3(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    const d = v3(b.p.x - me.p.x, b.p.y - me.p.y, b.p.z - me.p.z);
    const along = dot(d, f);
    const aside = Math.hypot(d.x - f.x * along, d.z - f.z * along);
    return along >= 0 && along <= GLOVE_REACH + b.stats.radius && aside <= GLOVE_WIDTH + b.stats.radius && Math.abs(d.y) <= 3.5;
  }
  /** Which way a glove sends a rival. On the road that is over the nearest edge, as forwards would only help them. */
  protected punch(_me: Ball, b: Ball): Vec3 {
    const { r, t } = this.track.samples[b.idx];
    const out = v3(t.x * 0.2, 0, t.z * 0.2);
    addScaled(out, r, b.lat < 0 ? -1 : 1);
    return out;
  }
  /** Sets off a rocket from a box. */
  protected rocket(b: Ball, target: number) {
    const p = { ...b.p };
    p.y += 0.6;
    this.missiles.push({ id: this.missileId++, owner: b.id, target, p, prev: { ...p }, v: v3(), idx: b.idx, dir: target >= 0 && this.balls[target].s < b.s ? -1 : 1, ttl: 2.5, power: 1, box: 1 });
  }
  /** How a bomb leaves the hand: at a rival ahead, or dropped in front of whoever is behind. */
  protected lob(b: Ball, f: Vec3, target: number): Vec3 {
    if (target >= 0 && this.balls[target].s < b.s) return v3(b.v.x * 0.2, 6, b.v.z * 0.2);
    return v3(b.v.x + f.x * 20, b.v.y * 0.5 + 8, b.v.z + f.z * 20);
  }
  protected harm(): number {
    return ROAD_HARM;
  }

  protected fire(b: Ball) {
    const w = WEAPONS[b.weapon];
    if (!w || b.ammo <= 0) return;
    const f = v3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const [target = -1] = this.aim(b.id, WEAPON_SLOT);
    switch (w.id) {
      case 'rockets': this.rocket(b, target); break;
      case 'glove':
        for (const o of this.balls) if (this.inPunch(b, o) && this.hit(o, b.id, 'glove', 18) && o.state === 'racing') this.shove(o, this.punch(b, o), 27, 7);
        break;
      case 'bomb': {
        const p = { ...b.p };
        p.y += b.stats.radius + 0.6;
        this.cherries.push({ id: this.nextId++, owner: b.id, p, prev: { ...p }, v: this.lob(b, f, target), fuse: 1.5 });
        break;
      }
      case 'mega':
        b.megaT = MEGA_TIME;
        b.p.y -= b.stats.radius;
        this.resize(b);
        b.p.y += b.stats.radius;
        break;
      case 'turbo':
        b.boostT = Math.max(b.boostT, 2.5);
        b.boostPower = Math.max(b.boostPower, 0.7);
        addScaled(b.v, f, b.stats.topSpeed * 0.3);
        break;
    }
    this.events.push({ type: 'weapon', ball: b.id, weapon: w.id });
    if (--b.ammo <= 0) b.weapon = -1;
  }

  protected stepMega(dt: number) {
    for (const b of this.balls)
      if (b.megaT > 0) {
        b.megaT = Math.max(0, b.megaT - dt);
        this.resize(b);
      }
  }
  /** The biggest a Mega can make this ball. */
  protected roomFor(base: Stats): number {
    return Math.max(base.radius, ROAD_SIZE);
  }
  protected resize(b: Ball) {
    const base = this.bases[b.id];
    const big = b.megaT > 0;
    b.stats.radius = big ? Math.min(base.radius * MEGA_SIZE, this.roomFor(base)) : base.radius;
    b.stats.mass = base.mass * (big ? 6 : 1);
    b.stats.topSpeed = base.topSpeed * (big ? 1.2 : 1);
  }

  private stepCrates(dt: number) {
    for (const [k, t] of this.cratesTaken) {
      if (t <= dt) this.cratesTaken.delete(k);
      else this.cratesTaken.set(k, t - dt);
    }
    for (const b of this.balls) {
      if (b.state !== 'racing' || b.weapon >= 0 || b.megaT > 0) continue;
      const k = this.track.crates.findIndex((c, i) => Math.abs(c.p.x - b.p.x) < 5 && !this.cratesTaken.has(i) && len(v3(c.p.x - b.p.x, c.p.y - b.p.y, c.p.z - b.p.z)) < b.stats.radius + BOX_REACH);
      if (k < 0) continue;
      this.cratesTaken.set(k, CRATE_BACK);
      // Depends on nothing but the box, the ball and its place, so guests see the same thing come out.
      const rng = new Rng((this.seed ^ Math.imul(k * 4 + b.id + 11, 0x85ebca6b)) >>> 0);
      this.arm(b, rng.pick(IN_RACE_BOX[Math.min(this.order().indexOf(b.id), IN_RACE_BOX.length - 1)]), this.track.crates[k].p);
    }
  }
  protected arm(b: Ball, id: WeaponId, p: Vec3) {
    b.weapon = weaponIndex(id);
    b.ammo = WEAPONS[b.weapon].ammo;
    this.events.push({ type: 'box', ball: b.id, weapon: id, p: { ...p } });
  }

  /** Sends a ball flying along `d`, which need not be a unit vector. */
  protected shove(b: Ball, d: Vec3, speed: number, up: number) {
    const flat = Math.hypot(d.x, d.z) || 1;
    const kick = (speed * this.flight(b)) / Math.sqrt(b.stats.mass);
    b.v.x += (d.x / flat) * kick;
    b.v.z += (d.z / flat) * kick;
    b.v.y = Math.max(b.v.y, up);
    b.grounded = false;
    this.knocked(b, kick);
  }

  /** Everything solid near a point. */
  protected *touches(p: Vec3): Generator<{ n: Vec3; d: number }> {
    const road = this.floor(p, 3);
    if (road) yield road;
  }

  protected stepBombs(dt: number) {
    for (const o of this.cherries) {
      o.prev = { ...o.p };
      o.fuse -= dt;
      o.v.y -= GRAVITY * dt;
      addScaled(o.p, o.v, dt);
      for (const { n, d } of this.touches(o.p)) {
        if (d >= BOMB_RADIUS) continue;
        addScaled(o.p, n, BOMB_RADIUS - d);
        const vn = dot(o.v, n);
        if (vn < 0) addScaled(o.v, n, -vn * 1.45);
        if (n.y > 0.6) addScaled(o.v, o.v, -Math.min(1, dt * 1.5));
      }
      if (this.balls.some((b) => b.id !== o.owner && b.state === 'racing' && b.shieldT <= 0 && len(v3(b.p.x - o.p.x, b.p.y - o.p.y, b.p.z - o.p.z)) < b.stats.radius + BOMB_RADIUS)) o.fuse = 0;
      if (o.fuse > 0) continue;
      this.events.push({ type: 'blast', p: { ...o.p }, owner: o.owner });
      for (const b of this.balls) {
        if (b.state !== 'racing' || b.shieldT > 0) continue;
        const d = v3(b.p.x - o.p.x, b.p.y - o.p.y, b.p.z - o.p.z);
        const near = 1 - len(d) / (BLAST + b.stats.radius);
        if (near <= 0) continue;
        // Your own bomb throws you about too, but does not hurt.
        if (b.id === o.owner ? b.bubbleT > 0 : !this.hit(b, o.owner, 'bomb', (16 + 26 * near) * this.harm())) continue;
        if (b.state === 'racing') this.shove(b, d, (12 + 18 * near) * (b.id === o.owner ? 0.5 : 1), 9);
      }
    }
    this.cherries = this.cherries.filter((o) => o.fuse > 0);
  }
}
