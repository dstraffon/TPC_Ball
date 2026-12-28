import { Battle, isBattle } from './battle';
import type { Difficulty } from './bot';
import { Ball, Input, Race, WEAPON_SLOT, noInput } from './race';
import { Rng } from './rng';
import { bodyOf } from './toys';
import { Vec3, clamp, wrapAngle } from './vec';
import { WEAPONS } from './weapons';

const SKILL: Record<Difficulty, { pace: number; think: number; slip: number; aim: number }> = {
  chill: { pace: 0.72, think: 1.3, slip: 0.2, aim: 0.3 },
  normal: { pace: 0.88, think: 0.7, slip: 0.11, aim: 0.18 },
  wild: { pace: 1, think: 0.35, slip: 0.05, aim: 0.08 },
};

/** Fights on a platform: grabs boxes, rams whoever is handy, and mostly remembers where the edge is. */
export class BattleBot {
  private rng: Rng;
  private skill;
  private foe = -1;
  private foeT = 0;
  private thinkT: number;
  private wantsBox = true;
  /** Too eager to look where the floor ends. */
  private reckless = false;
  private stuckT = 0;
  private backT = 0;
  private turn = 1;
  private confused = 0;

  constructor(private id: number, seed: number, difficulty: Difficulty) {
    this.rng = new Rng(seed * 17 + id * 733);
    this.skill = SKILL[difficulty];
    this.thinkT = this.rng.range(0.8, 2);
  }

  think(race: Race, dt: number): Input {
    const out = noInput();
    const me = race.balls[this.id];
    if (!isBattle(race) || me.state !== 'racing' || race.time < 0) return out;
    const speed = Math.hypot(me.v.x, me.v.z);

    this.foeT -= dt;
    const foe = race.balls[this.foe];
    if (this.foeT <= 0 || !foe || foe.state !== 'racing') this.plan(race, me);

    const goal = this.goal(race, me);
    let want = Math.atan2(goal.x - me.p.x, goal.z - me.p.z);
    const climb = this.climb(race, me, goal);
    want = climb ?? this.around(race, me, want);
    const safe = this.safety(race, me, speed);
    if (safe !== null) want = safe;
    const err = wrapAngle(me.yaw - want);
    out.steer = clamp(err * 3, -1, 1);
    const limit = me.stats.topSpeed * this.skill.pace * (me.boostT > 0 ? 1.5 : 1);
    out.throttle = speed < limit ? 1 : 0;
    // Heading for the edge the wrong way round: stop first, then turn.
    if (Math.abs(err) > (safe !== null ? 0.9 : 1.6) && speed > 6) out.throttle = -1;

    // Nose against a wall.
    this.stuckT = speed < 2.5 && me.grounded ? this.stuckT + dt : 0;
    if (this.stuckT > 0.6) {
      this.stuckT = 0;
      this.backT = 0.7;
      this.turn = this.rng.sign();
    }
    if (this.backT > 0) {
      this.backT -= dt;
      out.throttle = -1;
      out.steer = this.turn;
    }

    const overAir = !race.solid(me.p.x, me.p.z);
    if (!me.grounded && me.airJumps > 0 && me.v.y < -4 && overAir) out.jump = !me.jumpHeld;
    if (!me.grounded && me.wingT > 0 && me.v.y < 0 && overAir) out.jump = !me.jumpHeld;
    if (me.grounded && this.barNear(race, me)) out.jump = !me.jumpHeld;
    // The ways out of a fall.
    const spring = me.loadout.actives.findIndex((a, i) => (a.id === 'superjump' || a.id === 'wings') && me.cooldowns[i] <= 0);
    if (overAir && me.p.y < 0.5 && me.v.y < -3 && spring >= 0) out.use = spring;

    this.thinkT -= dt;
    if (this.thinkT <= 0 && out.use < 0) {
      this.thinkT = this.skill.think * this.rng.range(0.6, 1.5);
      out.use = this.choose(race, me);
      // A missed chance is worth another look very soon.
      if (out.use < 0) this.thinkT = Math.min(this.thinkT, 0.25);
    }

    if (me.reversedT > 0) {
      this.confused += dt;
      if (this.confused > 0.8) {
        out.steer = -out.steer;
        out.throttle = -out.throttle;
      }
    } else this.confused = 0;
    return out;
  }

