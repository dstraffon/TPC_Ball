import { Rng } from './rng';
import { Hazard, HazardKind } from './toys';
import { Sample, Track } from './track';
import { Vec3, addScaled, clamp, dot, v3 } from './vec';

/**
 * The platform a battle is fought on: a round floor at y = 0 that loses its outer
 * ring every so often, with blocks to hide behind and things that swing, spin and
 * stomp. The hazards are the ones from the race courses. They stand on a make-believe
 * track with one sample for each, so the same code moves and draws them.
 */
export interface Block {
  kind: 'wall' | 'deck' | 'ramp';
  /** Its middle, which way it faces, and how steeply it climbs that way. */
  p: Vec3;
  yaw: number;
  pitch: number;
  /** Half its width, height and length. */
  half: Vec3;
}

export interface Arena {
  name: string;
  /** Outer edge of each ring, largest first. The last one never falls. */
  rings: number[];
  /** Radius of the hole in the middle, or 0. */
  hole: number;
  blocks: Block[];
  track: Track;
}

export const RINGS = [41, 32.5, 25, 17];
/** When each ring but the last drops away, in seconds. */
export const DROPS = [32, 50, 68];
/** How long a ring blinks before it goes. */
export const WARNING = 4;
export const FLOOR_THICK = 1.6;

/** Which way a block's width, height and length run. */
export function axes(b: Block): { r: Vec3; n: Vec3; t: Vec3 } {
  const [s, c, sp, cp] = [Math.sin(b.yaw), Math.cos(b.yaw), Math.sin(b.pitch), Math.cos(b.pitch)];
  return { r: v3(-c, 0, s), n: v3(-s * sp, cp, -c * sp), t: v3(s * cp, sp, c * cp) };
}

/** The nearest bit of surface to a point: which way it faces and how far off it is, negative when inside. */
export interface Touch {
  n: Vec3;
  d: number;
}

export function touchBlock(b: Block, p: Vec3): Touch {
  const { r, n, t } = axes(b);
  const q = v3(p.x - b.p.x, p.y - b.p.y, p.z - b.p.z);
  const [x, y, z] = [dot(q, r), dot(q, n), dot(q, t)];
  const [dx, dy, dz] = [x - clamp(x, -b.half.x, b.half.x), y - clamp(y, -b.half.y, b.half.y), z - clamp(z, -b.half.z, b.half.z)];
  const d = Math.hypot(dx, dy, dz);
  const out = v3();
  if (d > 1e-6) {
    addScaled(out, r, dx / d);
    addScaled(out, n, dy / d);
    addScaled(out, t, dz / d);
    return { n: out, d };
  }
  // Inside: the shortest way out, but never down through the floor.
  const [ox, oy, oz] = [b.half.x - Math.abs(x), b.half.y - y, b.half.z - Math.abs(z)];
  if (oy <= ox && oy <= oz) return { n, d: -oy };
  if (ox <= oz) addScaled(out, r, Math.sign(x) || 1);
  else addScaled(out, t, Math.sign(z) || 1);
  return { n: out, d: -Math.min(ox, oz) };
}

export function touchFloor(radius: number, hole: number, p: Vec3): Touch {
  const rho = Math.hypot(p.x, p.z) || 1e-6;
  const edge = clamp(rho, hole, radius);
  if (edge === rho && p.y > -FLOOR_THICK) return { n: v3(0, 1, 0), d: p.y };
  const [out, up] = [rho - edge, p.y - clamp(p.y, -FLOOR_THICK, 0)];
  const d = Math.hypot(out, up) || 1e-6;
  return { n: v3((p.x / rho) * (out / d), up / d, (p.z / rho) * (out / d)), d };
}

/** Distance from the middle to the far side of a block. */
export const extent = (b: Block) => Math.hypot(b.p.x, b.p.z) + Math.hypot(b.half.x, b.half.z) * 0.8;

/** The same for a hazard. Only a sweeper reaches further than the spot it stands on. */
export function hazardExtent(track: Track, h: Hazard): number {
  const s = track.samples[h.idx];
  return Math.hypot(s.p.x + s.r.x * h.lat, s.p.z + s.r.z * h.lat) + (h.kind === 'sweeper' ? s.hw - 0.4 : 0.5);
}
/** Things go down with the first ring that leaves them hanging over the edge. */
export const fits = (reach: number, radius: number) => reach <= radius + 0.5;
/** When something reaching this far out loses its footing, or never. */
export const dropTime = (reach: number) => DROPS.find((_, k) => !fits(reach, RINGS[k + 1])) ?? Infinity;

const polar = (r: number, a: number, y = 0) => v3(Math.sin(a) * r, y, Math.cos(a) * r);
const TAU = Math.PI * 2;
/** The plans below were drawn for a platform this much smaller. */
const SPREAD = 1.1;

class Builder {
  blocks: Block[] = [];
  hazards: Hazard[] = [];
  samples: Sample[] = [];

  constructor(readonly rng: Rng, reach = RINGS[0]) {
    // Something for the scenery to stand clear of.
    for (let r = 2; r <= reach; r += 3) {
      const n = Math.max(3, Math.round((TAU * r) / 3));
      for (let k = 0; k < n; k++) this.anchor(polar(r, (k * TAU) / n), (k * TAU) / n, 4);
    }
  }

  anchor(p: Vec3, heading: number, hw: number): number {
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    this.samples.push({ p, heading, slope: 0, k: 0, t: v3(s, 0, c), r: v3(-c, 0, s), n: v3(0, 1, 0), hw, gap: false, railL: false, railR: false, strip: 0, lean: 1 });
    return this.samples.length - 1;
  }

