import { Ball, Input, Race, noInput } from './race';
import { Rng } from './rng';
import { nextGap } from './track';
import { clamp, wrapAngle } from './vec';
import { Loadout, UPGRADES, UpgradeId, draftEffect } from './upgrades';

export type Difficulty = 'chill' | 'normal' | 'wild';
const SKILL: Record<Difficulty, { pace: number; slip: number; think: number }> = {
  chill: { pace: 0.85, slip: 0.14, think: 1.6 },
  normal: { pace: 0.93, slip: 0.09, think: 0.9 },
  wild: { pace: 0.99, slip: 0.04, think: 0.45 },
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
    if (me.state !== 'racing' || race.time < 0) return out;
    const S = race.track.samples;
    const speed = Math.hypot(me.v.x, me.v.z);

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
    const look = Math.round(clamp(speed * 0.42, 5, 13));
    const q = S[Math.min(me.idx + look, S.length - 1)];
    const room = Math.max(0, q.hw - me.stats.radius - 0.9);
    // Hug the inside a little in bends, otherwise wander.
    const lat = this.careless ? this.lane * (q.hw + 0.3) : clamp(this.lane * room + clamp(q.k * 30, -1, 1) * room * 0.5, -room, room);
    const want = Math.atan2(q.p.x + q.r.x * lat - me.p.x, q.p.z + q.r.z * lat - me.p.z);
    const err = wrapAngle(me.yaw - want);
    out.steer = clamp(err * 3.2, -1, 1);

    // Slow for bends the ball cannot turn through, and to its own pace.
    let limit = me.stats.topSpeed * this.skill.pace * this.form * this.slack(race, me) * (me.boostT > 0 ? 1.5 : 1);
    for (let i = 4; i < 26; i += 3) {
      const k = Math.abs(S[Math.min(me.idx + i, S.length - 1)].k);
      if (k > 0.005) limit = Math.min(limit, (me.stats.turn * 0.72) / k + i * 0.4);
    }
    out.throttle = speed < limit ? 1 : speed > limit + 4 ? -0.6 : 0;
    if (Math.abs(err) > 1.2 && speed > 8) out.throttle = -1;

    const gap = nextGap(race.track, me.idx);
    const toGap = gap ? gap.i0 - me.s : Infinity;
    if (gap && toGap > 0 && toGap < 20 && (gap.kind === 'hop' || gap.kind === 'ramp')) {
      out.throttle = 1;
      if (this.judgedGap !== gap.i0) {
        this.judgedGap = gap.i0;
        // Now and then a bot misjudges the edge.
        this.jumpAt = this.rng.chance(this.skill.slip) ? -99 : this.rng.range(1, 2.2);
      }
      if (toGap < this.jumpAt + speed * 0.03) out.jump = true;
    } else if (!gap || toGap > 20) this.judgedGap = -1;

    // A spare mid-air jump is for saving a fall.
    if (!me.grounded && me.airJumps > 0 && me.v.y < -6 && me.p.y < S[me.idx].p.y) out.jump = !me.jumpHeld;

    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = this.skill.think * this.rng.range(0.6, 1.6);
      out.use = this.chooseAbility(race, me, toGap);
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
    for (let i = 0; i < 32; i += 4) bend = Math.max(bend, Math.abs(S[Math.min(me.idx + i, S.length - 1)].k));

    const good = me.loadout.actives
      .map((a, slot) => ({ a, slot }))
      .filter(({ a, slot }) => {
        if (me.cooldowns[slot] > 0) return false;
        switch (a.id) {
          case 'boost': return me.grounded && bend < 0.022 && toGap > 10;
          case 'superjump': return !me.grounded && me.v.y < -6 && me.p.y < S[me.idx].p.y;
          case 'missile': return target >= 0 && Math.abs(gap) < 70;
          case 'pull': return gap > 3 && gap < 20;
          case 'pulse': return near < 8;
          case 'reverse':
          case 'freeze': return target >= 0 && Math.abs(gap) < 50;
          case 'shield': return near < 5 || race.missiles.some((m) => m.target === this.id);
          case 'goo': return me.grounded && chaser > 4 && chaser < 30;
          // Not at a gap: arriving mid-jump rarely ends well for a bot.
          case 'swap': return toGap > 10 && race.aim(this.id, slot).some((t) => race.balls[t].s - me.s > 12);
        }
      });
    return good.length ? this.rng.pick(good).slot : -1;
  }
}

const TASTE: Record<UpgradeId, number> = {
  speed: 1.3, accel: 1, turn: 0.8, size: 0.9, jump: 0.4, cooldown: 0.4, health: 0.6,
  armor: 0.6, spikes: 0.8, regen: 0.6, slipstream: 0.9, airjump: 0.7,
  boost: 1.3, missile: 1.3, pulse: 1.1, reverse: 1.1, pull: 0.9, superjump: 0.6,
  shield: 0.9, freeze: 1.1, goo: 1, swap: 1.1,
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
