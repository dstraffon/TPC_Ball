import { Rng } from './rng';
import { Vec3, clamp, lerp, smooth, wrapAngle } from './vec';

/**
 * A track is a centreline sampled every metre (measured horizontally). Each
 * sample carries its own surface frame, so hills, banking and spirals all go
 * through the same collision code. Samples inside a gap have no road but still
 * exist, which keeps "progress along the track" defined while a ball is in the air.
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
}

export type GapKind = 'hop' | 'ramp' | 'drop' | 'bounce';
export interface Gap {
  i0: number;
  i1: number;
  kind: GapKind;
}
export interface Pad {
  kind: 'boost' | 'bounce';
  i0: number;
  i1: number;
  lat: number;
  halfWidth: number;
  /** Bounce pads throw the ball along a fixed arc. */
  up: number;
  forward: number;
}

export type PieceKind =
  | 'straight' | 'curve' | 'sbend' | 'climb' | 'descent' | 'hills'
  | 'narrow' | 'hop' | 'ramp' | 'drop' | 'bounce' | 'spiral';

export interface Track {
  seed: number;
  samples: Sample[];
  gaps: Gap[];
  pads: Pad[];
  pieces: PieceKind[];
  startIdx: number;
  finishIdx: number;
  minY: number;
  maxY: number;
  grid: Map<string, number[]>;
}

export interface Projection {
  idx: number;
  /** Index plus fraction, used as race progress. */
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

export const GRAVITY = 30;
const CELL = 8;
const TARGET_LENGTH = 1000;
/** Vertical room needed where the road crosses itself. */
const CLEARANCE = 8;

interface Cursor {
  x: number;
  y: number;
  z: number;
  heading: number;
}

class Builder {
  samples: Sample[] = [];
  gaps: Gap[] = [];
  pads: Pad[] = [];
  pieces: PieceKind[] = [];
  cur: Cursor = { x: 0, y: 0, z: 0, heading: 0 };

