import { Ball, Input, Race, WEAPON_SLOT, noInput } from './race';
import { Rng } from './rng';
import { Gate, Hazard, LIFT_OPEN, LIFT_ROUND, Lift, bodyOf, liftClock, nearestOn } from './toys';
import { LEVEL, Shortcut, nextGap } from './track';
import { clamp, v3, wrapAngle } from './vec';
import { WEAPONS } from './weapons';
import { Loadout, UPGRADES, UpgradeId, draftEffect } from './upgrades';

export type Difficulty = 'chill' | 'normal' | 'wild';
const SKILL: Record<Difficulty, { pace: number; slip: number; think: number; daring: number }> = {
  chill: { pace: 0.85, slip: 0.14, think: 1.6, daring: 0.12 },
  normal: { pace: 0.93, slip: 0.09, think: 0.9, daring: 0.28 },
  wild: { pace: 0.99, slip: 0.04, think: 0.45, daring: 0.5 },
};

/** Drives one ball using only what a player could see: road, gaps and rivals. */
export class Bot {
  private rng: Rng;
  private lane: number;
  private laneT = 0;
  private thinkT: number;
  private judgedGap = -1;
  private jumpAt = 0;
  private skill;
  /** Time spent reversed; bots need a moment before they adapt. */
  private confused = 0;
  private reaction: number;
  /** How this bot feels today: some races it is simply quicker. */
  private form: number;
  private careless = false;
  /** The shortcut being taken, and the last one considered. */
  private cut: Shortcut | null = null;
  private judgedCut: Shortcut | null = null;
  private aimOff = 0;
  /** A side entrance this bot has its eye on. */
  private gate: Gate | null = null;
  private judgedGate: Gate | null = null;
  /** The strip it means to take at the fork ahead, or 0 for the main road, and the last fork it chose at. */
  private way = 0;
  private judgedFork = -1;
  /** How far to one side it means to pass the next thing in the way. */
  private dodge = 0;
  private dodgeT = 0;
  private lastP = { x: 0, z: 0 };

  /** `pacers` are the racers (the humans) the bots try not to run away from. */
  constructor(private id: number, seed: number, difficulty: Difficulty, private pacers: readonly number[] = []) {
    this.rng = new Rng(seed * 31 + id * 1009);
    this.skill = SKILL[difficulty];
    this.lane = this.rng.range(-0.7, 0.7);
    this.thinkT = this.rng.range(1.5, 4);
    this.reaction = this.rng.range(0.5, 1.1);
    this.form = this.rng.range(0.955, 1.035);
  }

