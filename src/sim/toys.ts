import type { Sample } from './track';
import { Vec3, clamp, dot, len, lerp, smooth, v3 } from './vec';

/**
 * The silly parts of a course: rides that carry a ball along a fixed path, the
 * gates that start them, and things that swing, spin and roll in the way.
 * All of it depends only on the track and the race clock, so every player's
 * copy of a race agrees without sending anything.
 */

export type RideKind = 'loop' | 'wall' | 'cannon' | 'jump' | 'dive' | 'tube' | 'hole' | 'lift';
/** How far to either side a ball can steer on a ride. Pipes and barrels hold it still. */
export const RIDE_ROOM: Record<RideKind, number> = { loop: 2.8, wall: 2.8, jump: 3, dive: 5, cannon: 0, tube: 0, hole: 1.5, lift: 0.9 };
/** Seconds between two points of a ride. */
export const RIDE_STEP = 1 / 30;
export interface Ride {
  kind: RideKind;
  /** Where a ball of radius 1 is, every RIDE_STEP seconds. */
  pts: Vec3[];
  /** Sideways direction, and how much of a ball's own offset it keeps. */
  side: Vec3;
  spread: number;
  /** Main road samples it goes from and to. */
  s0: number;
  s1: number;
  /** Which way the ball faces as it comes out. */
  yaw: number;
  /** Flaming rings that give a boost. */
  hoops: Hoop[];
}
export interface Hoop {
  /** The point of the ride it stands at, how far to the side, and its radius. */
  k: number;
  lat: number;
  r: number;
}
/** Rings at these shares of the way along a ride. */
export const hoopsAt = (pts: Vec3[], at: number[], r: number, lat = () => 0): Hoop[] => at.map((u) => ({ k: Math.min(pts.length - 2, Math.round(u * pts.length)), lat: lat(), r }));

/** A stretch of road that sends whoever touches it on a ride. */
export interface Gate {
  i0: number;
  i1: number;
  lat: number;
  halfWidth: number;
  /** Hidden entrances hang beside the road, this far above or below it. */
  up?: number;
  /** Indices into `Track.rides`. With more than one, they take turns. */
  rides: number[];
  /** For lifts, an index into `Track.lifts`: it only takes balls while its doors are open. */
  lift?: number;
  /** Mystery pipes stand side by side and are never on the same ride. */
  slot: number;
}

export type HazardKind = 'bumper' | 'wrecker' | 'sweeper' | 'boulder' | 'geyser' | 'stomper' | 'pillar' | 'slider' | 'puncher' | 'windmill' | 'mole' | 'log' | 'peg' | 'fence';

/** A lift in front of sample `i`. It waits with its doors open, goes up, lets everyone out and comes back down, over and over. */
export interface Lift {
  i: number;
  lat: number;
  half: number;
  high: number;
  /** Seconds into its round at the start of the race. */
  phase: number;
}
export const LIFT_OPEN = 1.5;
const LIFT_RISE = 1.9;
const LIFT_STAY = 0.7;
export const LIFT_ROUND = 5.4;
/** How far in front of the doors the middle of the cabin is. */
export const LIFT_DEEP = 3.2;
/** Seconds since its doors last opened at the bottom. */
export const liftClock = (l: Lift, time: number) => (((time + l.phase) % LIFT_ROUND) + LIFT_ROUND) % LIFT_ROUND;
/** How high the cabin is, that many seconds after its doors opened. */
export const liftHeight = (l: Lift, t: number) =>
  l.high * (t < LIFT_OPEN ? 0 : t < LIFT_OPEN + LIFT_RISE ? smooth((t - LIFT_OPEN) / LIFT_RISE) : t < LIFT_OPEN + LIFT_RISE + LIFT_STAY ? 1 : 1 - smooth((t - LIFT_OPEN - LIFT_RISE - LIFT_STAY) / (LIFT_ROUND - LIFT_OPEN - LIFT_RISE - LIFT_STAY)));