  emit(
    length: number,
    o: {
      k?: (u: number) => number;
      slope?: (u: number) => number;
      hw?: number;
      gap?: boolean;
      rail?: 'L' | 'R' | 'both';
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
        hw: o.hw ?? 4.6,
        gap: !!o.gap,
        railL: o.rail === 'L' || o.rail === 'both',
        railR: o.rail === 'R' || o.rail === 'both',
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
}

/** Curvature that eases in and out and turns through `angle` in total. */
const bend = (angle: number, length: number) => (u: number) => {
  const ease = 0.22;
  const shape = u < ease ? smooth(u / ease) : u > 1 - ease ? smooth((1 - u) / ease) : 1;
  return (angle / length) * (shape / (1 - ease));
};
/** Slope that starts and ends level and climbs `h` in total. */
const rise = (h: number, length: number) => (u: number) => (h / length) * (Math.PI / 2) * Math.sin(Math.PI * u);

function addPiece(b: Builder, kind: PieceKind, rng: Rng) {
  const start = b.samples.length;
  // Turn back towards the main direction once the road has swung too far.
  const turnDir = (angle: number) => {
    const h = wrapAngle(b.cur.heading);
    const s = rng.sign();
    return Math.abs(h - s * angle) > 1.5 ? (h > 0 ? 1 : -1) : s;
  };
  const boost = (at: number, lat: number) =>
    b.pads.push({ kind: 'boost', i0: start + at, i1: start + at + 5, lat, halfWidth: 1.5, up: 0, forward: 0 });

  switch (kind) {
    case 'straight':
      b.emit(26, {});
      if (rng.chance(0.6)) boost(10, rng.range(-2.4, 2.4));
      break;
    case 'curve': {
      const a = rng.range(0.7, 1.5);
      const L = a * rng.range(26, 38);
      const dir = turnDir(a);
      b.emit(L, { k: bend(dir * a, L), slope: rise(rng.range(-3, 3), L) });
      break;
    }
    case 'sbend': {
      const a = rng.range(0.6, 0.95);
      const L = a * rng.range(27, 34);
      const dir = rng.sign();
      b.emit(L, { k: bend(dir * a, L), hw: 4.2 });
      b.emit(L * 2, { k: bend(-dir * a * 2, L * 2), hw: 4.2 });
      b.emit(L, { k: bend(dir * a, L), hw: 4.2 });
      break;
    }
    case 'climb':
      b.emit(50, { slope: rise(rng.range(7, 11), 50) });
      boost(4, rng.range(-1.5, 1.5));
      break;
    case 'descent':
      b.emit(50, { slope: rise(-rng.range(7, 12), 50), hw: 4.8 });
      break;
    case 'hills': {
      const waves = rng.int(2, 3);
      const L = waves * 26;
      const amp = rng.range(0.24, 0.32);
      b.emit(L, { slope: (u) => amp * Math.sin(u * waves * Math.PI * 2) });
      break;
    }
    case 'narrow': {
      const L = rng.range(36, 48);
      const a = rng.range(0.3, 0.6) * turnDir(0.6);
      b.emit(L, { hw: 2.7, k: bend(a, L) });
      break;
    }
    case 'hop':
      b.emit(24);
      b.gap(rng.range(9, 11.5), rng.range(-0.6, 0.6), 'hop');
      b.emit(20);
      break;
    case 'ramp': {
      b.emit(16);
      const lip = rng.range(0.26, 0.34);
      b.emit(14, { slope: (u) => lip * smooth(Math.min(1, u * 1.3)) });
      b.gap(rng.range(10, 13), -rng.range(1, 3), 'ramp');
      b.emit(28, { hw: 5.2 });
      break;
    }
    case 'drop':
      b.emit(20);
      b.gap(6, -rng.range(6, 10), 'drop');
      b.emit(30, { hw: 5.4 });
      break;
    case 'bounce': {
      b.emit(20);
      const L = 18;
      const h = rng.range(6.5, 10);
      const forward = 24;
      const t = L / forward;
      const i = b.samples.length;
      b.pads.push({
        kind: 'bounce', i0: i - 5, i1: i, lat: 0, halfWidth: 9,
        up: (h + 2.5) / t + (GRAVITY / 2) * t, forward,
      });
      b.gap(L, h, 'bounce');
      b.emit(34, { hw: 5.6 });
      break;
    }
    case 'spiral': {
      const dir = rng.sign();
      const L = Math.round(Math.PI * 2 * rng.range(17, 20));
      const h = rng.range(12, 14) * (rng.chance(0.6) ? -1 : 1);
      // A rail on the outside; the inside is open for anyone brave enough.
      b.emit(L, { k: bend(dir * Math.PI * 2, L), slope: rise(h, L), hw: 4.4, rail: dir > 0 ? 'L' : 'R' });
      break;
    }
  }
  b.pieces.push(kind);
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

function planPieces(rng: Rng): PieceKind[] {
  // One of each signature piece on every course, then extras for length.
  const bag: PieceKind[] = [
    'curve', 'curve', 'curve', 'sbend', 'climb', 'hop', 'hop', 'ramp', 'drop', 'bounce', 'spiral', 'hills', 'narrow',
  ];
  const extras: PieceKind[] = ['curve', 'curve', 'climb', 'descent', 'hop', 'ramp', 'drop', 'bounce', 'hills', 'narrow', 'sbend', 'spiral'];
  bag.push(...rng.shuffle(extras).slice(0, 6));
  const pool = rng.shuffle(bag);
  // No piece twice in a row.
  for (let i = 1; i < pool.length; i++) {
    if (pool[i] !== pool[i - 1]) continue;
    const j = pool.findIndex((p, q) => q > i && p !== pool[i]);
    if (j > 0) [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function generateTrack(seed: number): Track {
  for (let attempt = 0; ; attempt++) {
    const rng = new Rng(seed + attempt * 7919);
    const b = new Builder();
    const grid = new Map<string, number[]>();
    b.emit(36, { hw: 5.6 });
    b.pieces.push('straight');
    addToGrid(grid, b.samples, 0);

    let ok = true;
    for (const kind of planPieces(rng)) {
      if (b.samples.length > TARGET_LENGTH) break;
      let placed = false;
      for (let tries = 0; tries < 8 && !placed; tries++) {
        const save = { n: b.samples.length, g: b.gaps.length, p: b.pads.length, k: b.pieces.length, cur: { ...b.cur } };
        addPiece(b, kind, rng);
        b.emit(6);
        if (collides(b.samples, save.n, grid)) {
          b.samples.length = save.n;
          b.gaps.length = save.g;
          b.pads.length = save.p;
          b.pieces.length = save.k;
          b.cur = save.cur;
        } else {
          addToGrid(grid, b.samples, save.n);
          placed = true;
        }
      }
      if (!placed && attempt < 40) {
        ok = false;
        break;
      }
    }
    const from = b.samples.length;
    b.emit(64, { hw: 5.6 });
    if ((!ok || collides(b.samples, from, grid)) && attempt < 60) continue;
    addToGrid(grid, b.samples, from);
    return finishTrack(seed, b, grid);
  }
}

function finishTrack(seed: number, b: Builder, grid: Map<string, number[]>): Track {
  const s = b.samples;
  // Ease width changes so the road tapers instead of stepping.
  for (let i = 1; i < s.length; i++) if (!s[i].gap && !s[i - 1].gap) s[i].hw = Math.min(s[i].hw, s[i - 1].hw + 0.18);
  for (let i = s.length - 2; i >= 0; i--) if (!s[i].gap && !s[i + 1].gap) s[i].hw = Math.min(s[i].hw, s[i + 1].hw + 0.18);

  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of s) {
    const fx = Math.sin(a.heading);
    const fz = Math.cos(a.heading);
    const inv = 1 / Math.hypot(1, a.slope);
    a.t = { x: fx * inv, y: a.slope * inv, z: fz * inv };
    // Lean into bends.
    const bank = clamp(a.k * 7, -0.36, 0.36);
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
  return {
    seed, samples: s, gaps: b.gaps, pads: b.pads, pieces: b.pieces,
    startIdx: 14, finishIdx: s.length - 44, minY, maxY, grid,
  };
}

export function projectAt(track: Track, i: number, p: Vec3): Projection {
  const S = track.samples;
  const a = S[i];
  const along = Math.sin(a.heading) * (p.x - a.p.x) + Math.cos(a.heading) * (p.z - a.p.z);
  const j = clamp(along >= 0 ? i + 1 : i - 1, 0, S.length - 1);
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
    s: i + clamp(along, -1, 1),
    lat,
    d: dx * n.x + dy * n.y + dz * n.z,
    n, t, r, hw,
    over: !a.gap && Math.abs(lat) <= hw + 0.25 && Math.abs(along) < 1.5,
  };
}

/** Nearest road position to `p`, looking only near the last known index. */
export function project(track: Track, near: number, p: Vec3): Projection {
  const S = track.samples;
  let best = clamp(near, 0, S.length - 1);
  let bestD = Infinity;
  const lo = Math.max(0, near - 8);
  const hi = Math.min(S.length - 1, near + 12);
  for (let i = lo; i <= hi; i++) {
    const q = S[i].p;
    const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return projectAt(track, best, p);
}

/** Highest road under `p` anywhere on the course, or null over open air. */
export function roadBelow(track: Track, p: Vec3, maxDrop = Infinity): Projection | null {
  let best: Projection | null = null;
  const near = new Map<number, { i: number; d: number }>();
  forNear(track.grid, p.x, p.z, 1, (i) => {
    const q = track.samples[i];
    if (q.gap || q.p.y > p.y + 2) return;
    const d = (q.p.x - p.x) ** 2 + (q.p.z - p.z) ** 2;
    // Separate decks by height so stacked road is tested one deck at a time.
    const deck = Math.round(q.p.y / 6);
    const cur = near.get(deck);
    if (!cur || d < cur.d) near.set(deck, { i, d });
  });
  for (const { i } of near.values()) {
    const pr = projectAt(track, i, p);
    if (pr.over && pr.d > -0.5 && pr.d < maxDrop && (!best || pr.d < best.d)) best = pr;
  }
  return best;
}

export const nextGap = (track: Track, idx: number): Gap | undefined => track.gaps.find((g) => g.i1 > idx);