  think(race: Race, dt: number): Input {
    const out = noInput();
    const me = race.balls[this.id];
    if (me.state !== 'racing' || race.time < 0) {
      this.cut = null;
      return out;
    }
    if (me.ride >= 0) {
      this.cut = this.gate = null;
      this.lastP = { x: me.p.x, z: me.p.z };
      // Steer for the next hoop, more or less.
      const hoop = race.track.rides[me.ride].hoops.find((h) => h.k > me.rideT * 30);
      if (hoop && !this.careless) out.steer = clamp((hoop.lat + this.lane * 2 - me.rideLat) * 2, -1, 1) * (me.reversedT > 0 ? -1 : 1);
      return out;
    }
    const S = race.track.samples;
    const speed = Math.hypot(me.v.x, me.v.z);

    const fork = race.track.forks.findIndex((f) => S[me.idx].strip === 0 && me.idx > f.i0 - 60 && me.idx < f.i0);
    if (fork >= 0 && fork !== this.judgedFork) {
      this.judgedFork = fork;
      this.way = this.rng.pick([0, ...race.track.forks[fork].ways]);
    }
    const way = race.track.forks.some((f) => me.s > f.i0 - 60 && me.s < f.i0 + LEVEL + 10) ? this.way : -1;
    const at = (i: number) => S[race.ahead(me.idx, i, way)];
    // Swapped to another part of the course: the old plan is no use here.
    if (Math.hypot(me.p.x - this.lastP.x, me.p.z - this.lastP.z) > 5) this.cut = null;
    this.lastP = { x: me.p.x, z: me.p.z };
    this.pickShortcut(race, me);

    this.laneT -= dt;
    if (this.laneT <= 0) {
      this.laneT = this.rng.range(1.5, 4);
      this.lane = this.rng.range(-0.75, 0.75);
      // Sometimes it drifts far too close to the edge.
      this.careless = this.rng.chance(this.skill.slip);
      if (this.careless) {
        this.lane = this.rng.sign();
        this.laneT = 1;
      }
    }
    const look = Math.round(clamp(speed * 0.36, 5, 17));
    let q = at(look);
    const room = Math.max(0, q.hw - me.stats.radius - 0.9);
    // Hug the inside a little in bends, otherwise wander.
    let lat = this.careless ? this.lane * (q.hw + 0.3) : clamp(this.lane * room + clamp(q.k * 30, -1, 1) * room * 0.5, -room, room);
    // Without a plan for it, a launch pad is something to steer around.
    const pad = race.track.pads.find((p) => p.kind === 'launch' && me.idx > p.i0 - 34 && me.idx < p.i1);
    if (pad && me.grounded) lat = -Math.sign(pad.lat) * room * 0.6;
    this.pickGate(race, me);
    if (this.gate) {
      // From the middle for a jump, or along the edge for a drop, then straight at the entrance.
      const to = this.gate.i0 + 3 - me.idx;
      const high = this.gate.up! > 0;
      lat = high ? 0 : Math.sign(this.gate.lat) * (q.hw - 0.9);
      if (to < (high ? 42 : 32)) {
        q = at(Math.max(1, to));
        lat = this.gate.lat;
      }
    } else if (this.opening(race, me)) {
      const o = this.opening(race, me)!;
      if (o.to < look) q = at(o.to);
      lat = o.lat;
    } else if (this.box(race, me) !== null) {
      lat = this.box(race, me)!;
    } else if (me.grounded) lat = this.dodged(race, me, lat, room, speed, dt);
    let aim = { x: q.p.x + q.r.x * lat, z: q.p.z + q.r.z * lat };
    const cut = this.cut;
    let along = 0;
    if (cut) {
      const dx = cut.b.x - cut.a.x;
      const dz = cut.b.z - cut.a.z;
      const D = Math.hypot(dx, dz);
      along = ((me.p.x - cut.a.x) * dx + (me.p.z - cut.a.z) * dz) / D;
      const u = (along + 15) / D;
      aim = { x: cut.a.x + dx * u - (dz / D) * this.aimOff, z: cut.a.z + dz * u + (dx / D) * this.aimOff };
    }
    const want = Math.atan2(aim.x - me.p.x, aim.z - me.p.z);
    const err = wrapAngle(me.yaw - want);
    out.steer = clamp(err * 3.2, -1, 1);

    // Slow for bends the ball cannot turn through, and to its own pace.
    let limit = me.stats.topSpeed * this.skill.pace * this.form * this.slack(race, me) * (me.boostT > 0 ? 1.5 : 1);
    // A shortcut is straight, so it can be taken flat out.
    for (let i = 4; i < 42 && !cut; i += 3) {
      const k = Math.abs(at(i).k);
      if (k > 0.005) limit = Math.min(limit, (me.stats.turn * 0.72) / k + i * 0.4);
    }
    // Nothing for it but to creep up on a trapdoor, and to thread a wall.
    const door = cut ? null : this.opening(race, me);
    if (door) limit = Math.min(limit, (door.down ? 20 : 27) + Math.max(0, door.to) * 0.8);
    out.throttle = speed < limit ? 1 : speed > limit + 4 ? -0.6 : 0;
    if (Math.abs(err) > 1.2 && speed > 8) out.throttle = -1;

    const gap = nextGap(race.track, me.idx);
    const toGap = gap ? gap.i0 - me.idx : Infinity;
    if (cut) {
      out.jump = me.grounded && cut.jumps.some((d) => along > d && along < d + 6);
    } else if (this.gate) {
      out.jump = this.gate.up! > 0 && Math.abs(me.lat) > S[me.idx].hw - 0.7;
    } else if (gap && toGap > 0 && toGap < 20 && (gap.kind === 'hop' || gap.kind === 'ramp')) {
      out.throttle = 1;
      if (this.judgedGap !== gap.i0) {
        this.judgedGap = gap.i0;
        // Now and then a bot misjudges the edge.
        this.jumpAt = this.rng.chance(this.skill.slip) ? -99 : this.rng.range(1, 2.2);
      }
      if (toGap < this.jumpAt + speed * 0.03) out.jump = true;
    } else if (!gap || toGap > 20) this.judgedGap = -1;

    // Hop over a bar as it comes round, or a log.
    if (me.grounded && race.track.hazards.some((h) => (h.kind === 'sweeper' ? Math.abs(h.idx - me.idx) < 16 : h.kind === 'log' && me.idx > h.to && me.idx < h.idx) && this.barNear(race, me, h, speed))) out.jump = !me.jumpHeld;

    // A spare mid-air jump is for saving a fall.
    if (!this.cut && !me.grounded && me.airJumps > 0 && me.v.y < -6 && me.p.y < S[me.idx].p.y) out.jump = !me.jumpHeld;
    if (!me.grounded && me.wingT > 0 && me.v.y < 0 && me.p.y < S[me.idx].p.y + 2) out.jump = !me.jumpHeld;

    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = this.skill.think * this.rng.range(0.6, 1.6);
      out.use = this.wantsShot(race, me, toGap) ? WEAPON_SLOT : this.chooseAbility(race, me, toGap);
    }