/** The way of a ball in it, from the moment the doors open at `p` until it rolls out at the top. */
export function liftPath(p: Vec3, heading: number, l: Lift): Vec3[] {
  const f = forward(heading);
  const out = LIFT_OPEN + LIFT_RISE;
  return Array.from({ length: Math.round((out + 0.35) / RIDE_STEP) + 1 }, (_, i) => {
    const t = i * RIDE_STEP;
    const z = LIFT_DEEP + Math.max(0, t - out) * 18;
    return v3(p.x + f.x * z, p.y + 1 + liftHeight(l, t), p.z + f.z * z);
  });
}
export interface Hazard {
  kind: HazardKind;
  /** Sample it stands on, and the one that boulders and logs roll to and fences start at. */
  idx: number;
  to: number;
  lat: number;
  /** Radians, or metres for boulders and logs, a second. */
  speed: number;
  phase: number;
}
/** A capsule: everything within `r` of the line from `a` to `b`. */
export interface Body {
  a: Vec3;
  b: Vec3;
  r: number;
}
export const WRECKER_LENGTH = 15;
export const GEYSER_HEIGHT = 11;
/** How high a windmill's sails turn, and how long they are. At the edges of the road they pass overhead. */
export const MILL_HEIGHT = 8;
export const MILL_SAIL = 7;
/** From the plinko wall to the glass in front of it. */
export const PEG_HEIGHT = 4.4;
/** Half the length of a rolling log. */
export const LOG_HALF = 2.7;

const spot = (s: Sample, lat: number, up: number): Vec3 =>
  v3(s.p.x + s.r.x * lat + s.n.x * up, s.p.y + s.r.y * lat + s.n.y * up, s.p.z + s.r.z * lat + s.n.z * up);

/** How far through its cycle a geyser, stomper, boxing glove or mole is, from 0 to 1. */
export const turnOf = (h: Hazard, time: number) => (((h.phase + time * h.speed) / (Math.PI * 2)) % 1 + 1) % 1;

/** Where a hazard is at `time`. */
export function bodyOf(S: Sample[], h: Hazard, time: number): Body {
  const s = S[h.idx];
  switch (h.kind) {
    case 'bumper': return { a: spot(s, h.lat, 0), b: spot(s, h.lat, 1.6), r: 1.25 };
    case 'peg': return { a: spot(s, h.lat, 0), b: spot(s, h.lat, PEG_HEIGHT), r: 0.8 };
    case 'fence': return { a: spot(S[h.to], h.lat, 0.7), b: spot(s, h.lat, 0.7), r: 0.45 };
    case 'pillar': return { a: spot(s, h.lat, 0), b: spot(s, h.lat, 8), r: 1.1 };
    case 'slider': {
      const lat = h.lat * Math.sin(h.phase + time * h.speed);
      const end = (k: number) => {
        const p = spot(s, lat, 1.5);
        return v3(p.x + s.t.x * k, p.y + s.t.y * k, p.z + s.t.z * k);
      };
      return { a: end(-1.8), b: end(1.8), r: 1.5 };
    }
    case 'wrecker': {
      const swing = 0.75 * Math.sin(h.phase + time * h.speed);
      const p = v3(s.p.x + s.r.x * Math.sin(swing) * WRECKER_LENGTH, s.p.y + 2.3 + WRECKER_LENGTH * (1 - Math.cos(swing)), s.p.z + s.r.z * Math.sin(swing) * WRECKER_LENGTH);
      return { a: p, b: p, r: 2.1 };
    }
    case 'sweeper': {
      const a = h.phase + time * h.speed;
      const arm = s.hw - 0.4;
      const [x, z] = [Math.sin(a) * arm, Math.cos(a) * arm];
      const end = (k: number) => v3(s.p.x + (s.r.x * x + s.t.x * z) * k, s.p.y + 0.8 + (s.r.y * x + s.t.y * z) * k, s.p.z + (s.r.z * x + s.t.z * z) * k);
      return { a: end(1), b: end(-1), r: 0.5 };
    }
    case 'geyser': {
      const on = turnOf(h, time) < 0.4;
      return { a: spot(s, h.lat, 0), b: spot(s, h.lat, on ? GEYSER_HEIGHT : 0), r: on ? 1.7 : 0.01 };
    }
    case 'stomper': {
      // Hangs, slams, rests, and winds back up.
      const u = turnOf(h, time);
      const up = 0.3 + 8 * (u < 0.45 ? 1 : u < 0.52 ? 1 - ((u - 0.45) / 0.07) ** 2 : u < 0.72 ? 0 : (u - 0.72) / 0.28);
      return { a: spot(s, h.lat, up + 1.8), b: spot(s, h.lat, up + 5), r: 1.8 };
    }
    case 'puncher': {
      // Draws back a little, shoots out over most of the road, and is slowly wound back in.
      const u = turnOf(h, time);
      const out = u < 0.5 ? 0 : u < 0.62 ? -0.08 * smooth((u - 0.5) / 0.12) : u < 0.67 ? lerp(-0.08, 1, (u - 0.62) / 0.05) : u < 0.78 ? 1 : 1 - smooth((u - 0.78) / 0.22);
      const side = Math.sign(h.lat);
      const from = s.hw + 1.8;
      return { a: spot(s, side * (from - out * (s.hw * 1.3 + 0.6)), 1.4), b: spot(s, side * (from + 0.6), 1.4), r: 1.25 };
    }
    case 'windmill': {
      const a = h.phase + time * h.speed;
      const [x, y] = [Math.sin(a) * MILL_SAIL, Math.cos(a) * MILL_SAIL];
      return { a: spot(s, x, MILL_HEIGHT + y), b: spot(s, -x, MILL_HEIGHT - y), r: 0.7 };
    }
    case 'mole': {
      const u = turnOf(h, time);
      const up = u < 0.5 ? 0 : u < 0.55 ? (u - 0.5) / 0.05 : u < 0.85 ? 1 : (1 - u) / 0.15;
      return { a: spot(s, h.lat, -1.5), b: spot(s, h.lat, lerp(-1.5, 1.4, up)), r: up > 0.05 ? 1.15 : 0.01 };
    }
    case 'log':
    case 'boulder': {
      const span = h.idx - h.to;
      const u = (((h.phase + time * h.speed) % span) + span) % span;
      // Grows out of the ground at one end and shrinks away at the other.
      const log = h.kind === 'log';
      const r = (log ? 0.85 : 2.3) * clamp(Math.min(u, span - u) / 6, 0.05, 1);
      const i = Math.min(S.length - 2, Math.floor(h.idx - u));
      const f = h.idx - u - i;
      const p = spot(S[i], h.lat, r);
      const q = spot(S[i + 1], h.lat, r);
      const c = v3(lerp(p.x, q.x, f), lerp(p.y, q.y, f), lerp(p.z, q.z, f));
      if (!log) return { a: c, b: c, r };
      const side = S[i].r;
      const end = (k: number) => v3(c.x + side.x * k, c.y + side.y * k, c.z + side.z * k);
      return { a: end(-LOG_HALF), b: end(LOG_HALF), r };
    }
  }
}

