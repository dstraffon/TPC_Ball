import { Crate, placeCrates } from './crates';
import { LEVEL } from './level';
import { Rng } from './rng';
import { Gate, Hazard, HazardKind, Hoop, LIFT_DEEP, LIFT_ROUND, Lift, PEG_HEIGHT, RIDE_STEP, Ride, WALL_DEPTH, divePath, holePath, hoopsAt, liftPath, loopPath, rightOf, shotPath, tubePath, wallPath } from './toys';
import { Vec3, clamp, lerp, smooth, wrapAngle } from './vec';

/**
 * A track is a centreline sampled every metre (measured horizontally). Each
 * sample carries its own surface frame, so hills, banking and spirals all go
 * through the same collision code. Samples inside a gap have no road but still
 * exist, which keeps "progress along the track" defined while a ball is in the air.
 *
 * Shortcuts can have a road of their own, called a strip. Strips sit in the same
 * list after the main road, and a ball only changes strip by landing on one.
 * Where the road forks, one way is the main road and the others are strips that
 * grow out of it and back into it, so a ball simply rolls from one to the other.
 */
export interface Sample {
  p: Vec3;
  heading: number;
  slope: number;
  /** Signed curvature; positive bends right. */
  k: number;
  /** Tangent, right and normal of the road surface. */
  t: Vec3;
  r: Vec3;
  n: Vec3;
  /** Half of the road's width. */
  hw: number;
  gap: boolean;
  railL: boolean;
  railR: boolean;
  /** Which entry of `Track.strips` this belongs to. 0 is the main road. */
  strip: number;
  /** How far it leans into bends: 1 is usual, 0 is flat. */
  lean: number;
}

/** Samples [i0, i1) form one road. Its ends count as progress s0 and s1 on the main road. */
export interface Strip {
  i0: number;
  i1: number;
  s0: number;
  s1: number;
}

/**
 * bridge: a launch pad throws you onto a thin high road that skips a detour.
 * leap: jump off the outside of a bend onto a thin road below.
 * plunge: go straight on through the break in a spiral's rail and land at its foot.
 * skylift: a launch pad throws you to the top of a spiral.
 */
export type ShortcutKind = 'bridge' | 'leap' | 'plunge' | 'skylift';
export interface Shortcut {
  kind: ShortcutKind;
  /** Main road samples where you line up, leave the road, and are back on it. */
  from: number;
  off: number;
  to: number;
  /** Every shortcut is a straight line: hold this course from `a` to `b`. */
  a: Vec3;
  b: Vec3;
  /** Metres along that line at which to jump. */
  jumps: number[];
  /** Slower than this and you fall short. */
  minSpeed: number;
}

export type GapKind = 'hop' | 'ramp' | 'drop' | 'bounce' | 'ride';
export interface Gap {
  i0: number;
  i1: number;
  kind: GapKind;
}
export interface Pad {
  kind: 'boost' | 'bounce' | 'launch' | 'jelly';
  i0: number;
  i1: number;
  lat: number;
  halfWidth: number;
  /** Bounce pads throw the ball along a fixed arc. Launch pads and jelly keep the ball's own speed. */
  up: number;
  forward: number;
  /** Launch pads only: the heading they nudge the ball towards. */
  yaw?: number;
  /** Boost pads only: the jackpot of a plinko wall. */
  jackpot?: boolean;
}
/** Moving floor over samples [i0, i1), from l0 to l1 across. `push` is its speed, backwards if negative. */
export interface Belt {
  i0: number;
  i1: number;
  l0: number;
  l1: number;
  push: number;
}
/** A spinning floor on a flat bit of road. */
export interface Disc {
  idx: number;
  r: number;
  /** Radians a second. */
  spin: number;
}

/** A square hole in the main road, over samples [i0, i1). */
export interface Hole {
  i0: number;
  i1: number;
  l0: number;
  l1: number;
  /** The ride down to the road below (an index into `Track.rides`), or -1 for a hole to steer clear of. */
  ride: number;
}
/** A wall across the main road, too high to jump, with an opening from l0 to l1 if l0 < l1. */
export interface Wall {
  i: number;
  l0: number;
  l1: number;
}
export const WALL_HEIGHT = 3.4;
/** Samples [i0, i1) with fans along one side. `push` is how hard they blow, positive to the right. */
export interface Wind {
  i0: number;
  i1: number;
  push: number;
}

/**
 * A closed-in stretch of samples [i0, i1), all on one strip. Caves have walls and
 * a roof, alleys have walls and open sky, bridges are low spans overhead, and
 * glass is a see-through roof between two edges that keeps balls against a plinko wall.
 */
export interface Cover {
  kind: 'cave' | 'alley' | 'bridge' | 'glass';
  i0: number;
  i1: number;
  /** Clear distance from the centreline to either wall, and clear height above the road. */
  half: number;
  high: number;
}
/** The main road from i0 to i1 is one way of several. `ways` are the strips that are the others. */
export interface Fork {
  i0: number;
  i1: number;
  ways: number[];
}

/** The least road between two checkpoints. */
const MARK_EVERY = 110;
/** Road after the last piece, with a checkpoint at its start and the line 44 m before its end. */
const HOME_STRAIGHT = 84;
/** The most traps strewn over the plain road between the pieces of a course. */
const MOST_TRAPS = 6;

export type PieceKind =
  | 'straight' | 'curve' | 'sbend' | 'climb' | 'dive' | 'hills'
  | 'narrow' | 'hop' | 'ramp' | 'drop' | 'stairs' | 'bounce' | ShortcutKind
  | 'loops' | 'cannon' | 'skijump' | 'mystery' | 'pinball' | 'wreckers' | 'sweepers' | 'boulders' | 'jelly'
  | 'wallup' | 'coil' | 'giants' | 'megaloop' | 'cliff' | 'skydive' | 'helter' | 'geysers' | 'stompers'
  | 'hairpins' | 'corners' | 'chicane' | 'corkscrew' | 'trapdoors' | 'cheese' | 'slalom'
  | 'fork' | 'threeways' | 'crossover' | 'cave' | 'alley' | 'overpass'
  | 'speedway' | 'plaza' | 'lanes' | 'dunes' | 'hourglass' | 'crossing' | 'gusts' | 'islands'
  | 'punchers' | 'windmills' | 'moles' | 'logs' | 'gauntlet'
  | 'lift' | 'plinko' | 'conveyors' | 'turntables';

export interface Track {
  seed: number;
  samples: Sample[];
  /** How many samples belong to the main road; strips follow. */
  mainLen: number;
  strips: Strip[];
  shortcuts: Shortcut[];
  rides: Ride[];
  gates: Gate[];
  hazards: Hazard[];
  holes: Hole[];
  walls: Wall[];
  covers: Cover[];
  winds: Wind[];
  lifts: Lift[];
  belts: Belt[];
  discs: Disc[];
  forks: Fork[];
  gaps: Gap[];
  pads: Pad[];
  crates: Crate[];
  pieces: PieceKind[];
  /** Main road samples. Nobody who has passed one is sent back behind it. */
  checkpoints: number[];
  startIdx: number;
  finishIdx: number;
  minY: number;
  maxY: number;
  grid: Map<string, number[]>;
}

export interface Projection {
  idx: number;
  /** Race progress, in main road samples plus a fraction, whichever strip this is on. */
  s: number;
  /** Offset to the right of the centreline. */
  lat: number;
  /** Height above the road plane. */
  d: number;
  n: Vec3;
  t: Vec3;
  r: Vec3;
  hw: number;
  /** True when there is road directly under or over this point. */
  over: boolean;
}

export { LEVEL };
export const GRAVITY = 30;
const CELL = 8;
/** Vertical room needed where the road crosses itself. */
const CLEARANCE = 8;
/** Speed that flight paths are drawn for. */
const CRUISE = 39;
/** Metres per second times curvature that a plain ball can hold round a bend. */
const CORNERING = 2.4;
const WIDTH = 4;

interface Cursor {
  x: number;
  y: number;
  z: number;
  heading: number;
}

interface Draft {
  a: Vec3;
  b: Vec3;
  hw: number;
  boost: number;
  /** A break in the road to jump, and a wrecking ball that guards it, in metres from the start. */
  hole: [number, number];
  guard: number;
  phase: number;
  s0: number;
  s1: number;
}
/** Everything on one way of a fork. Indices count from its start. */
interface Way {
  samples: Sample[];
  gaps: Gap[];
  pads: Pad[];
  hazards: Hazard[];
  holes: Hole[];
  covers: Cover[];
}
/** What a way of a fork is like to drive. */
type WayStyle = 'cave' | 'alley' | 'thin' | 'hop' | 'swing' | 'stomp' | 'wide' | 'pinball' | 'jelly' | 'holes';

/** A point of a shortcut, which other pieces of the course must stay clear of. */
interface Reserved {
  p: Vec3;
  /** Its own piece, which may come close. */
  lo: number;
  hi: number;
}

class Builder {
  samples: Sample[] = [];
  gaps: Gap[] = [];
  pads: Pad[] = [];
  pieces: PieceKind[] = [];
  shortcuts: Shortcut[] = [];
  strips: Draft[] = [];
  reserved: Reserved[] = [];
  rides: Ride[] = [];
  gates: Gate[] = [];
  hazards: Hazard[] = [];
  holes: Hole[] = [];
  walls: Wall[] = [];
  covers: Cover[] = [];
  winds: Wind[] = [];
  lifts: Lift[] = [];
  belts: Belt[] = [];
  discs: Disc[] = [];
  forks: { i0: number; i1: number; ways: Way[] }[] = [];
  /** Where rows of mystery pipes stand. They are plumbed in once the whole road is known. */
  mysteries: number[] = [];
  cur: Cursor = { x: 0, y: 0, z: 0, heading: 0 };