    if (me.reversedT > 0) {
      this.confused += dt;
      if (this.confused > this.reaction) {
        out.steer = -out.steer;
        out.throttle = -out.throttle;
      }
    } else this.confused = 0;
    return out;
  }

  /** Lines up for a pipe or cannon at the side of the road, if this bot fancies it. */
  private pickGate(race: Race, me: Ball) {
    if (this.gate) {
      if (me.idx > this.gate.i1 || me.idx < this.gate.i0 - 70) this.gate = null;
      return;
    }
    if (this.cut || race.track.samples[me.idx].strip) return;
    const next = race.track.gates.find((g) => g.up !== undefined && me.idx < g.i0 - 44 && me.idx > g.i0 - 60);
    if (!next || next === this.judgedGate) return;
    this.judgedGate = next;
    if (this.rng.chance(this.skill.daring)) this.gate = next;
  }

  /** The next hole to drop through or opening to steer for, and how far off it is. */
  private opening(race: Race, me: Ball): { to: number; lat: number; down: boolean } | null {
    const { holes, walls, lifts, belts } = race.track;
    const row3 = lifts.filter((l) => me.idx > l.i - 40 && me.idx <= l.i + 1);
    if (row3.length) {
      // Whichever is open on arrival, or opens next.
      const eta = (row3[0].i - me.idx) / Math.max(18, Math.hypot(me.v.x, me.v.z));
      const wait = (l: Lift) => {
        const t = liftClock(l, race.time + eta);
        return t < LIFT_OPEN - 0.25 ? 0 : LIFT_ROUND - t;
      };
      const best = row3.reduce((a, b) => (wait(b) < wait(a) ? b : a));
      return { to: Math.max(3, best.i + 2 - me.idx), lat: best.lat, down: false };
    }
    const h = holes.find((o) => o.ride >= 0 && me.idx > o.i0 - 34 && me.idx < o.i1 + 5);
    if (h) return { to: Math.round((h.i0 + h.i1) / 2) - me.idx, lat: (h.l0 + h.l1) / 2, down: true };
    const w = walls.find((o) => o.l0 < o.l1 && me.idx > o.i - 24 && me.idx <= o.i + 1);
    if (w) return { to: w.i + 1 - me.idx, lat: (w.l0 + w.l1) / 2 + this.lane * 0.5, down: false };
    const ways = this.careless ? [] : belts.filter((o) => me.idx > o.i0 - 26 && me.idx < o.i1 - 4 && o.push > 0);
    if (ways.length) {
      const near = ways.filter((o) => o.i0 === ways[0].i0).reduce((a, b) => (Math.abs((a.l0 + a.l1) / 2 - me.lat) < Math.abs((b.l0 + b.l1) / 2 - me.lat) ? a : b));
      return { to: 99, lat: (near.l0 + near.l1) / 2, down: false };
    }
    // Holes to steer clear of: the way past is wherever there is most road left.
    const row = holes.filter((o) => o.ride < 0 && me.idx > o.i0 - 20 && me.idx < o.i1);
    if (!row.length || this.careless) return null;
    const next = row.filter((o) => o.i0 === row[0].i0);
    const hw = race.track.samples[next[0].i0].hw;
    // The middle of the widest bit of road left over.
    // Most bots would rather not bounce either.
    const jelly = race.track.pads.filter((p) => p.kind === 'jelly' && p.i0 < next[0].i1 && p.i1 > next[0].i0 && this.id % 4);
    const taken = [...next, ...jelly.map((p) => ({ l0: p.lat - p.halfWidth, l1: p.lat + p.halfWidth }))];
    const edges = [-hw, ...taken.sort((a, b) => a.l0 - b.l0).flatMap((o) => [o.l0, o.l1]), hw];
    let free = 0;
    let most = 0;
    for (let i = 0; i < edges.length; i += 2)
      if (edges[i + 1] - edges[i] > most) {
        most = edges[i + 1] - edges[i];
        free = (edges[i] + edges[i + 1]) / 2;
      }
    return { to: Math.max(3, next[0].i0 + 1 - me.idx), lat: free, down: false };
  }

  /** Where to steer for the nearest item box coming up, or null. */
  private box(race: Race, me: Ball): number | null {
    if (me.weapon >= 0 || me.megaT > 0 || this.careless) return null;
    let best: number | null = null;
    race.track.crates.forEach((c, i) => {
      if (c.idx <= me.idx + 1 || c.idx > me.idx + 28 || race.cratesTaken.has(i)) return;
      if (best === null || Math.abs(c.lat - me.lat) < Math.abs(best - me.lat)) best = c.lat;
    });
    return best;
  }

  /** Is now a good moment for whatever came out of a box? */
  private wantsShot(race: Race, me: Ball, toGap: number): boolean {
    const w = WEAPONS[me.weapon];
    if (!w) return false;
    const [t = -1] = race.aim(this.id, WEAPON_SLOT);
    const gap = t >= 0 ? race.balls[t].s - me.s : Infinity;
    const S = race.track.samples;
    let bend = 0;
    for (let i = 0; i < 32; i += 4) bend = Math.max(bend, Math.abs(S[race.ahead(me.idx, i)].k));
    switch (w.id) {
      case 'rockets': return t >= 0 && Math.abs(gap) < 80;
      case 'glove': return t >= 0;
      case 'bomb': return gap < 0 ? gap > -30 : gap > 8 && gap < 35;
      case 'mega': return me.grounded && bend < 0.03;
      case 'turbo': return me.grounded && bend < 0.022 && toGap > 10;
    }
  }

  private barNear(race: Race, me: Ball, h: Hazard, speed: number): boolean {
    if (this.careless || this.id % 4 === Math.floor(race.time) % 4) return false;
    const t = 0.22;
    const p = { x: me.p.x + me.v.x * t, y: me.p.y, z: me.p.z + me.v.z * t };
    const q = nearestOn(bodyOf(race.track.samples, h, race.time + t), p);
    return speed > 6 && Math.hypot(q.x - p.x, q.z - p.z) < 2.6;
  }

  /** Where to steer to miss whatever is swinging or rolling ahead. */
  private dodged(race: Race, me: Ball, lat: number, room: number, speed: number, dt: number): number {
    this.dodgeT -= dt;
    if (this.dodgeT <= 0) {
      this.dodgeT = this.skill.think * 0.25;
      this.dodge = NaN;
      const S = race.track.samples;
      let first = Infinity;
      for (const h of race.track.hazards) {
        if (h.to > me.idx + 45 || h.idx < me.idx) continue;
        const now = bodyOf(S, h, race.time);
        const dist = Math.hypot(now.a.x - me.p.x, now.a.z - me.p.z);
        const rolling = h.kind === 'boulder' || h.kind === 'log';
        const eta = dist / Math.max(12, speed + (rolling ? h.speed : 0));
        const then = bodyOf(S, h, race.time + eta);
        // A bar covers the whole road: nothing for it but luck.
        if (h.kind === 'sweeper' || dist > 45 || eta > first) continue;
        const near = S[me.idx];
        if (rolling && (now.a.x - me.p.x) * near.t.x + (now.a.z - me.p.z) * near.t.z < 0) continue;
        const s = S[h.idx];
        // Long things only matter where they reach down to where this one is heading.
        const at = nearestOn(then, v3(s.p.x + s.r.x * me.lat, s.p.y + 1, s.p.z + s.r.z * me.lat));
        if (h.kind === 'windmill' && at.y > s.p.y + 3.2) continue;
        const c = rolling && h.kind !== 'log' ? h.lat : (at.x - s.p.x) * s.r.x + (at.z - s.p.z) * s.r.z;
        const need = then.r + me.stats.radius + 0.7;
        if (Math.abs(me.lat - c) > need + 1) continue;
        first = eta;
        const side = Math.sign(me.lat - c) || 1;
        this.dodge = Math.abs(c + side * need) < room + 0.6 ? c + side * need : c - side * need;
      }
    }
    return Number.isNaN(this.dodge) ? lat : clamp(this.dodge, -room - 0.4, room + 0.4);
  }

  /** Decides whether to go for the next shortcut, and notices when one is over. */
  private pickShortcut(race: Race, me: Ball) {
    const { samples, shortcuts } = race.track;
    const onMain = samples[me.idx].strip === 0;
    const cut = this.cut;
    if (cut) {
      const speed = Math.hypot(me.v.x, me.v.z);
      const left = cut.off - me.idx;
      const tooSlow = onMain && me.grounded && left > 8 && left < 16 && speed < cut.minSpeed;
      // Back on the main road, by plan or not.
      const back = onMain && me.grounded && me.idx > cut.off + 12;
      const stuck = me.grounded && speed < 5;
      if (tooSlow || back || stuck) this.cut = null;
      return;
    }
    const next = shortcuts.find((c) => me.idx >= c.from && me.idx < c.from + 10);
    if (!next || !onMain || next === this.judgedCut) return;
    this.judgedCut = next;
    // The further behind, the more there is to win.
    const last = race.order().indexOf(this.id) === race.balls.length - 1;
    if (!this.rng.chance(this.skill.daring + (last ? 0.15 : 0))) return;
    this.cut = next;
    this.aimOff = this.rng.chance(this.skill.slip) ? this.rng.sign() * 2.5 : this.rng.range(-0.6, 0.6);
  }

  /** Mild rubber-banding, so one mistake does not decide the race. */
  private slack(race: Race, me: Ball): number {
    if (!this.pacers.length) return 1;
    const lead = me.s - Math.max(...this.pacers.map((i) => race.balls[i].s));
    return 1 - clamp(lead / 100, -0.6, 1) * 0.08;
  }

  private chooseAbility(race: Race, me: Ball, toGap: number): number {
    const S = race.track.samples;
    const target = race.targetFor(this.id, 90);
    const gap = target >= 0 ? race.balls[target].s - me.s : Infinity;
    let near = Infinity;
    for (const b of race.balls)
      if (b !== me && b.state === 'racing') near = Math.min(near, Math.hypot(b.p.x - me.p.x, b.p.y - me.p.y, b.p.z - me.p.z));
    let chaser = Infinity;
    for (const b of race.balls) if (b.state === 'racing' && b.s < me.s) chaser = Math.min(chaser, me.s - b.s);
    let bend = 0;
    for (let i = 0; i < 32; i += 4) bend = Math.max(bend, Math.abs(S[race.ahead(me.idx, i)].k));

    const good = me.loadout.actives
      .map((a, slot) => ({ a, slot }))
      .filter(({ a, slot }) => {
        if (me.cooldowns[slot] > 0) return false;
        switch (a.id) {
          case 'boost': return me.grounded && bend < 0.022 && toGap > 10;
          case 'wings':
          case 'superjump': return !this.cut && !me.grounded && me.v.y < -6 && me.p.y < S[me.idx].p.y;
          case 'missile': return target >= 0 && Math.abs(gap) < 70;
          case 'pull': return gap > 3 && gap < 40;
          case 'pulse': return near < 18;
          case 'reverse':
          case 'freeze': return target >= 0 && Math.abs(gap) < 50;
          case 'shield': return near < 5 || race.missiles.some((m) => m.target === this.id);
          case 'goo': return me.grounded && chaser > 4 && chaser < 30;
          // Not at a gap: arriving mid-jump rarely ends well for a bot.
          case 'swap': return !this.cut && toGap > 10 && race.aim(this.id, slot).some((t) => race.balls[t].s - me.s > 12);
        }
      });
    return good.length ? this.rng.pick(good).slot : -1;
  }
}

const TASTE: Record<UpgradeId, number> = {
  speed: 1.3, accel: 1, turn: 0.8, size: 0.9, jump: 0.4, cooldown: 0.4, health: 0.6,
  armor: 0.6, spikes: 0.8, regen: 0.6, slipstream: 0.9, airjump: 0.7,
  boost: 1.3, missile: 1.3, pulse: 1.1, reverse: 1.1, pull: 0.9, superjump: 0.6,
  shield: 0.9, freeze: 1.1, goo: 1, swap: 1.1, wings: 0.8,
};
/** Weighted pick: abilities early on, then whatever suits the build. */
export function botDraft(options: UpgradeId[], l: Loadout, rng: Rng): UpgradeId {
  const score = (id: UpgradeId) => {
    let w = TASTE[id];
    if (UPGRADES[id].type === 'active') {
      if (l.actives.length < 2) w *= 1.5;
      if (draftEffect(l, id).kind === 'replace') w *= 0.3;
    } else if (id === 'cooldown') w *= 0.6 + l.actives.length * 0.4;
    return w * rng.range(0.6, 1.4);
  };
  return options.map((id) => ({ id, w: score(id) })).sort((a, b) => b.w - a.w)[0].id;
}
