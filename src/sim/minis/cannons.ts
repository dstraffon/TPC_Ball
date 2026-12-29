import { Ball } from '../race';
import { Rng } from '../rng';
import { Vec3, addScaled, v3 } from '../vec';
import { Brain, Mini, Wish } from './base';

/** Cannon Alley: cannons all around take aim, then fire straight across. */
export const LANES = 8;
export const LANE_GAP = 3.1;
export const SHOT_R = 0.95;
/** How long a cannon glows before it fires. */
export const AIMING = 1.05;
export const MUZZLE = 16;
const HALF = 12.5;

export interface Shot {
  /** Which side it stands on: 0 to 3, going round. */
  side: number;
  lane: number;
  at: number;
  speed: number;
}
/** Which way shots from each side fly. */
export const HEADINGS = [v3(0, 0, 1), v3(-1, 0, 0), v3(0, 0, -1), v3(1, 0, 0)];
export const laneOffset = (lane: number) => (lane - (LANES - 1) / 2) * LANE_GAP;
/** Where a shot is `d` metres out of its cannon. */
export function shotAt(s: Shot, d: number): Vec3 {
  const h = HEADINGS[s.side];
  const o = laneOffset(s.lane);
  return v3(h.x * (d - MUZZLE) + h.z * o, SHOT_R, h.z * (d - MUZZLE) + h.x * o);
}

export class Cannons extends Mini {
  readonly kind = 'last';
  /** Everything that will be fired, in order. The same for everyone, from the seed. */
  readonly shots: Shot[] = [];

  constructor(seed: number, players = 4) {
    super(seed, players, { half: HALF }, 3, 7);
    const rng = new Rng(seed ^ 0xca9707);
    let side = rng.int(0, 3);
    for (let t = 1.6, n = 0; t < 95; n++, t += Math.max(0.3, 1.5 - t * 0.03)) {
      side = (side + rng.int(1, 3)) % 4;
      const speed = 15 + Math.min(17, t * 0.36);
      const fire = (lane: number, late = 0) => this.shots.push({ side, lane, at: t + late, speed });
      // One, then a few, then whole rows with a gap in them.
      if (n % 5 === 4 && t > 9) {
        const gap = rng.int(0, LANES - 2);
        for (let l = 0; l < LANES; l++) if (l !== gap && l !== gap + 1) fire(l);
        t += 0.5;
      } else if (n % 5 === 2 && t > 16) {
        const from = rng.chance(0.5);
        for (let l = 0; l < LANES; l++) fire(from ? l : LANES - 1 - l, l * 0.14);
        t += 0.7;
      } else for (const l of rng.shuffle(Array.from({ length: LANES }, (_, i) => i)).slice(0, 1 + Math.min(4, Math.floor(t / 9)))) fire(l);
    }
    this.shots.sort((a, b) => a.at - b.at);
  }

  /** Shots being aimed or in the air. */
  get live(): Shot[] {
    return this.shots.filter((s) => s.at - AIMING < this.time && (this.time - s.at) * s.speed < MUZZLE * 2 + 6);
  }

  protected play(dt: number) {
    let bang = false;
    for (const s of this.live) {
      const t = this.time - s.at;
      if (t < 0) continue;
      bang ||= t < dt;
      const p = shotAt(s, t * s.speed);
      const h = HEADINGS[s.side];
      for (const b of this.balls) {
        if (b.state !== 'racing' || b.shieldT > 0 || b.reelT > 0.6) continue;
        if (Math.hypot(b.p.x - p.x, b.p.y - p.y, b.p.z - p.z) > b.stats.radius + SHOT_R) continue;
        b.v = v3(h.x * 21, 8, h.z * 21);
        addScaled(b.v, v3(h.z, 0, h.x), ((b.p.x - p.x) * h.z + (b.p.z - p.z) * h.x) * 5);
        b.grounded = false;
        b.reelT = 0.95;
        this.events.push({ type: 'bonk', ball: b.id, kind: 'boulder', p: { ...p } });
      }
    }
    if (bang) this.events.push({ type: 'mini', what: 'fire', ball: -1, p: v3() });
  }

  /** How soon something would hit a ball standing here, up to 1.4 seconds ahead. */
  private danger(x: number, z: number, wide: number): number {
    let soon = Infinity;
    for (const s of this.live) {
      const h = HEADINGS[s.side];
      if (Math.abs(x * h.z + z * h.x - laneOffset(s.lane)) > wide) continue;
      const when = s.at + (x * h.x + z * h.z + MUZZLE) / s.speed - this.time;
      if (when > -0.08) soon = Math.min(soon, when);
    }
    return soon < 1.4 ? soon : Infinity;
  }

  think(b: Ball, brain: Brain): Wish {
    const now = this.danger(b.p.x, b.p.z, 2.1);
    if (brain.t <= 0) {
      brain.t = brain.react * brain.rng.range(0.4, 0.8);
      brain.wrong = brain.rng.chance(brain.slip);
      let best = -Infinity;
      for (let k = 0; k < 17; k++) {
        const a = (k * Math.PI) / 4;
        const d = k === 16 ? 0 : k < 8 ? 2.6 : 5;
        const p = v3(b.p.x + Math.sin(a) * d, 0, b.p.z + Math.cos(a) * d);
        if (Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF - 1.6) continue;
        const s = Math.min(this.danger(p.x, p.z, 2.3), 1.5) * 4 - d * 0.18 - Math.hypot(p.x, p.z) * 0.07 + brain.rng.range(0, 0.4 + brain.slip * 4);
        if (s > best) {
          best = s;
          brain.goal = p;
        }
      }
    }
    // Out of time to roll clear: over the top.
    return { to: brain.wrong ? null : brain.goal, jump: b.grounded && now < 0.36 && now > 0.1 && brain.rng.chance(0.12 - brain.slip * 0.4) };
  }
}