  emit(
    length: number,
    o: {
      k?: (u: number) => number;
      slope?: (u: number) => number;
      hw?: number;
      gap?: boolean;
      rail?: 'L' | 'R' | 'both';
      lean?: number;
    } = {},
  ) {
    const n = Math.max(1, Math.round(length));
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const k = o.k?.(u) ?? 0;
      const slope = o.slope?.(u) ?? 0;
      const c = this.cur;
      this.samples.push({
        p: { x: c.x, y: c.y, z: c.z },
        heading: c.heading,
        slope,
        k,
        t: { x: 0, y: 0, z: 0 },
        r: { x: 0, y: 0, z: 0 },
        n: { x: 0, y: 0, z: 0 },
        hw: o.hw ?? WIDTH,
        gap: !!o.gap,
        railL: o.rail === 'L' || o.rail === 'both',
        railR: o.rail === 'R' || o.rail === 'both',
        strip: 0,
        lean: o.lean ?? 1,
      });
      c.heading -= k;
      c.x += Math.sin(c.heading);
      c.z += Math.cos(c.heading);
      c.y += slope;
    }
  }

  gap(length: number, dy: number, kind: GapKind) {
    const i0 = this.samples.length;
    const n = Math.round(length);
    this.emit(n, { gap: true, slope: () => dy / n });
    this.gaps.push({ i0, i1: this.samples.length, kind });
  }

  /** Open air up to `to`, crossed on a ride that starts on the last few metres of road. */
  ride(ride: Omit<Ride, 's0' | 's1' | 'yaw' | 'side' | 'hoops'>, to: Vec3, hoops: Ride['hoops'] = []) {
    const { x, y, z, heading } = this.cur;
    const i0 = this.samples.length;
    const n = Math.max(8, Math.round(Math.hypot(to.x - x, to.z - z)));
    for (let i = 0; i < n; i++) {
      this.emit(1, { gap: true });
      const u = i / n;
      this.samples[i0 + i].p = { x: lerp(x, to.x, u), y: lerp(y, to.y, u), z: lerp(z, to.z, u) };
    }
    this.cur = { ...to, heading };
    this.gaps.push({ i0, i1: i0 + n, kind: 'ride' });
    this.gates.push({ i0: i0 - 5, i1: i0 + 3, lat: 0, halfWidth: 99, rides: [this.rides.length], slot: 0 });
    this.rides.push({ ...ride, hoops, side: rightOf(heading), s0: i0, s1: i0 + n, yaw: heading });
  }

  /** A row of lifts at the end of the road, up to new road `high` above. */
  lifts3(lats: number[], half: number, high: number, start: number) {
    const heading = this.cur.heading;
    const c = { ...this.cur };
    const front = this.samples.length - 1;
    const f = { x: Math.sin(heading), z: Math.cos(heading) };
    const n = LIFT_DEEP + 6;
    const ride = this.rides.length;
    this.ride({ kind: 'lift', pts: [], spread: 1 }, { x: c.x + f.x * n, y: c.y + high, z: c.z + f.z * n });
    const { s0, s1, side, yaw } = this.rides.pop()!;
    this.gates.pop();
    lats.forEach((lat, k) => {
      // They take turns, so there is never long to wait.
      const l: Lift = { i: front, lat, half, high, phase: start + (k * LIFT_ROUND) / lats.length };
      this.gates.push({ i0: front - 1, i1: front + 4, lat, halfWidth: half - 0.3, rides: [ride + k], slot: 0, lift: this.lifts.length });
      this.lifts.push(l);
      this.rides.push({ kind: 'lift', pts: liftPath(pointAt({ p: c, heading }, lat), heading, l), spread: 1, hoops: [], s0, s1, side, yaw });
    });
  }

  /** A hole in the last few metres of road, in front of a wall, with new road `drop` below that sets off at an angle. */
  trapdoor(lat: number, drop: number, turn: number) {
    const S = this.samples;
    const end = S.length;
    const at = pointAt(S[end - 7], lat);
    const heading = this.cur.heading + turn;
    this.holes.push({ i0: end - 10, i1: end - 4, l0: lat - 2, l1: lat + 2, ride: this.rides.length });
    this.walls.push({ i: end - 1, l0: 0, l1: 0 });
    // Never within reach of a search along the road from either side.
    this.emit(16, { gap: true });
    this.gaps.push({ i0: end, i1: end + 16, kind: 'ride' });
    const f = { x: Math.sin(heading), z: Math.cos(heading) };
    this.cur = { x: at.x - f.x * 5, y: at.y - drop, z: at.z - f.z * 5, heading };
    this.emit(34, { hw: 5 });
    this.rides.push({ kind: 'hole', pts: holePath(at, drop), hoops: [], side: rightOf(heading), spread: 0, s0: end - 7, s1: end + 21, yaw: heading });
  }

  /** Closes in the samples from `i0` to the end of the road so far. */
  cover(kind: Cover['kind'], i0: number, high: number, i1 = this.samples.length) {
    this.covers.push({ kind, i0, i1, half: this.samples[i0].hw, high });
  }

  /** Splits the road into `ways` that all come together again `length` metres straight ahead. The first is the main road. */
  fork(length: number, ways: { style: WayStyle; x: (z: number) => number; y: (z: number) => number }[], rng: Rng) {
    const i0 = this.samples.length;
    const all = ways.map((w) => dress(shape(this.cur, length, w.x, w.y), w.style, rng));
    // Something solid where neighbouring roads part and where they meet.
    all.forEach((a, k) => {
      for (const b of all.slice(k + 1, k + 2))
        for (const back of [false, true]) {
          const at = (w: Way, i: number) => w.samples[back ? w.samples.length - 1 - i : i];
          let i = 8;
          while (i < 60 && Math.hypot(at(a, i).p.x - at(b, i).p.x, at(a, i).p.z - at(b, i).p.z) < 10.6) i++;
          const [p, q] = [at(a, i), at(b, i)];
          const side = rightOf(p.heading);
          const lat = Math.sign((q.p.x - p.p.x) * side.x + (q.p.z - p.p.z) * side.z) * Math.hypot(q.p.x - p.p.x, q.p.z - p.p.z) / 2;
          a.hazards.push({ kind: 'pillar', idx: a.samples.indexOf(p), to: a.samples.indexOf(p), lat, speed: 0, phase: 0 });
        }
    });
    const [main, ...rest] = all;
    // The last sample is where the road goes on.
    const end = main.samples.pop()!;
    this.samples.push(...main.samples);
    this.cur = { ...end.p, heading: this.cur.heading };
    for (const key of ['gaps', 'pads', 'holes', 'covers'] as const) (this[key] as Gap[]).push(...(main[key] as Gap[]).map((o) => ({ ...o, i0: o.i0 + i0, i1: o.i1 + i0 })));
    this.hazards.push(...main.hazards.map((h) => ({ ...h, idx: h.idx + i0, to: h.to + i0 })));
    this.forks.push({ i0, i1: this.samples.length, ways: rest });
  }

  mark() {
    return {
      cur: { ...this.cur },
      lengths: [this.samples, this.gaps, this.pads, this.pieces, this.shortcuts, this.strips, this.reserved, this.rides, this.gates, this.hazards, this.mysteries, this.holes, this.walls, this.covers, this.winds, this.lifts, this.belts, this.discs, this.forks].map((l) => l.length),
    };
  }
  undo(m: ReturnType<Builder['mark']>) {
    this.cur = m.cur;
    [this.samples, this.gaps, this.pads, this.pieces, this.shortcuts, this.strips, this.reserved, this.rides, this.gates, this.hazards, this.mysteries, this.holes, this.walls, this.covers, this.winds, this.lifts, this.belts, this.discs, this.forks].forEach((l, i) => (l.length = m.lengths[i]));
  }
}

/** Curvature that eases in and out and turns through `angle` in total. */
const bend = (angle: number, length: number) => (u: number) => {
  const ease = 0.22;
  const shape = u < ease ? smooth(u / ease) : u > 1 - ease ? smooth((1 - u) / ease) : 1;
  return (angle / length) * (shape / (1 - ease));
};
/** `bend` for a turn whose tightest part has radius `r`. */
const tight = (angle: number, r: number) => Math.round((Math.abs(angle) * r) / 0.78);
/** Slope that starts and ends level and climbs `h` in total. */
const rise = (h: number, length: number) => (u: number) => (h / length) * (Math.PI / 2) * Math.sin(Math.PI * u);

const pointAt = (s: Pick<Sample, 'p' | 'heading'>, lat = 0): Vec3 => ({ x: s.p.x - Math.cos(s.heading) * lat, y: s.p.y, z: s.p.z + Math.sin(s.heading) * lat });

/** Points every 3 m of a flight from `p` towards `yaw`, until it drops to height `endY`. */
function flight(p: Vec3, yaw: number, up: number, endY: number): Vec3[] {
  const out: Vec3[] = [];
  for (let t = 0; t < 4; t += 3 / CRUISE) {
    const y = p.y + 1 + up * t - (GRAVITY / 2) * t * t;
    if (y < endY && up < GRAVITY * t) break;
    out.push({ x: p.x + Math.sin(yaw) * CRUISE * t, y, z: p.z + Math.cos(yaw) * CRUISE * t });
  }
  return out;
}

/** A road from `c` to a point `length` straight ahead of it, `x` to the right and `y` up along the way, sampled every metre or so. */
function shape(c: Cursor, length: number, x: (z: number) => number, y: (z: number) => number): Way {
  const f = { x: Math.sin(c.heading), z: Math.cos(c.heading) };
  const r = rightOf(c.heading);
  const spot = (z: number): Vec3 => ({ x: c.x + f.x * z + r.x * x(z), y: c.y + y(z), z: c.z + f.z * z + r.z * x(z) });
  const N = Math.round(length * 8);
  const fine = Array.from({ length: N + 1 }, (_, i) => spot((i / N) * length));
  const far = [0];
  for (let i = 1; i <= N; i++) far.push(far[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z));
  const n = Math.round(far[N]);
  const pts: Vec3[] = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const want = (far[N] * k) / n;
    while (i < N - 1 && far[i + 1] < want) i++;
    const u = clamp((want - far[i]) / (far[i + 1] - far[i]), 0, 1);
    pts.push({ x: lerp(fine[i].x, fine[i + 1].x, u), y: lerp(fine[i].y, fine[i + 1].y, u), z: lerp(fine[i].z, fine[i + 1].z, u) });
  }
  const samples = pts.map((p, i): Sample => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(n, i + 1)]];
    const flat = Math.hypot(b.x - a.x, b.z - a.z);
    return {
      p, heading: i === 0 || i === n ? c.heading : Math.atan2(b.x - a.x, b.z - a.z), slope: (b.y - a.y) / flat, k: 0,
      t: { x: 0, y: 0, z: 0 }, r: { x: 0, y: 0, z: 0 }, n: { x: 0, y: 0, z: 0 },
      hw: 4.6, gap: false, railL: false, railR: false, strip: 0,
      lean: smooth(clamp((Math.min(i, n - i) - LEVEL) / 12, 0, 1)),
    };
  });
  for (let i = 1; i < n; i++) samples[i].k = -wrapAngle(samples[i + 1].heading - samples[i - 1].heading) / 2;
  return { samples, gaps: [], pads: [], hazards: [], holes: [], covers: [] };
}

/** Fills the middle of a way with whatever makes it different from the others. */
function dress(w: Way, style: WayStyle, rng: Rng): Way {
  const S = w.samples;
  const lo = 44;
  const hi = S.length - 44;
  const mid = (lo + hi) >> 1;
  const wide = (hw: number, rail = false) => {
    for (let i = lo - 8; i < hi + 8; i++) {
      S[i].hw = hw;
      S[i].railL = S[i].railR = rail;
    }
  };
  const boost = (at: number, lat = 0) => w.pads.push({ kind: 'boost', i0: at, i1: at + 5, lat, halfWidth: 1.5, up: 0, forward: 0 });
  const hazard = (kind: HazardKind, idx: number, lat: number, speed = 0) => w.hazards.push({ kind, idx, to: idx, lat, speed, phase: rng.range(0, Math.PI * 2) });
  const cover = (kind: Cover['kind'], half: number, high: number) => {
    wide(half);
    for (let i = lo; i < hi; i++) S[i].lean = 0.35;
    w.covers.push({ kind, i0: lo, i1: hi, half, high });
  };
  switch (style) {
    case 'cave': {
      cover('cave', 5, 9);
      let side: number = rng.sign();
      for (let i = lo + 18; i < hi - 12; i += 26, side = -side) hazard('pillar', i, side * rng.range(1.2, 2.4));
      break;
    }
    case 'alley':
      cover('alley', 4.2, 14);
      boost(lo + 6, rng.range(-1.5, 1.5));
      boost(mid + 10, rng.range(-1.5, 1.5));
      break;
    case 'thin':
      // No room for mistakes, but quick.
      wide(2.2);
      for (let i = lo; i < hi - 10; i += 34) boost(i);
      break;
    case 'hop':
      wide(4.6);
      for (let i = mid - 9; i < mid + 9; i++) S[i].gap = true;
      w.gaps.push({ i0: mid - 9, i1: mid + 9, kind: 'hop' });
      boost(lo);
      break;
    case 'swing':
      wide(3.8);
      for (const at of [mid - 22, mid, mid + 22]) hazard('wrecker', at, 0, rng.range(1.7, 2.3));
      break;
    case 'stomp':
      wide(5.2);
      for (const at of [mid - 24, mid + 2]) for (const lat of [-2.7, 2.7]) hazard('stomper', at, lat, rng.range(2.4, 3.2));
      break;
    case 'wide':
      wide(8, true);
      break;
    case 'pinball': {
      wide(6.6, true);
      let lat = 0;
      for (let i = lo + 6; i < hi - 6; i += 9) {
        lat = wrapLat(lat + rng.range(3.4, 7));
        hazard('bumper', i, lat);
      }
      break;
    }
    case 'jelly':
      wide(6.4);
      w.pads.push({ kind: 'jelly', i0: mid - 28, i1: mid + 12, lat: 0, halfWidth: 9, up: 12, forward: 0 });
      break;
    case 'holes': {
      wide(6.2);
      let side: number = rng.sign();
      for (let i = lo + 8; i < hi - 14; i += 30, side = -side) w.holes.push({ i0: i, i1: i + 6, l0: side > 0 ? 0.6 : -5, l1: side > 0 ? 5 : -0.6, ride: -1 });
      break;
    }
  }
  return w;
}
/** Keeps bumpers spread over the width of a road. */
const wrapLat = (lat: number) => (lat > 5 ? lat - 10 : lat);