/** The point of a hazard nearest to `p`. */
export function nearestOn(o: Body, p: Vec3): Vec3 {
  const d = v3(o.b.x - o.a.x, o.b.y - o.a.y, o.b.z - o.a.z);
  const L = dot(d, d);
  const u = L ? clamp(((p.x - o.a.x) * d.x + (p.y - o.a.y) * d.y + (p.z - o.a.z) * d.z) / L, 0, 1) : 0;
  return v3(o.a.x + d.x * u, o.a.y + d.y * u, o.a.z + d.z * u);
}

/* ---- Paths ---- */

const forward = (h: number) => v3(Math.sin(h), 0, Math.cos(h));
export const rightOf = (h: number) => v3(-Math.cos(h), 0, Math.sin(h));

/** Turns a curve given for u from 0 to 1 into points passed at a steady speed. */
function paced(curve: (u: number) => Vec3, speed: number): Vec3[] {
  const N = 400;
  const fine = Array.from({ length: N + 1 }, (_, i) => curve(i / N));
  const at = [0];
  for (let i = 1; i <= N; i++) at.push(at[i - 1] + len(v3(fine[i].x - fine[i - 1].x, fine[i].y - fine[i - 1].y, fine[i].z - fine[i - 1].z)));
  const n = Math.max(2, Math.round(at[N] / speed / RIDE_STEP));
  const out: Vec3[] = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const want = (at[N] * k) / n;
    while (i < N - 1 && at[i + 1] < want) i++;
    const f = clamp((want - at[i]) / (at[i + 1] - at[i] || 1), 0, 1);
    out.push(v3(lerp(fine[i].x, fine[i + 1].x, f), lerp(fine[i].y, fine[i + 1].y, f), lerp(fine[i].z, fine[i + 1].z, f)));
  }
  return out;
}