  hazard(kind: HazardKind, p: Vec3, speed = 0, { heading = 0, hw = 4, lat = 0, phase = this.rng.range(0, TAU) } = {}) {
    const idx = this.anchor(p, heading, hw);
    this.hazards.push({ kind, idx, to: idx, lat, speed, phase });
  }

  ring(n: number, r: number, turn: number, f: (p: Vec3, a: number, k: number) => void) {
    for (let k = 0; k < n; k++) f(polar(r * SPREAD, turn + (k * TAU) / n), turn + (k * TAU) / n, k);
  }

  bumpers(n: number, r: number, turn: number) {
    this.ring(n, r, turn, (p) => this.hazard('bumper', p));
  }

  wall(p: Vec3, yaw: number, width: number, height = 2.2) {
    this.blocks.push({ kind: 'wall', p: { ...p, y: p.y + height / 2 }, yaw, pitch: 0, half: v3(width / 2, height / 2, 0.7) });
  }

  /** A square deck with a ramp up each side. */
  hill(half: number, high: number, run: number, turn: number) {
    this.blocks.push({ kind: 'deck', p: v3(0, high / 2, 0), yaw: turn, pitch: 0, half: v3(half, high / 2, half) });
    for (let k = 0; k < 4; k++) {
      const a = turn + (k * TAU) / 4;
      const pitch = Math.atan2(high, run);
      const ramp: Block = { kind: 'ramp', p: polar(half + run / 2, a, high / 2), yaw: a + Math.PI, pitch, half: v3(half * 0.62, 0.4, Math.hypot(high, run) / 2) };
      addScaled(ramp.p, axes(ramp).n, -ramp.half.y);
      this.blocks.push(ramp);
    }
  }
}

const PLANS: { name: string; hole?: number; build: (b: Builder, turn: number) => void }[] = [
  {
    name: 'Pinball Table',
    build(b, turn) {
      b.bumpers(3, 6.5, turn);
      b.bumpers(5, 16.5, turn + 0.4);
      b.bumpers(4, 25.5, turn + 0.9);
      b.ring(4, 25.5, turn + 0.1, (p, a) => b.wall(p, a, 6));
    },
  },
  {
    name: 'The Blender',
    build(b, turn) {
      b.hazard('sweeper', v3(), 1.35 * b.rng.sign(), { hw: 11.5 });
      b.ring(3, 24, turn, (p) => b.hazard('sweeper', p, 1.9 * b.rng.sign(), { hw: 6.5 }));
      b.bumpers(3, 17, turn + 0.52);
      b.bumpers(3, 28, turn + TAU / 6);
    },
  },
  {
    name: 'King of the Hill',
    build(b, turn) {
      b.hill(5, 2.8, 7.5, turn);
      b.hazard('wrecker', v3(0, 2.8, 0), 1.5, { heading: turn + TAU / 8, hw: RINGS[0] });
      b.ring(4, 19, turn + TAU / 8, (p, a) => b.wall(p, a, 5));
      b.bumpers(4, 27, turn);
    },
  },
  {
    name: 'The Doughnut',
    hole: 6.5,
    build(b, turn) {
      for (const side of [-1, 1]) {
        const d = side * 15 * SPREAD;
        const phase = b.rng.range(0, TAU);
        for (const lat of [-9, 9]) b.hazard('stomper', polar(d, turn), 1.7, { heading: turn, hw: Math.sqrt(RINGS[0] ** 2 - d * d), lat, phase: phase + lat });
      }
      b.bumpers(4, 22.5, turn);
      b.ring(6, 10.5, turn + 0.3, (p, a, k) => k % 2 && b.hazard('bumper', p, 0, { heading: a }));
    },
  },
  {
    name: 'Geyser Gardens',
    build(b, turn) {
      b.ring(3, 7, turn, (p) => b.hazard('geyser', p, 1.5));
      b.ring(5, 15.5, turn + 0.6, (p) => b.hazard('geyser', p, 1.2));
      b.ring(5, 15.5, turn + 0.6 + TAU / 10, (p, a) => b.wall(p, a + TAU / 4, 6));
      b.ring(5, 25.5, turn, (p, a, k) => (k % 2 ? b.wall(p, a, 6) : b.hazard('geyser', p, 1.3)));
    },
  },
];
export const ARENAS = PLANS.map((p) => p.name);

const trackOf = (seed: number, b: Builder): Track => {
  const n = b.samples.length;
  return {
    seed, samples: b.samples, mainLen: n, strips: [{ i0: 0, i1: n, s0: 0, s1: n }], shortcuts: [], rides: [], gates: [], hazards: b.hazards, holes: [], crates: [], walls: [], covers: [], winds: [], forks: [], lifts: [], belts: [], discs: [],
    gaps: [], pads: [], pieces: [], checkpoints: [], startIdx: 0, finishIdx: n - 1, minY: 0, maxY: 0, grid: new Map(),
  };
};
/** An empty platform, for the scenery of a mini game to stand clear of. */
export const bareTrack = (seed: number, reach: number) => trackOf(seed, new Builder(new Rng(seed), reach));

export function makeArena(seed: number, which = new Rng(seed ^ 0xa7e4a).int(0, PLANS.length - 1)): Arena {
  const rng = new Rng(seed ^ 0x3c6ef);
  const plan = PLANS[which % PLANS.length];
  const b = new Builder(rng);
  plan.build(b, rng.range(0, TAU));
  return { name: plan.name, rings: RINGS, hole: plan.hole ?? 0, blocks: b.blocks, track: trackOf(seed, b) };
}