/** First sample from `from` on where someone who kept going straight would be off the road. */
function straightOff(S: Sample[], from: number): number {
  const o = S[from];
  let i = from;
  while (i < S.length - 1 && Math.abs((S[i].p.x - o.p.x) * -Math.cos(o.heading) + (S[i].p.z - o.p.z) * Math.sin(o.heading)) < S[i].hw) i++;
  return i;
}

/** What can stand on a plain stretch of road, a row at a time. */
const TRAPS = ['bumper', 'wrecker', 'sweeper', 'stomper', 'geyser', 'puncher', 'windmill', 'mole'] as const;
/** One row of something nasty across the road at sample `idx`. */
function trap(b: Builder, rng: Rng, kind: (typeof TRAPS)[number], idx: number) {
  const hw = b.samples[idx].hw;
  const side = rng.sign();
  const put = (lat: number, speed: number, at = idx, phase = rng.range(0, Math.PI * 2)) => b.hazards.push({ kind, idx: at, to: at, lat, speed, phase });
  switch (kind) {
    case 'bumper': for (const k of [-1, 0, 1]) put(k * hw * 0.62, 0, idx + (k ? 0 : 6)); break;
    case 'wrecker': put(0, rng.range(1.7, 2.3)); break;
    case 'sweeper': put(0, side * rng.range(1.5, 2.2)); break;
    case 'windmill': put(0, side * rng.range(1.2, 1.8)); break;
    // One each side, never both at once.
    case 'puncher': for (const k of [0, 1]) put(k ? side : -side, 2.6, idx + k * 7, k * Math.PI); break;
    case 'stomper': for (const k of [0, 1]) put(k ? 2.7 : -2.7, 2.7, idx, k * Math.PI); break;
    case 'geyser': for (const k of [-1, 0, 1]) put(k * hw * 0.6, rng.range(2.2, 3), idx + k * side * 4); break;
    case 'mole': for (const k of [-1, 0, 1]) put(k * hw * 0.62, rng.range(2, 3), idx + (k ? 0 : 5)); break;
  }
}

/** Traps on whatever plain road is left once everything else has its place. */
function scatterTraps(b: Builder, seed: number, marks: number[]) {
  const rng = new Rng(seed ^ 0x7a95);
  const S = b.samples;
  const near = (i: number, lo: number, hi: number, before: number, after: number) => i > lo - before && i < hi + after;
  const spots = Array.from({ length: S.length - 200 }, (_, k) => k + 90).filter((i) => {
    if (S[i].hw < 4.2 || S[i].hw > 8) return false;
    for (let j = i - 16; j < i + 12; j++) if (S[j].gap || Math.abs(S[j].k) > 0.02 || Math.abs(S[j].slope) > 0.3) return false;
    return !(
      // Room to get going after a checkpoint or a landing, and a clear run at anything that needs one.
      marks.some((m) => near(i, m, m, 10, 26)) || b.rides.some((r) => near(i, r.s1, r.s1, 12, 30) || near(i, r.s0, r.s0, 18, 0)) ||
      b.gates.some((g) => near(i, g.i0, g.i1, g.up === undefined ? 14 : 34, 6)) || b.gaps.some((g) => near(i, g.i0, g.i1, 30, 26)) ||
      b.pads.some((p) => near(i, p.i0, p.i1, p.kind === 'boost' ? 6 : 30, 10)) || b.shortcuts.some((c) => near(i, c.from, c.off, 24, 12)) ||
      b.forks.some((f) => near(i, f.i0, f.i1, 24, 20)) || b.covers.some((c) => near(i, c.i0, c.i1, 12, 10)) || [...b.winds, ...b.belts].some((w) => near(i, w.i0, w.i1, 8, 8)) || b.discs.some((d) => near(i, d.idx, d.idx, 24, 24)) ||
      b.holes.some((h) => near(i, h.i0, h.i1, 20, 16)) || b.walls.some((w) => near(i, w.i, w.i, 24, 14)) || b.hazards.some((h) => near(i, h.to, h.idx, 22, 22))
    );
  });
  const taken: number[] = [];
  let kinds: (typeof TRAPS)[number][] = [];
  for (const i of rng.shuffle(spots)) {
    if (taken.length >= MOST_TRAPS) break;
    if (taken.some((t) => Math.abs(t - i) < 45)) continue;
    // Every kind once before any comes back. Bars that cover the whole road are for pieces of their own.
    if (!kinds.length) kinds = rng.shuffle(TRAPS.filter((k) => k !== 'sweeper'));
    const kind = kinds.pop()!;
    trap(b, rng, kind, i);
    // Gloves and wrecking balls are there to knock you off. The rest have rails beside them.
    if (kind !== 'puncher' && kind !== 'wrecker') for (let j = i - 4; j < i + 18; j++) S[j].railL = S[j].railR = true;
    taken.push(i);
  }
}