  private plan(race: Battle, me: Ball) {
    this.foeT = this.rng.range(1.8, 4);
    this.reckless = this.rng.chance(this.skill.slip);
    this.wantsBox = this.rng.chance(0.75);
    let best = -1;
    let bestW = -1;
    for (const b of race.balls) {
      if (b === me || b.state !== 'racing') continue;
      const w = this.rng.range(0.4, 1) * (1.4 - Math.min(1, Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z) / 45));
      if (w > bestW) {
        bestW = w;
        best = b.id;
      }
    }
    this.foe = best;
  }

  private goal(race: Battle, me: Ball): Vec3 {
    const far = (p: Vec3) => Math.hypot(p.x - me.p.x, p.z - me.p.z);
    const foe = race.balls[this.foe];
    if (me.weapon < 0 && this.wantsBox && race.boxes.length) {
      const box = race.boxes.reduce((a, b) => (far(a.p) < far(b.p) ? a : b));
      if (!foe || foe.state !== 'racing' || far(box.p) < far(foe.p) * 1.5) return box.p;
    }
    if (!foe || foe.state !== 'racing') return { x: 0, y: 0, z: race.arena.hole ? race.arena.hole + 4 : 0 };
    const lead = clamp(far(foe.p) / Math.max(12, me.stats.topSpeed), 0, 0.8);
    return { x: foe.p.x + foe.v.x * lead, y: foe.p.y, z: foe.p.z + foe.v.z * lead };
  }

  /** The way up to something on the deck, by the nearest ramp, or null when it is not up there. */
  private climb(race: Battle, me: Ball, goal: Vec3): number | null {
    const deck = race.arena.blocks.find((b) => b.kind === 'deck');
    if (!deck || me.p.y > 2.5 || goal.y < 2.5 || Math.hypot(goal.x, goal.z) > deck.half.x * 1.3) return null;
    const out = Math.atan2(me.p.x, me.p.z);
    const ramp = race.arena.blocks.filter((b) => b.kind === 'ramp').reduce((a, b) => {
      const off = (c: typeof a) => Math.abs(wrapAngle(Math.atan2(c.p.x, c.p.z) - out));
      return off(a) < off(b) ? a : b;
    });
    const a = Math.atan2(ramp.p.x, ramp.p.z);
    const r = Math.hypot(me.p.x, me.p.z);
    if (Math.abs(r * Math.sin(wrapAngle(out - a))) < 1.6 && Math.cos(out - a) > 0) return Math.atan2(-me.p.x, -me.p.z);
    const foot = Math.min(15, race.safeRadius - 1.9);
    return Math.atan2(Math.sin(a) * foot - me.p.x, Math.cos(a) * foot - me.p.z);
  }

  /** Bends the way it is going around posts and walls. */
  private around(race: Battle, me: Ball, want: number): number {
    for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      const a = want + off;
      if (![2.5, 5].some((d) => race.cluttered({ x: me.p.x + Math.sin(a) * d, y: 0, z: me.p.z + Math.cos(a) * d }, me.stats.radius * 0.6, me.p.y > 2 ? 'deck' : 'ramp'))) return a;
    }
    return want;
  }

  /** Which way to turn to stay on the platform, or null when there is no need. */
  private safety(race: Battle, me: Ball, speed: number): number | null {
    const ahead = this.reckless ? 0.12 : 0.3 + speed * 0.012;
    const x = me.p.x + me.v.x * ahead;
    const z = me.p.z + me.v.z * ahead;
    const r = Math.hypot(x, z);
    // Leave a ring that is about to go.
    const edge = race.safeRadius - 1.8;
    if (r > edge) return Math.atan2(-me.p.x, -me.p.z);
    const { hole } = race.arena;
    if (!hole) return null;
    if (r < hole + 1.5) return Math.atan2(me.p.x, me.p.z);
    // Go round the hole, not across it.
    const want = Math.atan2(me.v.x, me.v.z);
    const out = Math.atan2(me.p.x, me.p.z);
    const here = Math.hypot(me.p.x, me.p.z);
    const inward = Math.abs(wrapAngle(want - out - Math.PI));
    if (here < hole + 7 && inward < Math.asin(Math.min(1, (hole + 1.5) / here))) return out + (Math.sign(wrapAngle(want - out)) || 1) * 1.5;
    return null;
  }

  private barNear(race: Battle, me: Ball): boolean {
    if (this.reckless) return false;
    const t = 0.2;
    return race.track.hazards.some((h) => {
      if (h.kind !== 'sweeper' || !race.standing(h)) return false;
      const { a, b } = bodyOf(race.track.samples, h, race.time + t);
      const p = { x: me.p.x + me.v.x * t, z: me.p.z + me.v.z * t };
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      return Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z) < 2.4;
    });
  }

  private choose(race: Battle, me: Ball): number {
    let near = Infinity;
    let facing = Math.PI;
    for (const b of race.balls) {
      if (b === me || b.state !== 'racing' || b.shieldT > 0) continue;
      const d = Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z);
      if (d >= near) continue;
      near = d;
      facing = Math.abs(race.angleTo(me, b.p));
    }
    const w = WEAPONS[me.weapon];
    if (w) {
      const [t = -1] = race.aim(this.id, WEAPON_SLOT);
      const there = t >= 0 && Math.abs(race.angleTo(me, race.balls[t].p)) < 0.12 + this.skill.aim;
      const d = t >= 0 ? Math.hypot(race.balls[t].p.x - me.p.x, race.balls[t].p.z - me.p.z) : Infinity;
      if (w.id === 'mega' ? near < 16 : there && (w.id !== 'glove' || d < 8.5) && (w.id !== 'bomb' || d > 6)) return WEAPON_SLOT;
    }
    const good = me.loadout.actives
      .map((a, slot) => ({ a, slot }))
      .filter(({ a, slot }) => {
        if (me.cooldowns[slot] > 0) return false;
        switch (a.id) {
          case 'boost': return me.grounded && near > 5 && near < 18 && facing < 0.3 && Math.hypot(me.p.x, me.p.z) < race.radius * 0.7;
          case 'wings':
          case 'superjump': return false;
          case 'missile': return near < 35;
          case 'pull': return near < 30 && near > 4;
          case 'pulse': return near < 15;
          case 'reverse':
          case 'freeze': return near < 25;
          case 'shield': return near < 6 || race.missiles.some((m) => m.target === this.id);
          case 'goo': return me.grounded && near < 14 && facing > 1.2;
          // Handy when the other one stands somewhere better.
          case 'swap': return Math.hypot(me.p.x, me.p.z) > race.radius * 0.75;
        }
      });
    return good.length ? this.rng.pick(good).slot : -1;
  }
}
