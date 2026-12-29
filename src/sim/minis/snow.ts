import { Ball } from '../race';
import { Vec3, addScaled, v3, wrapAngle } from '../vec';
import { Brain, Mini, Wish, flat } from './base';

/** Snowball Fight: the space bar throws instead of jumping. A hit is a point, and being hit costs one. */
export const SNOW_R = 0.5;
const SPEED = 27;
const RELOAD = 0.5;
const FLIES = 0.85;
/** Throws bend this far towards whoever is nearly in front, in radians. */
const HELP = 0.4;
export const SNOW_POSTS = [[0, 0, 1.7], [-9.6, -4.5, 1.2], [9.6, 4.5, 1.2], [4.5, -9.6, 1.2], [-4.5, 9.6, 1.2]].map(([x, z, r]) => ({ x, z, r }));

export interface Snowball {
  id: number;
  owner: number;
  p: Vec3;
  v: Vec3;
  ttl: number;
}

export class Snow extends Mini {
  readonly kind = 'score';
  readonly limit = 45;
  readonly behind = true;
  flying: Snowball[] = [];
  /** Seconds until each ball can throw again. */
  reload = this.balls.map(() => 0);
  private thrown = 0;

  constructor(seed: number, players = 4) {
    super(seed, players, { half: 17.5, walls: true, posts: SNOW_POSTS }, 1, 20);
  }

  protected packGame() {
    return [this.thrown, ...this.reload, this.flying.length, ...this.flying.flatMap((s) => [s.id, s.owner, s.p.x, s.p.y, s.p.z, s.v.x, s.v.z, s.ttl])];
  }
  protected unpackGame(next: () => number) {
    this.thrown = next();
    this.reload = this.reload.map(next);
    this.flying = Array.from({ length: next() }, () => ({ id: next(), owner: next(), p: v3(next(), next(), next()), v: v3(next(), 0, next()), ttl: next() }));
  }

  /** Who a throw would bend towards, and which way that is. */
  private mark(b: Ball): { yaw: number; far: number } | null {
    let best: { yaw: number; far: number } | null = null;
    for (const o of this.balls) {
      if (o === b || o.state !== 'racing') continue;
      const far = flat(o.p, b.p);
      const lead = far / SPEED;
      const yaw = Math.atan2(o.p.x + o.v.x * lead - b.p.x, o.p.z + o.v.z * lead - b.p.z);
      if (Math.abs(wrapAngle(yaw - b.yaw)) < HELP && far < SPEED * FLIES && (!best || far < best.far)) best = { yaw, far };
    }
    return best;
  }

  protected press(b: Ball): boolean {
    if (this.reload[b.id] > 0 || b.reelT > 0) return false;
    const yaw = this.mark(b)?.yaw ?? b.yaw;
    const f = v3(Math.sin(yaw), 0, Math.cos(yaw));
    const p = v3(b.p.x, 1.1, b.p.z);
    addScaled(p, f, b.stats.radius + 0.3);
    this.flying.push({ id: this.thrown++, owner: b.id, p, v: v3(f.x * SPEED, 0, f.z * SPEED), ttl: FLIES });
    this.reload[b.id] = RELOAD;
    this.events.push({ type: 'mini', what: 'throw', ball: b.id, p: { ...p } });
    return true;
  }

  protected play(dt: number) {
    this.reload = this.reload.map((t) => Math.max(0, t - dt));
    for (const s of this.flying) addScaled(s.p, s.v, dt);
    // Two that meet in the air break each other.
    const broken = new Set<Snowball>();
    this.flying.forEach((s, i) => {
      const o = this.flying.find((q, k) => k > i && !broken.has(q) && Math.hypot(q.p.x - s.p.x, q.p.y - s.p.y, q.p.z - s.p.z) < SNOW_R * 2.4);
      if (!o || broken.has(s)) return;
      broken.add(s).add(o);
      this.events.push({ type: 'mini', what: 'splat', ball: -1, p: v3((s.p.x + o.p.x) / 2, s.p.y, (s.p.z + o.p.z) / 2) });
    });
    this.flying = this.flying.filter((s) => {
      if (broken.has(s)) return false;
      s.ttl -= dt;
      const wall = Math.max(Math.abs(s.p.x), Math.abs(s.p.z)) > this.area.half || SNOW_POSTS.some((o) => flat(o, s.p) < o.r + SNOW_R * 0.6);
      const b = this.balls.find((o) => o.id !== s.owner && o.state === 'racing' && o.shieldT <= 0 && Math.hypot(o.p.x - s.p.x, o.p.y - s.p.y, o.p.z - s.p.z) < o.stats.radius + SNOW_R);
      if (!b && !wall && s.ttl > 0) return true;
      this.events.push({ type: 'mini', what: 'splat', ball: b?.id ?? -1, p: { ...s.p } });
      if (b) {
        addScaled(b.v, s.v, 0.55);
        b.reelT = 0.35;
        // A moment to get away, so nobody can be pinned in a corner.
        b.shieldT = 0.8;
        this.gain(this.balls[s.owner], 1);
        this.gain(b, -1);
      }
      return false;
    });
  }

  think(b: Ball, brain: Brain): Wish {
    if (brain.t <= 0 || !brain.goal || flat(brain.goal, b.p) < 1.2) {
      brain.t = brain.rng.range(0.5, 1.1);
      const rivals = this.balls.filter((o) => o !== b);
      const foe = rivals.reduce((p, o) => (flat(o.p, b.p) * brain.rng.range(0.6, 1.5) < flat(p.p, b.p) ? o : p));
      const d = flat(foe.p, b.p);
      // Towards them, but a bit to one side, and not too close.
      const a = Math.atan2(foe.p.x - b.p.x, foe.p.z - b.p.z) + brain.rng.range(-0.7, 0.7) + (d < 5 ? Math.PI * 0.6 : 0);
      const lim = this.area.half - 1.5;
      const at = (v: number) => Math.min(lim, Math.max(-lim, v));
      brain.goal = v3(at(b.p.x + Math.sin(a) * 6), 0, at(b.p.z + Math.cos(a) * 6));
      brain.wrong = brain.rng.chance(0.25 + brain.slip * 2);
    }
    const aim = !brain.wrong && this.mark(b);
    return { to: brain.goal, jump: !!aim && this.reload[b.id] <= 0 && brain.rng.chance(0.03 / brain.react / 2) };
  }
}