function addPiece(b: Builder, kind: PieceKind, rng: Rng) {
  const start = b.samples.length;
  const S = b.samples;
  // Turn back towards the main direction once the road has swung too far.
  const turnDir = (angle: number) => {
    const h = wrapAngle(b.cur.heading);
    const s = rng.sign();
    return Math.abs(h - s * angle) > 1.5 ? (h > 0 ? 1 : -1) : s;
  };
  const boost = (at: number, lat: number) =>
    b.pads.push({ kind: 'boost', i0: start + at, i1: start + at + 5, lat, halfWidth: 1.5, up: 0, forward: 0 });
  /** A small pad at one side of the road, ending at sample `end`. */
  const launch = (end: number, up: number, target: Vec3, endY: number) => {
    // Tucked right against the edge, and barely wider than a ball.
    const lat = rng.sign() * (S[end].hw - 1.1);
    const a = pointAt(S[end], lat);
    const yaw = Math.atan2(target.x - a.x, target.z - a.z);
    b.pads.push({ kind: 'launch', i0: end - 5, i1: end, lat, halfWidth: 0.8, up, forward: 0, yaw });
    return { a, yaw, arc: flight(a, yaw, up, endY) };
  };
  const hazard = (kind: HazardKind, idx: number, lat: number, speed = 0) => {
    const h: Hazard = { kind, idx, to: idx, lat, speed, phase: rng.range(0, Math.PI * 2) };
    b.hazards.push(h);
    return h;
  };
  const reserve = (points: Vec3[]) => points.forEach((p) => b.reserved.push({ p, lo: start, hi: b.samples.length + 30 }));
  /** Keeps other road clear of the edges of a wide piece, not just of its middle. */
  const spread = () => {
    for (let i = start; i < b.samples.length; i += 5) if (S[i].hw > 6) reserve([-1, 1].map((side) => pointAt(S[i], side * (S[i].hw - 3))));
  };
  /** The long way round: out to one side and back onto the same line. */
  const detour = (drop: number) => {
    const dir = rng.sign();
    const a = rng.range(1.3, 1.5);
    const L = Math.round(a * rng.range(27, 31));
    const leg = Math.round(rng.range(10, 20));
    const total = 4 * L + 2 * leg;
    const from = b.samples.length;
    const slope = () => rise(-drop, total)((b.samples.length - from) / total);
    b.emit(L, { k: bend(dir * a, L), slope, hw: 4.2 });
    b.emit(leg, { slope });
    b.emit(L * 2, { k: bend(-dir * a * 2, L * 2), slope, hw: 4.2 });
    b.emit(leg, { slope });
    b.emit(L, { k: bend(dir * a, L), slope, hw: 4.2 });
    const end = b.samples.length;
    b.emit(40, { hw: 4.8 });
    return end;
  };
  /** A thin straight road over open air, from `d` metres along the line a-b. Returns where to jump on it. */
  const strip = (a: Vec3, to: Vec3, d: number, y0: number, y1: number, hw: number, s0: number, s1: number) => {
    const D = Math.hypot(to.x - a.x, to.z - a.z);
    const u = d / D;
    const p0 = { x: lerp(a.x, to.x, u), y: y0, z: lerp(a.z, to.z, u) };
    const p1 = { ...to, y: y1 };
    const L = D - d;
    const hole = Math.round(L * 0.5);
    b.strips.push({ a: p0, b: p1, hw, boost: Math.round(L * 0.27), hole: [hole, hole + 13], guard: Math.round(L * 0.83), phase: rng.range(0, 6), s0, s1 });
    for (let k = 0; k <= 1; k += 3 / (D - d)) reserve([{ x: lerp(p0.x, p1.x, k), y: lerp(p0.y, p1.y, k), z: lerp(p0.z, p1.z, k) }]);
    return d + hole - 3;
  };

  switch (kind) {
    case 'straight':
      b.emit(26, {});
      if (rng.chance(0.6)) boost(10, rng.range(-2, 2));
      break;
    case 'curve': {
      const a = rng.range(0.9, 1.6);
      const L = a * rng.range(30, 42);
      const dir = turnDir(a);
      b.emit(L, { k: bend(dir * a, L), slope: rise(rng.range(-5, 5), L) });
      break;
    }
    case 'sbend': {
      const a = rng.range(0.7, 1.05);
      const L = a * rng.range(31, 38);
      const dir = rng.sign();
      const slope = rise(rng.range(-3, 3), L * 2);
      b.emit(L, { k: bend(dir * a, L), hw: 3.8 });
      b.emit(L * 2, { k: bend(-dir * a * 2, L * 2), slope, hw: 3.8 });
      b.emit(L, { k: bend(dir * a, L), hw: 3.8 });
      break;
    }
    case 'climb':
      b.emit(66, { slope: rise(rng.range(15, 22), 66) });
      boost(3, rng.range(-1.5, 1.5));
      break;
    case 'dive':
      // Steep enough to go well past top speed by the bottom.
      b.emit(78, { slope: rise(-rng.range(26, 38), 78), hw: 4.4 });
      boost(8, 0);
      b.emit(14, { hw: 4.4 });
      break;
    case 'hills': {
      const waves = rng.int(2, 3);
      const L = waves * 38;
      const amp = rng.range(0.28, 0.38);
      b.emit(L, { slope: (u) => amp * Math.sin(u * waves * Math.PI * 2) });
      break;
    }
    case 'narrow': {
      const L = rng.range(44, 58);
      const a = rng.range(0.4, 0.8) * turnDir(0.7);
      b.emit(L, { hw: 2.2, k: bend(a, L), slope: rise(rng.range(-4, 4), L) });
      break;
    }
    case 'hop':
      b.emit(26);
      b.gap(rng.range(17, 22), rng.range(-1, 0.8), 'hop');
      b.emit(26);
      break;
    case 'ramp': {
      b.emit(20);
      const lip = rng.range(0.3, 0.4);
      b.emit(14, { slope: (u) => lip * smooth(Math.min(1, u * 1.3)) });
      b.gap(rng.range(22, 29), -rng.range(1, 5), 'ramp');
      b.emit(46, { hw: 4.8 });
      break;
    }
    case 'drop':
      b.emit(20);
      b.gap(10, -rng.range(10, 18), 'drop');
      b.emit(56, { hw: 5 });
      break;
    case 'stairs': {
      // Floating steps going down.
      b.emit(20);
      const n = rng.int(3, 4);
      for (let i = 0; i < n; i++) {
        b.gap(11, -rng.range(3, 5), 'drop');
        b.emit(i < n - 1 ? 22 : 40, { hw: 4.4 });
      }
      break;
    }
    case 'bounce': {
      // Often two in a row, like a staircase for giants.
      const n = rng.chance(0.5) ? 2 : 1;
      b.emit(20);
      for (let j = 0; j < n; j++) {
        const L = 29;
        const h = rng.range(9, 14);
        const forward = 38;
        const t = L / forward;
        const i = b.samples.length;
        b.pads.push({
          kind: 'bounce', i0: i - 5, i1: i, lat: 0, halfWidth: 9,
          up: (h + 2.5) / t + (GRAVITY / 2) * t, forward,
        });
        b.gap(L, h, 'bounce');
        b.emit(j < n - 1 ? 46 : 48, { hw: 4.8 });
      }
      break;
    }
    case 'bridge': {
      b.emit(40, { hw: 4.4 });
      const e = b.samples.length - 1;
      const x = detour(rng.range(-4, 4));
      const y0 = S[e].p.y + 6;
      const to = pointAt(S[x]);
      const { a, arc } = launch(e, 23, to, y0);
      const hop = strip(a, to, 34, y0, to.y + 4.5, 1.7, e + 20, x);
      reserve(arc);
      b.shortcuts.push({ kind, from: start + 8, off: e, to: x + 12, a, b: to, jumps: [hop], minSpeed: 28 });
      break;
    }
    case 'leap': {
      b.emit(34, { hw: 4.4 });
      boost(8, 0);
      const e = b.samples.length - 1;
      const x = detour(rng.range(13, 17));
      const off = straightOff(S, e);
      const a = pointAt(S[e]);
      const to = pointAt(S[x]);
      const y0 = a.y - 7.5;
      const edge = off - e;
      const hop = strip(a, to, edge + 30, y0, to.y + 4, 1.8, off + 20, x);
      const u = { ...a, y: S[off].p.y };
      const yaw = Math.atan2(to.x - a.x, to.z - a.z);
      u.x += Math.sin(yaw) * edge;
      u.z += Math.cos(yaw) * edge;
      const arc = flight(u, yaw, 11.5, y0);
      reserve(arc);
      b.shortcuts.push({ kind, from: start + 8, off, to: x + 12, a, b: to, jumps: [edge - 3, hop], minSpeed: 28 });
      break;
    }
    case 'plunge':
    case 'skylift': {
      const up = kind === 'skylift';
      const lead = up ? 72 : 30;
      b.emit(lead, { hw: 4.4 });
      const e = b.samples.length - 1;
      const dir = rng.sign();
      const L = Math.round(Math.PI * 2 * rng.range(21, 24));
      const h = rng.range(12.5, 14.5);
      // A rail on the outside; the inside is open for anyone brave enough.
      b.emit(L, { k: bend(dir * Math.PI * 2, L), slope: rise(up ? h : -h, L), hw: 4.2, rail: dir > 0 ? 'L' : 'R' });
      const x = b.samples.length;
      b.emit(up ? 50 : 88, { hw: up ? 4.4 : 3.2 });
      if (!up) boost(x - start + 74, 0);
      if (up) {
        const to = pointAt(S[x + 20]);
        const { a, arc } = launch(e - 44, Math.sqrt(2 * GRAVITY * (h + 2.6)), to, to.y);
        reserve(arc);
        b.shortcuts.push({ kind, from: start + 4, off: e - 44, to: x + 20, a, b: to, jumps: [], minSpeed: 28 });
      } else {
        const off = straightOff(S, e);
        for (let i = e; i < off + 8; i++) S[i].railL = S[i].railR = false;
        const a = pointAt(S[e]);
        const to = pointAt(S[x + 84]);
        const u = { ...S[off].p };
        const edge = off - e;
        u.x = a.x + Math.sin(S[e].heading) * edge;
        u.z = a.z + Math.cos(S[e].heading) * edge;
        const arc = flight(u, S[e].heading, 0, S[x].p.y);
        reserve(arc);
        b.shortcuts.push({ kind, from: start + 4, off, to: x + 58, a, b: to, jumps: [], minSpeed: 12 });
      }
      break;
    }
    case 'loops': {
      b.emit(26, { hw: 4.6 });
      const turns = rng.int(1, 3);
      const R = rng.range(9, 14);
      const [ahead, across] = [rng.range(10, 14), rng.sign() * 10];
      const c = b.cur;
      const pts = loopPath(c, c.heading, R, turns, ahead, across);
      const f = pointAt({ p: c, heading: c.heading } as Pick<Sample, 'p' | 'heading'>, across * turns);
      const to = { x: f.x + Math.sin(c.heading) * ahead * turns, y: c.y, z: f.z + Math.cos(c.heading) * ahead * turns };
      b.ride({ kind: 'loop', pts, spread: 1 }, to);
      b.emit(34, { hw: 4.6 });
      reserve(pts);
      break;
    }
    case 'megaloop':
    case 'coil': {
      // One loop as tall as a tower, or a stack of them that winds its way up.
      const coil = kind === 'coil';
      b.emit(26, { hw: 4.6 });
      const turns = coil ? rng.int(3, 4) : 1;
      const R = coil ? rng.range(10, 12) : rng.range(27, 34);
      const climb = coil ? rng.range(15, 19) : 0;
      const [ahead, across] = [coil ? 4 : 16, rng.sign() * (coil ? 9.5 : 11)];
      const c = b.cur;
      const pts = loopPath(c, c.heading, R, turns, ahead, across, climb);
      const f = pointAt({ p: c, heading: c.heading }, across * turns);
      const to = { x: f.x + Math.sin(c.heading) * ahead * turns, y: c.y + climb * turns, z: f.z + Math.cos(c.heading) * ahead * turns };
      b.ride({ kind: 'loop', pts, spread: 1 }, to);
      b.emit(38, { hw: 4.6 });
      reserve(pts.filter((_, i) => i % 3 === 0));
      break;
    }
    case 'wallup':
    case 'cliff': {
      const up = kind === 'wallup';
      b.emit(26, { hw: 4.6 });
      const c = b.cur;
      const h = up ? rng.range(60, 85) : -rng.range(70, 100);
      const pts = wallPath(c, c.heading, h);
      const to = { x: c.x + Math.sin(c.heading) * WALL_DEPTH, y: c.y + h, z: c.z + Math.cos(c.heading) * WALL_DEPTH };
      const hoops = hoopsAt(pts, [0.35, 0.52, 0.69], 2.6, () => rng.range(-2.4, 2.4));
      b.ride({ kind: 'wall', pts, spread: 1 }, to, hoops);
      b.emit(50, { hw: 4.8 });
      reserve(pts.filter((_, i) => i % 3 === 0));
      break;
    }
    case 'skydive': {
      b.emit(26, { hw: 4.6 });
      const c = b.cur;
      const D = rng.range(66, 84);
      const to = { x: c.x + Math.sin(c.heading) * D, y: c.y - rng.range(90, 125), z: c.z + Math.cos(c.heading) * D };
      const pts = divePath(c, to);
      const hoops = hoopsAt(pts, [0.24, 0.4, 0.56, 0.72, 0.86], 2.6, () => rng.range(-4.6, 4.6));
      b.ride({ kind: 'dive', pts, spread: 1 }, to, hoops);
      b.emit(66, { hw: 6.8 });
      reserve(pts.filter((_, i) => i % 3 === 0));
      break;
    }
    case 'giants': {
      // Trampolines the size of houses.
      b.emit(20);
      const n = rng.int(2, 3);
      for (let j = 0; j < n; j++) {
        const [L, forward] = [58, 38];
        const h = rng.range(23, 30);
        const t = L / forward;
        const i = b.samples.length;
        b.pads.push({ kind: 'bounce', i0: i - 6, i1: i, lat: 0, halfWidth: 9, up: (h + 2.5) / t + (GRAVITY / 2) * t, forward });
        b.gap(L, h, 'bounce');
        b.emit(48, { hw: 5.4 });
      }
      break;
    }
    case 'helter': {
      // A slide that winds outwards as it drops. Nothing stops you leaping from one ring to the next.
      b.emit(30, { hw: 4.6 });
      const dir = rng.sign();
      const r0 = 20;
      const grow = 2.7;
      const L = Math.round(((r0 + grow * Math.PI * 2 * rng.range(1.25, 1.6)) ** 2 - r0 ** 2) / (2 * grow));
      const ease = (u: number) => smooth(Math.min(1, u * 12, (1 - u) * 12));
      b.emit(L, { k: (u) => (dir * ease(u)) / Math.sqrt(r0 ** 2 + 2 * grow * u * L), slope: (u) => -0.105 * ease(u), hw: 5 });
      boost(30, 0);
      b.emit(20, { hw: 4.6 });
      break;
    }
    case 'geysers': {
      const L = 104;
      b.emit(L, { hw: 6, slope: rise(rng.range(4, 10), L) });
      for (let k = 0; k < 7; k++) hazard('geyser', start + 20 + k * 11, [-3.4, 0.6, 3.4][k % 3] + rng.range(-0.8, 0.8), rng.range(2.2, 3));
      break;
    }
    case 'hairpins': {
      // Doubles back on itself, twice or three times. The boost on the way in is a trap.
      let dir: number = turnDir(1);
      const n = rng.chance(0.4) ? 3 : 2;
      b.emit(24, { hw: 4.6 });
      const fall = rng.sign() * rng.range(2.5, 4);
      for (let j = 0; j < n; j++) {
        const L = tight(Math.PI, rng.range(9.5, 11.5));
        b.emit(L, { k: bend(dir * Math.PI, L), slope: rise(fall, L), hw: 4.8 });
        if (j < n - 1) boost(b.samples.length - start + 3, rng.range(-1.5, 1.5));
        b.emit(j < n - 1 ? rng.range(30, 40) : 26, { hw: 4.6 });
        dir = -dir;
      }
      break;
    }
    case 'corners': {
      // Street corners: right angles, one after another.
      b.emit(20, { hw: 4.6 });
      const n = rng.int(3, 4);
      let turned = 0;
      for (let j = 0; j < n; j++) {
        const dir = Math.abs(turned) > 1 ? -Math.sign(turned) : turnDir(1.5);
        turned += dir;
        const L = tight(Math.PI / 2, rng.range(7.5, 9));
        b.emit(L, { k: bend((dir * Math.PI) / 2, L), hw: 4.4 });
        b.emit(rng.range(20, 32), { hw: 4.4, slope: rise(rng.range(-2.5, 2.5), 26) });
      }
      break;
    }
    case 'chicane': {
      // Quick flicks along a thin road.
      b.emit(20, { hw: 4.2 });
      let dir: number = rng.sign();
      const a = rng.range(0.8, 1);
      const n = rng.int(3, 5);
      for (let j = 0; j <= n; j++) {
        const swing = j && j < n ? a * 2 : a;
        const L = tight(swing, 11);
        b.emit(L, { k: bend(dir * swing, L), hw: 3.6 });
        dir = -dir;
      }
      b.emit(20, { hw: 4.2 });
      break;
    }
    case 'corkscrew': {
      // A staircase tower: round and round, and out at the bottom.
      b.emit(26, { hw: 4.4 });
      const dir = rng.sign();
      const turns = 2;
      const L = Math.round(Math.PI * 2 * turns * rng.range(13, 15));
      const ease = (u: number) => smooth(Math.min(1, u * 14, (1 - u) * 14));
      b.emit(L, { k: (u) => (dir * Math.PI * 2 * turns * ease(u)) / (L * (1 - 1 / 14)), slope: (u) => ((-11.5 * turns) / L) * ease(u) * 1.08, hw: 4 });
      b.emit(26, { hw: 4.4 });
      break;
    }
    case 'trapdoors': {
      // Dead ends. The only way on is down.
      const n = rng.chance(0.3) ? 3 : 2;
      let side: number = rng.sign();
      b.emit(16, { hw: 4.8 });
      for (let j = 0; j < n; j++) {
        b.emit(28, { hw: 5.4, rail: 'both' });
        b.trapdoor(side * rng.range(1.6, 3.2), rng.range(13, 18), rng.pick([Math.PI, Math.PI / 2, -Math.PI / 2]));
        side = -side;
      }
      break;
    }
    case 'cheese': {
      const L = 104;
      b.emit(L, { hw: 7.2, slope: rise(rng.range(-6, 6), L) });
      let last = -1;
      for (let at = 20; at < L - 14; at += 19) {
        // Two holes in each row of three places, and the way through moves every time.
        const free = rng.pick([0, 1, 2].filter((f) => f !== last && (last < 0 || Math.abs(f - last) < 2)));
        last = free;
        for (const c of [0, 1, 2]) if (c !== free) b.holes.push({ i0: start + at, i1: start + at + 6, l0: (c - 1) * 4.6 - 1.9, l1: (c - 1) * 4.6 + 1.9, ride: -1 });
      }
      break;
    }
    case 'slalom': {
      const n = 4;
      b.emit(22, { hw: 5 });
      let side: number = rng.sign();
      for (let j = 0; j < n; j++) {
        b.emit(25, { hw: 6.6, rail: 'both' });
        const mid = side * rng.range(2.4, 3.8);
        b.walls.push({ i: b.samples.length - 1, l0: mid - 2.2, l1: mid + 2.2 });
        side = -side;
      }
      b.emit(20, { hw: 6.6 });
      break;
    }
    case 'fork':
    case 'threeways':
    case 'crossover': {
      b.emit(26, { hw: 5.6 });
      const three = kind === 'threeways';
      const R = three ? 55 : 48;
      // Swings out over the first stretch and back over the last.
      const out = (z: number) => smooth(clamp(z / R, 0, 1)) * smooth(clamp((length - z) / R, 0, 1));
      const hill = (z: number) => smooth(clamp((z - LEVEL) / 46, 0, 1)) * smooth(clamp((length - LEVEL - z) / 46, 0, 1));
      const length = kind === 'crossover' ? 206 : rng.range(178, 202);
      const styles = rng.shuffle<WayStyle>(['cave', 'alley', 'thin', 'hop', 'swing', 'stomp', 'wide', 'pinball', 'jelly', 'holes']);
      // At least one way is closed in, for a change of scene.
      if (!styles.slice(0, 2).some((s) => s === 'cave' || s === 'alley')) styles.unshift(rng.pick(['cave', 'alley'] as const));
      const W = three ? rng.range(23, 26) : rng.range(16, 20);
      const H = rng.range(4, 9);
      const side = rng.sign();
      const wave = rng.range(2, 4);
      const ways: { style: WayStyle; x: (z: number) => number; y: (z: number) => number }[] = [];
      if (kind === 'crossover') {
        // The two swap sides halfway, one over the other. The upper one is an open road.
        const swap = (z: number) => 1 - 2 * smooth(clamp((z - 60) / (length - 120), 0, 1));
        const open = rng.pick(['thin', 'swing', 'wide', 'holes', 'alley'] as const);
        const under = rng.pick(['cave', 'cave', 'pinball'] as const);
        ways.push({ style: open, x: (z) => side * 17 * out(z) * swap(z), y: (z) => 7 * hill(z) });
        ways.push({ style: under, x: (z) => -side * 17 * out(z) * swap(z), y: (z) => -7 * hill(z) });
      } else {
        for (const c of three ? [-1, 0, 1] : [-1, 1]) {
          const up = c * side * H;
          ways.push({ style: styles[ways.length], x: (z) => (c * W + wave * Math.sin((z / length) * Math.PI * 4)) * out(z), y: (z) => (three && !c ? 0 : up) * hill(z) });
        }
      }
      b.fork(length, ways, rng);
      for (const w of b.forks[b.forks.length - 1].ways) for (const up of [0, 6.5]) reserve(w.samples.filter((_, i) => i % 4 === 0).map((o) => ({ ...o.p, y: o.p.y + up })));
      b.emit(34, { hw: 5.2 });
      break;
    }
    case 'cave': {
      // Down into the dark, winding between pillars.
      b.emit(22, { hw: 5 });
      const at = b.samples.length;
      let dir: number = turnDir(0.8);
      const n = rng.int(3, 4);
      const L = 46;
      for (let j = 0; j < n; j++) {
        const a = rng.range(0.7, 1.15) * dir;
        const from = b.samples.length;
        b.emit(L, { k: bend(a, L), slope: rise(-rng.range(2, 6), L), hw: 5.2, lean: 0.35 });
        hazard('pillar', from + 6, rng.sign() * rng.range(1.4, 2.6));
        hazard('pillar', from + 29, rng.range(-1, 1));
        dir = -dir;
      }
      b.cover('cave', at, 9);
      reserve(S.slice(at).filter((_, i) => i % 4 === 0).map((o) => ({ ...o.p, y: o.p.y + 6.5 })));
      b.emit(24, { hw: 5 });
      break;
    }
    case 'alley': {
      // Between the houses: right angles with a wall on either side.
      b.emit(22, { hw: 4.6 });
      const at = b.samples.length;
      const n = rng.int(3, 5);
      let turned = 0;
      b.emit(14, { hw: 4.6, lean: 0.35 });
      for (let j = 0; j < n; j++) {
        const dir = Math.abs(turned) > 0 ? -Math.sign(turned) : turnDir(1.5);
        turned += dir;
        const L = tight(Math.PI / 2, rng.range(9, 11));
        b.emit(L, { k: bend((dir * Math.PI) / 2, L), hw: 4.6, lean: 0.35 });
        const M = Math.round(rng.range(18, 34));
        b.emit(M, { hw: 4.6, lean: 0.35, slope: rise(rng.range(-3, 3), M) });
        if (M > 26) boost(b.samples.length - start - M + 4, rng.range(-1.5, 1.5));
      }
      b.cover('alley', at, 14);
      b.emit(24, { hw: 4.6 });
      break;
    }
    case 'overpass': {
      // Under a row of low bridges, then round, up and over the road just taken.
      const dir = rng.sign();
      const r = rng.range(24, 28);
      const h = rng.range(12, 14);
      b.emit(116, { hw: 5.6 });
      let side: number = rng.sign();
      for (const at of [26, 52, 78]) {
        if (Math.abs(116 - r - at) < 12) continue;
        b.covers.push({ kind: 'bridge', i0: start + at, i1: start + at + 5, half: 5.6, high: 7 });
        hazard('pillar', start + at + 2, side * rng.range(0, 2.6));
        side = -side;
      }
      const L = Math.round(Math.PI * 1.5 * r / 0.96);
      const ease = (u: number) => smooth(Math.min(1, u * 25, (1 - u) * 25));
      b.emit(L, { k: (u) => (dir * Math.PI * 1.5 * ease(u)) / (L * 0.96), slope: rise(h, L), hw: 4.8, rail: dir > 0 ? 'L' : 'R' });
      b.emit(r + 26, { hw: 4.8 });
      break;
    }
    case 'speedway': {
      // Room for everyone side by side, tipped into long fast bends.
      b.emit(24, { hw: 9 });
      let dir: number = turnDir(1.6);
      const n = rng.int(2, 3);
      for (let j = 0; j < n; j++) {
        const a = rng.range(1, 1.7);
        const L = Math.round(a * rng.range(48, 58));
        b.emit(L, { k: bend(dir * a, L), hw: 11, lean: 1.7, slope: rise(rng.range(-7, 7), L) });
        for (const lat of [-6, 0, 6]) if (rng.chance(0.5)) boost(b.samples.length - start - (L >> 1), lat);
        dir = -dir;
      }
      b.emit(20, { hw: 9 });
      spread();
      break;
    }
    case 'plaza': {
      // An open square with things dotted about. Any line through will do.
      const L = 136;
      const a = rng.range(0.3, 0.7) * turnDir(0.6);
      b.emit(L, { hw: 14, k: bend(a, L) });
      const placed: { i: number; lat: number }[] = [];
      for (let tries = 0; tries < 120 && placed.length < 17; tries++) {
        const p = { i: start + rng.int(34, L - 34), lat: rng.range(-11, 11) };
        if (placed.some((q) => Math.hypot(q.i - p.i, q.lat - p.lat) < 7.5)) continue;
        placed.push(p);
        if (placed.length % 3 === 0) boost(p.i - start - 2, p.lat);
        else hazard(placed.length % 3 === 1 ? 'pillar' : 'bumper', p.i, p.lat);
      }
      spread();
      break;
    }
    case 'lanes': {
      // Three lanes side by side, and nothing but nerve to stop you changing over.
      const L = 134;
      b.emit(L, { hw: 11 });
      const kinds = rng.shuffle(['boost', 'jelly', 'holes'] as const);
      kinds.forEach((lane, j) => {
        const mid = (j - 1) * 7.2;
        if (lane === 'boost') {
          for (const at of [30, 60, 90]) boost(at, mid);
          for (const at of [50, 80]) hazard('pillar', start + at, mid + rng.sign() * 1.6);
        } else if (lane === 'jelly') b.pads.push({ kind: 'jelly', i0: start + 30, i1: start + 100, lat: mid, halfWidth: 3, up: 12, forward: 0 });
        else for (const at of [36, 60, 84]) b.holes.push({ i0: start + at, i1: start + at + 6, l0: mid - 2.4, l1: mid + 2.4, ride: -1 });
      });
      spread();
      break;
    }
    case 'dunes': {
      // Broad humps, taken fast enough to leave the ground.
      const waves = rng.int(3, 4);
      const L = waves * 40;
      const amp = rng.range(0.3, 0.38);
      b.emit(24, { hw: 9 });
      b.emit(L, { hw: 10, slope: (u) => amp * Math.sin(u * waves * Math.PI * 2) - 0.03 });
      for (let j = 0; j < waves; j++) boost(24 + j * 40 + 32, rng.range(-7, 7));
      b.emit(24, { hw: 9 });
      spread();
      break;
    }
    case 'hourglass': {
      // Broad, then barely wider than a car, and again. Everyone wants the same bit of road.
      const L = 168;
      const a = rng.range(0.2, 0.5) * turnDir(0.5);
      b.emit(L, { hw: 12, k: bend(a, L) });
      for (let i = 0; i < L; i++) S[start + i].hw = 7.4 + 4.8 * Math.cos((i / L) * Math.PI * 4);
      for (const at of [L >> 1, L - 22]) boost(at - 2, rng.range(-6, 6));
      spread();
      break;
    }
    case 'crossing': {
      // A broad road with traffic going the other way: sideways.
      const L = 122;
      b.emit(L, { hw: 10 });
      let side: number = rng.sign();
      for (const at of [30, 50, 70, 90]) {
        hazard('slider', start + at, side * 7.6, rng.range(0.9, 1.4));
        side = -side;
      }
      spread();
      break;
    }
    case 'gusts': {
      b.emit(24, { hw: 5.6 });
      let side: number = rng.sign();
      for (let j = 0; j < 3; j++) {
        const i0 = b.samples.length;
        b.emit(28, { hw: 5.6 });
        b.winds.push({ i0, i1: i0 + 28, push: side * 34 });
        b.emit(12, { hw: 5.6 });
        side = -side;
      }
      b.emit(12, { hw: 5.6 });
      break;
    }
    case 'islands': {
      // Broad slabs of road, adrift.
      b.emit(34, { hw: 7 });
      const n = rng.int(3, 4);
      for (let j = 0; j < n; j++) {
        b.gap(rng.range(12, 15), rng.range(-3, 0.4), 'hop');
        const a = rng.range(-0.35, 0.35);
        b.emit(36, { hw: 8.5, k: (u) => (u > 0.4 && u < 0.7 ? a / 11 : 0) });
      }
      b.emit(14, { hw: 7 });
      spread();
      break;
    }
    case 'stompers':
      b.emit(98, { hw: 5.4 });
      for (let k = 0; k < 6; k++) hazard('stomper', start + 20 + Math.floor(k / 2) * 27, k % 2 ? 2.7 : -2.7, rng.range(2.4, 3.2));
      break;
    case 'cannon':
    case 'skijump': {
      const cannon = kind === 'cannon';
      b.emit(22, { hw: 4.6 });
      if (!cannon) {
        // Straight down, then off the lip at the bottom.
        b.emit(74, { slope: rise(-rng.range(34, 44), 74), hw: 4.6 });
        b.emit(20, { slope: (u) => 0.55 * smooth(u), hw: 4.6 });
        boost(14, 0);
      }
      const c = b.cur;
      const D = cannon ? rng.range(120, 170) : rng.range(80, 110);
      const to = { x: c.x + Math.sin(c.heading) * D, y: c.y + (cannon ? rng.range(12, 30) : -rng.range(8, 16)), z: c.z + Math.cos(c.heading) * D };
      const pts = shotPath(c, to, cannon ? rng.range(26, 36) : rng.range(12, 18), cannon ? 72 : 54, cannon ? 0.45 : 0);
      b.ride({ kind: cannon ? 'cannon' : 'jump', pts, spread: cannon ? 0.5 : 1 }, to, hoopsAt(pts, [0.3, 0.6, 0.9], 4.6));
      b.emit(62, { hw: 5.4 });
      reserve(pts);
      break;
    }
    case 'mystery':
      b.emit(44, { hw: 4.6 });
      b.mysteries.push(b.samples.length - 6);
      b.emit(40, { hw: 4.6 });
      break;
    case 'pinball': {
      const L = 96;
      // Walled in, like the real thing.
      b.emit(L, { hw: 8.5, slope: rise(-rng.range(8, 14), L), rail: 'both' });
      const placed: { i: number; lat: number }[] = [];
      for (let tries = 0; tries < 80 && placed.length < 13; tries++) {
        const p = { i: start + rng.int(22, L - 16), lat: rng.range(-7, 7) };
        if (placed.some((q) => Math.hypot(q.i - p.i, q.lat - p.lat) < 6)) continue;
        placed.push(p);
        hazard('bumper', p.i, p.lat);
      }
      break;
    }
    case 'wreckers':
      b.emit(86, { hw: 3.8 });
      for (const at of [24, 44, 64]) hazard('wrecker', start + at, 0, rng.range(1.7, 2.3));
      break;
    case 'sweepers':
      b.emit(100, { hw: 6 });
      for (const [k, at] of [24, 50, 76].entries()) hazard('sweeper', start + at, 0, rng.range(1.5, 2.3) * (k % 2 ? 1 : -1));
      break;
    case 'punchers':
      // Boxing gloves on springs, from both sides.
      b.emit(100, { hw: 5.4 });
      for (let k = 0, side = rng.sign() as number; k < 5; k++, side = -side) hazard('puncher', start + 16 + k * 16, side, rng.range(2.4, 3.2));
      break;
    case 'windmills':
      b.emit(98, { hw: 5.4 });
      for (const [k, at] of [22, 48, 74].entries()) hazard('windmill', start + at, 0, rng.range(1.2, 1.8) * (k % 2 ? 1 : -1));
      break;
    case 'lift':
      // Three lifts side by side. Pick the one that is open, or wait for the next.
      b.emit(34, { hw: 8.6, rail: 'both' });
      b.lifts3([-5.4, 0, 5.4], 2.3, rng.range(42, 60), rng.range(0, LIFT_ROUND));
      b.emit(44, { hw: 8.6, rail: 'both' });
      spread();
      break;
    case 'plinko': {
      // Down a wall full of pegs behind glass. Where you come out decides what you win.
      const hw = 10.4;
      const steep = -1.7;
      b.emit(24, { hw, rail: 'both' });
      const i0 = b.samples.length - 6;
      b.emit(12, { hw, rail: 'both', slope: (u) => steep * smooth(u) });
      const wall = b.samples.length;
      const rows = rng.int(7, 9);
      b.emit(rows * 5 + 2, { hw, rail: 'both', slope: () => steep });
      for (let r = 0; r < rows; r++) for (const lat of r % 2 ? [-5, 0, 5] : [-7.5, -2.5, 2.5, 7.5]) hazard('peg', wall + 2 + r * 5, lat);
      b.emit(18, { hw, rail: 'both', slope: (u) => steep * smooth(1 - u) });
      b.cover('glass', i0, PEG_HEIGHT, wall + rows * 5 + 2);
      const slots = b.samples.length;
      b.emit(20, { hw, rail: 'both' });
      for (const lat of [-6, -2, 2, 6]) hazard('fence', slots + 12, lat).to = slots;
      rng.shuffle(['jackpot', 'boost', 'boost', 'jelly', 'jelly'] as const).forEach((prize, k) =>
        b.pads.push({ kind: prize === 'jelly' ? 'jelly' : 'boost', i0: slots + 3, i1: slots + 10, lat: (k - 2) * 4, halfWidth: 1.4, up: prize === 'jelly' ? 12 : 0, forward: 0, jackpot: prize === 'jackpot' }));
      b.emit(30, { hw: 6 });
      spread();
      break;
    }
    case 'conveyors': {
      // Three moving floors, swapped halfway. At least one goes your way.
      b.emit(12, { hw: 7.6 });
      for (let half = 0; half < 2; half++) {
        const i0 = b.samples.length;
        b.emit(44, { hw: 7.6 });
        rng.shuffle([20, rng.pick([20, -16]), -16]).forEach((push, k) => b.belts.push({ i0: i0 + 2, i1: i0 + 40, l0: k * 5 - 7.4, l1: k * 5 - 2.6, push }));
      }
      spread();
      break;
    }
    case 'turntables': {
      const way = rng.sign();
      b.emit(96, { hw: 9.6 });
      for (let k = 0; k < 3; k++) b.discs.push({ idx: start + 22 + k * 25, r: 9, spin: way * (k % 2 ? -1 : 1) * rng.range(1.2, 1.6) });
      spread();
      break;
    }
    case 'moles':
      b.emit(100, { hw: 6 });
      for (let k = 0; k < 11; k++) hazard('mole', start + 14 + k * 7, [-3.8, 1.2, 3.8, -1.2][k % 4] + rng.range(-0.6, 0.6), rng.range(2, 3));
      break;
    case 'gauntlet':
      // A bit of everything.
      b.emit(134, { hw: 5.8 });
      rng.shuffle([...TRAPS]).slice(0, 4).forEach((kind, k) => trap(b, rng, kind, start + 22 + k * 28));
      break;
    case 'logs': {
      const L = 110;
      b.emit(L, { hw: 6, slope: rise(rng.range(8, 13), L), rail: 'both' });
      const speed = rng.range(12, 16);
      for (let k = 0; k < 4; k++) {
        const h = hazard('log', start + L - 4, k % 2 ? 3 : -3, speed);
        h.to = start + 8;
        h.phase = k * 24.5;
      }
      break;
    }
    case 'boulders': {
      const L = 110;
      b.emit(L, { hw: 6.6, slope: rise(rng.range(10, 16), L), rail: 'both' });
      const speed = rng.range(13, 18);
      for (let k = 0; k < 4; k++) {
        const h = hazard('boulder', start + L - 4, [-3.6, 3.6, 0][k % 3] + rng.range(-0.5, 0.5), speed);
        h.to = start + 8;
        h.phase = k * 24.5;
      }
      break;
    }
    case 'jelly':
      b.emit(12, { hw: 5 });
      b.pads.push({ kind: 'jelly', i0: b.samples.length, i1: b.samples.length + 88, lat: 0, halfWidth: 9, up: 12, forward: 0 });
      b.emit(88, { hw: 5.4 });
      b.emit(26, { hw: 5 });
      break;
  }
  b.pieces.push(kind);
}