/** `turns` loops side by side, each `ahead` further on, `across` further over and `climb` higher. */
export function loopPath(p: Vec3, heading: number, R: number, turns: number, ahead: number, across: number, climb = 0): Vec3[] {
  const f = forward(heading);
  const r = rightOf(heading);
  return paced((u) => {
    const a = u * turns * Math.PI * 2;
    const z = R * Math.sin(a) + ahead * turns * u;
    const x = across * turns * u;
    return v3(p.x + f.x * z + r.x * x, p.y + 1 + R * (1 - Math.cos(a)) + climb * turns * u, p.z + f.z * z + r.z * x);
  }, 50);
}

/** How far forward a wall ride comes out. */
export const WALL_DEPTH = 26;
/** Straight up a wall and over the top, or over a cliff edge and straight down it. `h` is at least WALL_DEPTH. */
export function wallPath(p: Vec3, heading: number, h: number): Vec3[] {
  const f = forward(heading);
  const R = WALL_DEPTH / 2;
  const [arc, flat] = [(Math.PI / 2) * R, Math.abs(h) - 2 * R];
  return paced((u) => {
    const d = u * (2 * arc + flat);
    const a = clamp(d / arc, 0, 1) * (Math.PI / 2);
    const b = clamp((d - arc - flat) / arc, 0, 1) * (Math.PI / 2);
    const z = R * (Math.sin(a) + 1 - Math.cos(b));
    const y = R * (1 - Math.cos(a)) + clamp(d - arc, 0, flat) + R * Math.sin(b);
    return v3(p.x + f.x * z, p.y + 1 + Math.sign(h) * y, p.z + f.z * z);
  }, 62);
}

/** Straight down through a hole at `p`. */
export function holePath(p: Vec3, drop: number): Vec3[] {
  const [v, g] = [14, 30];
  const n = Math.ceil((Math.sqrt(v * v + 2 * g * drop) - v) / g / RIDE_STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i * RIDE_STEP;
    return v3(p.x, p.y + 1 - Math.min(drop, v * t + (g / 2) * t * t), p.z);
  });
}

/** Off the edge at `p` and down through open sky to `q`. */
export function divePath(p: Vec3, q: Vec3): Vec3[] {
  return paced((u) => {
    const g = 1 - (1 - u) ** 2;
    return v3(lerp(p.x, q.x, g), lerp(p.y, q.y, u ** 1.7) + 1 + 6 * u * (1 - u), lerp(p.z, q.z, g));
  }, 50);
}

/** A shot from `p` to `q`, with a moment's wait in the barrel. */
export function shotPath(p: Vec3, q: Vec3, high: number, speed: number, wait = 0): Vec3[] {
  const D = Math.hypot(q.x - p.x, q.z - p.z);
  const n = Math.max(4, Math.round(D / speed / RIDE_STEP));
  const out: Vec3[] = [];
  for (let i = 0; i < wait / RIDE_STEP; i++) out.push(v3(p.x, p.y + 1, p.z));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push(v3(lerp(p.x, q.x, u), lerp(p.y, q.y, u) + 1.4 + 4 * high * u * (1 - u), lerp(p.z, q.z, u)));
  }
  return out;
}

/** A pipe that leaves `p` and arrives at `q` in line with the road, with a corkscrew on the way. */
export function tubePath(p: Vec3, h0: number, q: Vec3, h1: number, high: number, coil: number): Vec3[] {
  const f0 = forward(h0);
  const f1 = forward(h1);
  const D = Math.max(40, Math.hypot(q.x - p.x, q.z - p.z));
  const k = Math.min(70, D * 0.45);
  const bez = (a: number, b: number, c: number, d: number, u: number) => a * (1 - u) ** 3 + 3 * b * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + d * u ** 3;
  const turns = Math.round(D / 45) + 1;
  return paced((u) => {
    const x = bez(p.x, p.x + f0.x * k, q.x - f1.x * k, q.x, u);
    const z = bez(p.z, p.z + f0.z * k, q.z - f1.z * k, q.z, u);
    const lift = smooth(clamp(Math.min(u, 1 - u) / 0.13, 0, 1));
    const swirl = coil * smooth(clamp(Math.min(u - 0.25, 0.75 - u) / 0.1, 0, 1));
    const a = u * turns * Math.PI * 2;
    const dx = (q.x - p.x) / D;
    const dz = (q.z - p.z) / D;
    return v3(x - dz * Math.sin(a) * swirl, lerp(p.y, q.y, smooth(u)) + 1.2 + high * lift + Math.cos(a) * swirl, z + dx * Math.sin(a) * swirl);
  }, 68);
}
