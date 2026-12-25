import type { Sample } from './track';
import { Vec3, clamp, dot, len, lerp, smooth, v3 } from './vec';

/**
 * The silly parts of a course: rides that carry a ball along a fixed path, the
 * gates that start them, and things that swing, spin and roll in the way.
 * All of it depends only on the track and the race clock, so every player's
 * copy of a race agrees without sending anything.
 */

export type RideKind = 'loop' | 'cannon' | 'jump' | 'tube';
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
}

/** A stretch of road that sends whoever touches it on a ride. */
export interface Gate {
  i0: number;
  i1: number;
  lat: number;
  halfWidth: number;
  /** Indices into `Track.rides`. With more than one, they take turns. */
  rides: number[];
  /** Mystery pipes stand side by side and are never on the same ride. */
  slot: number;
}

export type HazardKind = 'bumper' | 'wrecker' | 'sweeper' | 'boulder';
export interface Hazard {
  kind: HazardKind;
  /** Main road sample it stands on, and for boulders the one it rolls to. */
  idx: number;
  to: number;
  lat: number;
  /** Radians, or metres for boulders, a second. */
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

const spot = (s: Sample, lat: number, up: number): Vec3 =>
  v3(s.p.x + s.r.x * lat + s.n.x * up, s.p.y + s.r.y * lat + s.n.y * up, s.p.z + s.r.z * lat + s.n.z * up);

/** Where a hazard is at `time`. */
export function bodyOf(S: Sample[], h: Hazard, time: number): Body {
  const s = S[h.idx];
  switch (h.kind) {
    case 'bumper': return { a: spot(s, h.lat, 0), b: spot(s, h.lat, 1.6), r: 1.25 };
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
    case 'boulder': {
      const span = h.idx - h.to;
      const u = (((h.phase + time * h.speed) % span) + span) % span;
      // Grows out of the ground at one end and shrinks away at the other.
      const r = 2.3 * clamp(Math.min(u, span - u) / 6, 0.05, 1);
      const i = Math.min(S.length - 2, Math.floor(h.idx - u));
      const f = h.idx - u - i;
      const p = spot(S[i], h.lat, r);
      const q = spot(S[i + 1], h.lat, r);
      const c = v3(lerp(p.x, q.x, f), lerp(p.y, q.y, f), lerp(p.z, q.z, f));
      return { a: c, b: c, r };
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

/** `turns` loops side by side, each `ahead` further on and `across` further over. */
export function loopPath(p: Vec3, heading: number, R: number, turns: number, ahead: number, across: number): Vec3[] {
  const f = forward(heading);
  const r = rightOf(heading);
  return paced((u) => {
    const a = u * turns * Math.PI * 2;
    const z = R * Math.sin(a) + ahead * turns * u;
    const x = across * turns * u;
    return v3(p.x + f.x * z + r.x * x, p.y + 1 + R * (1 - Math.cos(a)), p.z + f.z * z + r.z * x);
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