/** True if a shortcut's flight or road, new or old, comes too close to anything outside its own piece. */
function blocked(b: Builder, from: number, fromReserved: number): boolean {
  const near = (p: Vec3, q: Vec3) => Math.abs(p.y - q.y) < CLEARANCE - 1.5 && (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 11 ** 2;
  const { samples: S, reserved: R } = b;
  for (let r = 0; r < R.length; r++) {
    const fresh = r >= fromReserved;
    for (let i = fresh ? 0 : Math.max(from, R[r].hi); i < (fresh ? R[r].lo - 10 : S.length); i += 3) if (near(R[r].p, S[i].p)) return true;
    if (fresh) for (let q = 0; q < fromReserved; q++) if (near(R[r].p, R[q].p)) return true;
  }
  return false;
}

/** Turns the planned shortcut roads and the other ways of each fork into samples after the main road. */
function addStrips(b: Builder, grid: Map<string, number[]>): Strip[] {
  const S = b.samples;
  const strips: Strip[] = [{ i0: 0, i1: S.length, s0: 0, s1: S.length }];
  for (const d of b.strips) {
    const i0 = S.length;
    const dx = d.b.x - d.a.x;
    const dz = d.b.z - d.a.z;
    const n = Math.round(Math.hypot(dx, dz));
    const slope = (d.b.y - d.a.y) / n;
    // One sample of open air at each end keeps neighbouring strips apart.
    for (let i = -1; i <= n + 1; i++) {
      const u = i / n;
      S.push({
        p: { x: d.a.x + dx * u, y: d.a.y + slope * i, z: d.a.z + dz * u },
        heading: Math.atan2(dx, dz), slope, k: 0,
        t: { x: 0, y: 0, z: 0 }, r: { x: 0, y: 0, z: 0 }, n: { x: 0, y: 0, z: 0 },
        hw: d.hw, gap: i < 0 || i > n || (i > d.hole[0] && i < d.hole[1]), railL: false, railR: false, strip: strips.length, lean: 1,
      });
    }
    const guard = i0 + 1 + d.guard;
    b.hazards.push({ kind: 'wrecker', idx: guard, to: guard, lat: 0, speed: 2.1, phase: d.phase });
    b.pads.push({ kind: 'boost', i0: i0 + d.boost, i1: i0 + d.boost + 5, lat: 0, halfWidth: 1.3, up: 0, forward: 0 });
    strips.push({ i0, i1: S.length, s0: d.s0, s1: d.s1 });
    addToGrid(grid, S, i0);
  }
  for (const f of b.forks) {
    const { i0: s0, i1: s1 } = f;
    for (const w of f.ways) {
      // A sample of open air that belongs to no road keeps neighbours apart.
      S.push({ ...w.samples[0], gap: true, strip: strips.length });
      const i0 = S.length;
      S.push(...w.samples.map((o) => ({ ...o, strip: strips.length })));
      const i1 = S.length;
      S.push({ ...w.samples[w.samples.length - 1], gap: true, strip: strips.length });
      for (const key of ['gaps', 'pads', 'holes', 'covers'] as const) (b[key] as Gap[]).push(...(w[key] as Gap[]).map((o) => ({ ...o, i0: o.i0 + i0, i1: o.i1 + i0 })));
      b.hazards.push(...w.hazards.map((h) => ({ ...h, idx: h.idx + i0, to: h.to + i0 })));
      strips.push({ i0, i1, s0, s1 });
      addToGrid(grid, S, i0 - 1);
    }
  }
  return strips;
}

/** True if samples from `from` onward come too close to earlier road. */
function collides(samples: Sample[], from: number, grid: Map<string, number[]>): boolean {
  for (let i = from; i < samples.length; i += 2) {
    const a = samples[i].p;
    let hit = false;
    forNear(grid, a.x, a.z, 2, (j) => {
      if (hit || i - j < 40) return;
      const c = samples[j].p;
      if (Math.abs(a.y - c.y) < CLEARANCE && (a.x - c.x) ** 2 + (a.z - c.z) ** 2 < 14 ** 2) hit = true;
    });
    if (hit) return true;
    // A spiral has to clear itself as well.
    for (let j = from; j < i - 40; j += 2) {
      const c = samples[j].p;
      if (Math.abs(a.y - c.y) < CLEARANCE && (a.x - c.x) ** 2 + (a.z - c.z) ** 2 < 11 ** 2) return true;
    }
  }
  return false;
}

const cellKey = (x: number, z: number) => `${x},${z}`;
function addToGrid(grid: Map<string, number[]>, samples: Sample[], from: number) {
  for (let i = from; i < samples.length; i++) {
    const { x, z } = samples[i].p;
    const key = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
    const list = grid.get(key);
    if (list) list.push(i);
    else grid.set(key, [i]);
  }
}
function forNear(grid: Map<string, number[]>, x: number, z: number, reach: number, f: (i: number) => void) {
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  for (let a = -reach; a <= reach; a++)
    for (let b = -reach; b <= reach; b++) grid.get(cellKey(cx + a, cz + b))?.forEach(f);
}

/** Up a mountain and down it, twice over, with madness and shortcuts in between. */
function planPieces(rng: Rng): PieceKind[] {
  const cuts = rng.shuffle<PieceKind>(['bridge', 'leap', rng.chance(0.55) ? 'plunge' : 'skylift']);
  const ups = rng.shuffle<PieceKind>(['wallup', 'coil', 'giants', 'cannon', 'lift']);
  const downs = rng.shuffle<PieceKind>(['cliff', 'skydive', 'helter', 'skijump', 'plinko']);
  // At least one of the two big contraptions on every course.
  if (!ups.slice(0, 2).includes('lift') && !downs.slice(0, 2).includes('plinko')) rng.chance(0.5) ? (ups[rng.int(0, 1)] = 'lift') : (downs[rng.int(0, 1)] = 'plinko');
  // Something out to get you on one of the mountains.
  const nasty = rng.shuffle<PieceKind>(['punchers', 'windmills', 'moles', 'logs', 'gauntlet', 'pinball', 'wreckers', 'sweepers', 'boulders', 'geysers', 'stompers']);
  const wild = rng.shuffle<PieceKind>(['loops', 'megaloop', 'mystery', 'jelly', 'cheese', 'slalom', 'gusts', nasty[2]]);
  // Every course has places where flat out is the wrong speed.
  const slow = rng.shuffle<PieceKind>(['hairpins', 'corners', 'chicane', 'corkscrew', 'trapdoors']);
  // More than one way to go, twice, and somewhere to drive through or under in between.
  const forks = rng.shuffle<PieceKind>(['fork', 'threeways', 'crossover']);
  const covered = rng.shuffle<PieceKind>(['cave', 'alley', 'overpass']);
  // Broad road for everyone to spread out on.
  const wide = rng.shuffle<PieceKind>(['speedway', 'plaza', 'lanes', 'dunes', 'hourglass', 'crossing', 'islands']);
  // Two mountains. What comes on the way up, on top and on the way down is different every time, but never two of a kind in a row.
  const odd = [rng.pick([wild[0], covered[0]])];
  // Floors that move.
  const moving = rng.pick<PieceKind>(['conveyors', 'turntables']);
  const kinds = [forks, slow, cuts, wide];
  const lone = rng.int(0, 1);
  const [first, second] = [0, 1].map((j) => rng.shuffle([...kinds, j === lone ? odd : nasty]));
  if (first[first.length - 1] === second[0]) second.push(second.shift()!);
  const half = (order: PieceKind[][], j: number) => {
    const rest = order.map((k) => (k === odd || k === nasty ? k[0] : k[j]));
    return [rest[0], ups[j], rest[1], rest[2], downs[j], ...rest.slice(3)];
  };
  const out = [...half(first, 0), ...half(second, 1)];
  out.splice(rng.pick([1, 3, 8, out.length]), 0, moving);
  return out;
}

/** Rides away from the main road: the mystery pipes, and side entrances that skip a small piece of the course. */
function addWarps(b: Builder, seed: number) {
  const rng = new Rng(seed ^ 0x9a9e);
  const S = b.samples;
  const last = S.length - 90;
  const inAir: Vec3[] = [...b.reserved.map((r) => r.p), ...b.rides.flatMap((r) => r.pts)];
  const clear = (i: number, n: number) => {
    for (let j = i; j < i + n; j++) if (S[j].gap || Math.abs(S[j].k) > 0.012 || Math.abs(S[j].slope) > 0.3) return false;
    return true;
  };
  const quiet = (i: number, j: number) => !b.forks.some((f) => f.i0 - 6 < j && f.i1 + 6 > i) && !b.covers.some((c) => c.i0 - 4 < j && c.i1 + 4 > i) && !b.holes.some((h) => h.i0 < j && h.i1 > i) && ![...b.winds, ...b.belts].some((w) => w.i0 < j && w.i1 > i) && !b.discs.some((d) => d.idx - d.r < j && d.idx + d.r > i) && !b.walls.some((w) => w.i < j && w.i > i - 8) && !b.hazards.some((h) => h.to < j && h.idx > i) && !b.pads.some((p) => p.kind !== 'boost' && p.i0 < j && p.i1 > i);
  const path = (from: number, lat: number, to: number, kind: 'tube' | 'cannon', up = 0): Vec3[] => {
    const p = pointAt(S[from], lat);
    p.y += up;
    const q = pointAt(S[to]);
    // Pipes end in mid-air, so they never block the road they lead to.
    if (kind === 'tube') q.y += 5;
    const D = Math.hypot(q.x - p.x, q.z - p.z);
    let pts: Vec3[] = [];
    // Higher and higher until it clears every road and flight on the way.
    for (let high = kind === 'tube' ? 14 : 20 + D * 0.08; high < 90; high += 7) {
      pts = kind === 'tube' ? tubePath(p, S[from].heading, q, S[to].heading, high, rng.range(2, 4)) : shotPath(p, q, high, 80, 0.35);
      const mid = pts.slice(Math.floor(pts.length * 0.16) + 4, -Math.floor(pts.length * 0.16) - 1);
      const hits = (o: Vec3) => mid.some((m) => Math.abs(m.y - o.y) < 9 && (m.x - o.x) ** 2 + (m.z - o.z) ** 2 < 100);
      if (!S.some((s, i) => i % 4 === 0 && hits(s.p)) && !inAir.some((o, i) => i % 2 === 0 && hits(o))) break;
    }
    return pts;
  };
  const add = (from: number, to: number, kind: 'tube' | 'cannon', pts: Vec3[], hoops: Hoop[] = []): number => {
    inAir.push(...pts);
    b.rides.push({ kind, pts, hoops, side: rightOf(S[from].heading), spread: 0, s0: from, s1: to, yaw: S[to].heading });
    return b.rides.length - 1;
  };
  /** Seconds a good racer needs to reach each sample by road. */
  const byRoad = new Float64Array(S.length + 1);
  for (let i = 0; i < S.length; i++) byRoad[i + 1] = byRoad[i] + 1 / Math.min(CRUISE, CORNERING / Math.abs(S[i].k));
  for (const [k, r] of b.rides.entries()) {
    // Lifts side by side count once.
    if (k && b.rides[k - 1].s0 === r.s0) continue;
    const extra = r.pts.length * RIDE_STEP - (r.s1 - r.s0) / CRUISE;
    for (let i = r.s0 + 1; i <= S.length; i++) byRoad[i] += extra * Math.min(1, (i - r.s0) / (r.s1 - r.s0));
  }
  const landing = (j: number) => clear(j, 26) && quiet(j - 4, j + 12);
  /** A ride that comes out somewhere further on and saves between `lo` and `hi` seconds, or -1. */
  const shortcut = (from: number, lat: number, lo: number, hi: number, kind: 'tube' | 'cannon', up = 0): number => {
    const ends: number[] = [];
    for (let j = from + 60; j < Math.min(last, from + 460); j += 5) {
      const best = byRoad[j] - byRoad[from] - Math.hypot(S[j].p.x - S[from].p.x, S[j].p.z - S[from].p.z) / 75;
      if (best > lo && landing(j)) ends.push(j);
    }
    for (const to of rng.shuffle(ends).slice(0, 14)) {
      const pts = path(from, lat, to, kind, up);
      const saved = byRoad[to] - byRoad[from] - pts.length * RIDE_STEP;
      if (saved > lo && saved < hi) return add(from, to, kind, pts, up ? hoopsAt(pts, kind === 'tube' ? [0.02, 0.97] : [0.35, 0.65, 0.95], kind === 'tube' ? 2.3 : 3) : []);
    }
    return -1;
  };
  /** Somewhere to come out a little way back, or -1. */
  const behind = (from: number): number => {
    for (let j = from - 50; j > Math.max(20, from - 170); j -= 5) if (landing(j)) return j;
    return -1;
  };

  for (const m of b.mysteries) {
    // One pipe saves a few seconds, one hops just past the wall, and one goes back.
    const next = m + 16;
    const back = behind(m);
    const lucky = shortcut(m, -3, 1, 3, 'tube');
    const plain = (lat: number, to: number) => add(m, to, 'tube', path(m, lat, to, 'tube'));
    const rides = [lucky < 0 ? plain(-3, next) : lucky, plain(0, next), plain(3, back < 0 ? next : back)];
    // A ride keeps the ball where it went in, so any pipe can lead anywhere.
    // The outer two reach well past the edges, so nobody slips by.
    for (let k = 0; k < 3; k++) b.gates.push({ i0: m - 2, i1: m + 3, lat: (k - 1) * 10.5, halfWidth: k === 1 ? 1.5 : 9, rides, slot: k });
  }

  // The rest are secrets. They hang off the side of the road, where only a jump or a well aimed drop gets you in.
  const used = b.mysteries.slice();
  const spots = rng.shuffle(Array.from({ length: Math.floor((last - 70) / 5) }, (_, i) => 70 + i * 5));
  let made = 0;
  for (const i of spots) {
    if (made >= 3) break;
    if (used.some((u) => Math.abs(u - i) < 80) || S[i].hw > 7 || !clear(i - 46, 52) || !quiet(i - 50, i + 6)) continue;
    if (b.shortcuts.some((c) => i > c.from - 6 && i < c.off + 12)) continue;
    const up = made % 2 ? -4.2 : 2.8;
    const lat = rng.sign() * (S[i].hw + 4.2);
    const mouth = pointAt(S[i], lat);
    if (S.some((s, j) => Math.abs(j - i) > 24 && Math.abs(s.p.y - S[i].p.y) < 11 && (s.p.x - mouth.x) ** 2 + (s.p.z - mouth.z) ** 2 < 144)) continue;
    const ride = shortcut(i, lat, 0.7, 2.2, made > 1 ? 'cannon' : 'tube', up - 1.2);
    if (ride < 0) continue;
    b.gates.push({ i0: i - 3, i1: i + 3, lat, halfWidth: 1.2, up, rides: [ride], slot: 0 });
    used.push(i);
    made++;
  }
}

/** A checkpoint about every 110 m, wherever there is straight road with room to get going again. */
function checkpoints(b: Builder): number[] {
  const S = b.samples;
  const out: number[] = [];
  const last = S.length - HOME_STRAIGHT + 4;
  for (let i = 80; i < last - 60; i++) {
    if (S[i].strip || i - (out[out.length - 1] ?? 0) < MARK_EVERY || Math.abs(S[i].k) > 0.04 || Math.abs(S[i].slope) > 0.3) continue;
    if (b.forks.some((f) => i > f.i0 - 4 && i < f.i1 + 4) || b.covers.some((c) => i > c.i0 - 4 && i < c.i1 + 4)) continue;
    if (b.gaps.some((g) => i > g.i0 - 33 && i < g.i1 + 4) || b.hazards.some((h) => i > h.to - 8 && i < h.idx + 8) || b.holes.some((h) => i > h.i0 - 12 && i < h.i1 + 6) || b.walls.some((w) => i > w.i - 14 && i < w.i + 4)) continue;
    out.push(i);
  }
  out.push(last);
  return out;
}

export function generateTrack(seed: number): Track {
  for (let attempt = 0; ; attempt++) {
    const rng = new Rng(seed + attempt * 7919);
    const b = new Builder();
    const grid = new Map<string, number[]>();
    b.emit(40, { hw: 5.6 });
    b.pieces.push('straight');
    addToGrid(grid, b.samples, 0);

    let ok = true;
    for (const kind of planPieces(rng)) {
      let placed = false;
      for (let tries = 0; tries < 8 && !placed; tries++) {
        const save = b.mark();
        const n = b.samples.length;
        const r = b.reserved.length;
        addPiece(b, kind, rng);
        b.emit(6);
        if (collides(b.samples, n, grid) || blocked(b, n, r)) b.undo(save);
        else {
          addToGrid(grid, b.samples, n);
          placed = true;
        }
      }
      if (!placed && attempt < 40) {
        ok = false;
        break;
      }
    }
    const from = b.samples.length;
    b.emit(HOME_STRAIGHT, { hw: 5.6 });
    if ((!ok || collides(b.samples, from, grid) || blocked(b, from, b.reserved.length)) && attempt < 60) continue;
    addToGrid(grid, b.samples, from);
    return finishTrack(seed, b, grid);
  }
}

function finishTrack(seed: number, b: Builder, grid: Map<string, number[]>): Track {
  const mainLen = b.samples.length;
  addWarps(b, seed);
  const marks = checkpoints(b);
  scatterTraps(b, seed, marks);
  const strips = addStrips(b, grid);
  // Strips [1, 1 + b.strips.length) are the shortcuts.
  let next = 1 + b.strips.length;
  const forks: Fork[] = b.forks.map((f) => ({ i0: f.i0, i1: f.i1, ways: f.ways.map(() => next++) }));
  const s = b.samples;
  // Ease width changes so the road tapers instead of stepping.
  for (let i = 1; i < s.length; i++) if (!s[i].gap && !s[i - 1].gap) s[i].hw = Math.min(s[i].hw, s[i - 1].hw + 0.4);
  for (let i = s.length - 2; i >= 0; i--) if (!s[i].gap && !s[i + 1].gap) s[i].hw = Math.min(s[i].hw, s[i + 1].hw + 0.4);

  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of s) {
    const fx = Math.sin(a.heading);
    const fz = Math.cos(a.heading);
    const inv = 1 / Math.hypot(1, a.slope);
    a.t = { x: fx * inv, y: a.slope * inv, z: fz * inv };
    // Lean into bends.
    const bank = clamp(a.k * 7, -0.36, 0.36) * a.lean;
    const flat = { x: -fz, y: 0, z: fx };
    const up = {
      x: flat.y * a.t.z - flat.z * a.t.y,
      y: flat.z * a.t.x - flat.x * a.t.z,
      z: flat.x * a.t.y - flat.y * a.t.x,
    };
    const c = Math.cos(bank);
    const q = Math.sin(bank);
    a.r = { x: flat.x * c - up.x * q, y: flat.y * c - up.y * q, z: flat.z * c - up.z * q };
    a.n = { x: up.x * c + flat.x * q, y: up.y * c + flat.y * q, z: up.z * c + flat.z * q };
    minY = Math.min(minY, a.p.y);
    maxY = Math.max(maxY, a.p.y);
  }
  const track = {
    seed, samples: s, gaps: b.gaps, pads: b.pads, pieces: b.pieces, mainLen, strips, shortcuts: b.shortcuts,
    rides: b.rides, gates: b.gates, hazards: b.hazards, holes: b.holes, walls: b.walls, covers: b.covers, winds: b.winds, lifts: b.lifts, belts: b.belts, discs: b.discs, forks, checkpoints: marks,
    startIdx: 14, finishIdx: mainLen - 44, minY, maxY, grid,
  };
  return { ...track, crates: placeCrates(track, seed) };
}

/** The hole at this spot on the road, if there is one. */
export const holeAt = (track: Track, idx: number, lat: number): Hole | undefined => track.holes.find((h) => idx >= h.i0 && idx < h.i1 && lat > h.l0 && lat < h.l1);

export function projectAt(track: Track, i: number, p: Vec3): Projection {
  const S = track.samples;
  const a = S[i];
  const strip = track.strips[a.strip];
  const along = Math.sin(a.heading) * (p.x - a.p.x) + Math.cos(a.heading) * (p.z - a.p.z);
  const j = clamp(along >= 0 ? i + 1 : i - 1, strip.i0, strip.i1 - 1);
  const f = clamp(Math.abs(along), 0, 1);
  // Never blend across a lip: the road ends flat at the edge of a gap.
  const c = S[j].gap === a.gap ? S[j] : a;
  const mix = (u: Vec3, v: Vec3): Vec3 => ({ x: lerp(u.x, v.x, f), y: lerp(u.y, v.y, f), z: lerp(u.z, v.z, f) });
  const base =
    c === a
      ? { x: a.p.x + a.t.x * along, y: a.p.y + a.t.y * along, z: a.p.z + a.t.z * along }
      : mix(a.p, c.p);
  const n = mix(a.n, c.n);
  const r = mix(a.r, c.r);
  const t = mix(a.t, c.t);
  const dx = p.x - base.x;
  const dy = p.y - base.y;
  const dz = p.z - base.z;
  const lat = dx * r.x + dy * r.y + dz * r.z;
  const hw = lerp(a.hw, c.hw, f);
  return {
    idx: i,
    s: strip.s0 + ((i - strip.i0 + clamp(along, -1, 1)) * (strip.s1 - strip.s0)) / (strip.i1 - strip.i0),
    lat,
    d: dx * n.x + dy * n.y + dz * n.z,
    n, t, r, hw,
    over: !a.gap && Math.abs(lat) <= hw + 0.25 && Math.abs(along) < 1.5 && !holeAt(track, i, lat),
  };
}

/** Race progress at a sample, whichever strip it is on. */
export function progressAt(track: Track, idx: number): number {
  const st = track.strips[track.samples[idx].strip];
  return st.i0 ? st.s0 + ((idx - st.i0) * (st.s1 - st.s0)) / (st.i1 - st.i0) : idx;
}

/** At either end of a fork, the matching sample of every other way, `off` metres in from that end. */
export function sisters(track: Track, near: number): { fork: Fork; off: number; back: boolean; at: number[] } | null {
  const k = track.samples[near].strip;
  for (const fork of track.forks) {
    if (k ? !fork.ways.includes(k) : near < fork.i0 - 12 || near > fork.i1 + 8) continue;
    const [i0, i1] = k ? [track.strips[k].i0, track.strips[k].i1 - 1] : [fork.i0, fork.i1];
    const back = near - i0 > i1 - near;
    const off = back ? i1 - near : near - i0;
    if (off >= LEVEL) return null;
    const rest = fork.ways.filter((w) => w !== k).map((w) => (back ? track.strips[w].i1 - 1 - off : track.strips[w].i0 + off));
    return { fork, off, back, at: k ? [back ? fork.i1 - off : fork.i0 + off, ...rest] : rest };
  }
  return null;
}

/** Nearest road position to `p`, looking only near the last known index on the same strip, or on any way of a fork close to its ends. */
export function project(track: Track, near: number, p: Vec3): Projection {
  const S = track.samples;
  let best = near;
  let bestD = Infinity;
  const search = (at: number, k: number) => {
    const strip = track.strips[k];
    const hi = Math.min(strip.i1 - 1, at + 12);
    for (let i = Math.max(strip.i0, at - 8); i <= hi; i++) {
      const q = S[i].p;
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < bestD - 1e-9) {
        bestD = d;
        best = i;
      }
    }
  };
  const other = track.forks.length ? sisters(track, near) : null;
  search(near, S[near].strip);
  if (other) {
    const ways = S[near].strip ? [0, ...other.fork.ways.filter((w) => w !== S[near].strip)] : other.fork.ways;
    other.at.forEach((at, i) => search(at, ways[i]));
  }
  return projectAt(track, best, p);
}

/** Highest road under `p` anywhere on the course, or null over open air. */
export function roadBelow(track: Track, p: Vec3, maxDrop = Infinity): Projection | null {
  let best: Projection | null = null;
  const near = new Map<number, { i: number; d: number }>();
  forNear(track.grid, p.x, p.z, 2, (i) => {
    const q = track.samples[i];
    if (q.gap || q.p.y > p.y + 2) return;
    const d = (q.p.x - p.x) ** 2 + (q.p.z - p.z) ** 2;
    // Separate decks by height so stacked road is tested one deck at a time.
    const deck = Math.round(q.p.y / 6) + q.strip * 10000;
    const cur = near.get(deck);
    if (!cur || d < cur.d) near.set(deck, { i, d });
  });
  for (const { i } of near.values()) {
    const pr = projectAt(track, i, p);
    if (pr.over && pr.d > -0.5 && pr.d < maxDrop && (!best || pr.d < best.d)) best = pr;
  }
  return best;
}

/** The next gap on this same road. */
export const nextGap = (track: Track, idx: number): Gap | undefined => {
  const strip = track.strips[track.samples[idx].strip];
  return track.gaps.find((g) => g.i1 > idx && g.i0 >= strip.i0 && g.i1 <= strip.i1);
};
