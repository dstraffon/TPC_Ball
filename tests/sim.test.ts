import { describe, expect, it } from 'vitest';
import { checkSync } from '../src/net/protocol';
import { Bot, botDraft } from '../src/sim/bot';
import { Match, TARGETS, rollDraft } from '../src/sim/match';
import { CRATE_BACK, Race, TICK, noInput, WEAPON_SLOT } from '../src/sim/race';
import { Rng } from '../src/sim/rng';
import { Track, generateTrack } from '../src/sim/track';
import { LIFT_OPEN, liftClock } from '../src/sim/toys';
import { twistFor } from '../src/sim/twist';
import { ActiveId, MAX_SLOTS, UpgradeId, applyUpgrade, draftEffect, emptyLoadout, statsFor } from '../src/sim/upgrades';
import { WeaponId } from '../src/sim/weapons';

const seeds = Array.from({ length: 40 }, (_, i) => i * 7331 + 5);
/** The first course with something particular on it. */
const having = (has: (t: Track) => unknown): Track => {
  for (let seed = 0; ; seed++) {
    const track = generateTrack(seed);
    if (has(track)) return track;
  }
};

function runRace(seed: number, loadouts = Array.from({ length: 4 }, emptyLoadout), sudden?: number[]) {
  const race = new Race(generateTrack(seed), loadouts, seed, 'none', sudden);
  const bots = loadouts.map((_, i) => new Bot(i, seed, 'normal'));
  while (!race.over && race.time < 240) {
    race.step(bots.map((b) => b.think(race, TICK)));
    race.events.length = 0;
  }
  return race;
}

describe('tracks', () => {
  it('are the same for the same seed and different otherwise', () => {
    expect(generateTrack(9).samples).toEqual(generateTrack(9).samples);
    expect(generateTrack(9).pieces).not.toEqual(generateTrack(10).pieces);
  });

  it('mix turns, gaps and height, and never cut through themselves', () => {
    for (const seed of seeds) {
      const t = generateTrack(seed);
      const S = t.samples;
      expect(t.mainLen).toBeGreaterThan(1100);
      expect(t.gaps.length).toBeGreaterThan(1);
      expect(t.maxY - t.minY).toBeGreaterThan(50);
      for (let i = 0; i < t.mainLen; i += 3)
        for (let j = i + 50; j < t.mainLen; j += 3) {
          const flat = Math.hypot(S[i].p.x - S[j].p.x, S[i].p.z - S[j].p.z);
          if (flat < 9) expect(Math.abs(S[i].p.y - S[j].p.y)).toBeGreaterThan(6);
        }
    }
  });
});

describe('shortcuts', () => {
  /** One plain ball, alone, that takes every shortcut or none. */
  function solo(seed: number, daring: number) {
    const track = generateTrack(seed);
    // Without the pipes and cannons, which skip past some of these.
    track.gates = track.gates.filter((g) => g.halfWidth > 90 || g.lift !== undefined);
    track.hazards = [];
    // One way only, so that both runs differ in nothing but the shortcuts.
    track.forks = [];
    track.holes = track.holes.filter((h) => h.ride >= 0);
    const race = new Race(track, [emptyLoadout()], seed);
    const bot = new Bot(0, seed, 'wild');
    bot['skill'] = { ...bot['skill'], daring, slip: 0 };
    const strips = new Set<number>();
    let falls = 0;
    while (!race.over && race.time < 240) {
      const b = race.balls[0];
      const was = b.falls;
      race.step([bot.think(race, TICK)]);
      if (b.falls > was && track.shortcuts.some((c) => b.s > c.from && b.s < c.to)) falls++;
      if (b.grounded) strips.add(race.track.samples[b.idx].strip);
    }
    return { race, strips, time: race.balls[0].finishTime, falls };
  }

  it('come two to a course, can all be made without upgrades, and save time', () => {
    let falls = 0;
    let compared = 0;
    for (const seed of seeds) {
      const bold = solo(seed, 2);
      const track = bold.race.track;
      expect(track.shortcuts).toHaveLength(2);
      falls += bold.falls;
      if (!bold.falls) {
        // Only the bridge cannot be made without touching its road.
        if (track.shortcuts.some((c) => c.kind === 'bridge')) expect(bold.strips.size, `seed ${seed}`).toBeGreaterThan(1);
        // A fall anywhere else costs either run far more than a shortcut saves.
        const plain = solo(seed, -1);
        if (bold.race.balls[0].falls || plain.race.balls[0].falls) continue;
        compared++;
        expect(bold.time, `seed ${seed}`).toBeLessThan(plain.time - 1);
      }
    }
    expect(compared).toBeGreaterThan(5);
    expect(falls).toBeLessThan(6);
  }, 30000);

  it('hide pipes and cannons beside the road, which a well timed jump or drop can reach', () => {
    const made = { over: 0, under: 0 };
    let found = 0;
    for (const seed of seeds.slice(0, 16)) {
      const track = generateTrack(seed);
      const hidden = track.gates.filter((g) => g.up !== undefined);
      found += hidden.length;
      track.hazards = [];
      for (const g of hidden) {
        expect(Math.abs(g.lat)).toBeGreaterThan(track.samples[g.i0].hw + 2);
        const race = new Race({ ...track, gates: [g] }, [emptyLoadout()], seed);
        while (race.time < 0.1) race.step([noInput()]);
        const b = race.balls[0];
        race['place'](b, g.i0 - 58);
        b.safeIdx = b.idx;
        const s = track.samples[b.idx];
        b.v = { x: s.t.x * 38, y: 0, z: s.t.z * 38 };
        const bot = new Bot(0, seed, 'wild');
        bot['gate'] = bot['judgedGate'] = g;
        for (let i = 0; i < 360 && b.ride < 0 && b.state === 'racing'; i++) race.step([bot.think(race, TICK)]);
        if (b.ride >= 0) made[g.up! > 0 ? 'over' : 'under']++;
      }
    }
    expect(found / 16).toBeGreaterThan(2);
    expect(made.over).toBeGreaterThan(8);
    expect(made.under).toBeGreaterThan(3);
  });

  it('through a pipe save a little time, not a race', () => {
    for (const seed of seeds) {
      const { rides, gates } = generateTrack(seed);
      const hidden = gates.filter((g) => g.up !== undefined);
      expect(hidden.length).toBeLessThanOrEqual(3);
      for (const g of hidden) {
        const r = rides[g.rides[0]];
        expect(r.s1).toBeGreaterThan(r.s0 + 50);
        // By road at full speed, with the loops and flights on the way taking as long as they take.
        const metre = 1 / 39;
        let road = (r.s1 - r.s0) * metre;
        for (const o of gates.filter((x) => x.halfWidth > 90).map((x) => rides[x.rides[0]]))
          if (o.s0 >= r.s0 && o.s1 <= r.s1) road += o.pts.length / 30 - (o.s1 - o.s0) * metre;
        expect(road - r.pts.length / 30, `seed ${seed}`).toBeLessThan(2.3);
      }
    }
  });

  it('send a ball that falls off back to the last checkpoint', () => {
    const race = new Race(generateTrack(5), [emptyLoadout()], 5);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    const strip = race.track.strips[1];
    const s = race.track.samples[strip.i0 + 10];
    b.p = { x: s.p.x + s.r.x * 12, y: s.p.y - 40, z: s.p.z + s.r.z * 12 };
    b.idx = strip.i0 + 10;
    race.step([noInput()]);
    expect(b.state).toBe('falling');
    while (b.state === 'falling') race.step([noInput()]);
    expect(b.idx).toBe(race.track.startIdx);
  });
});

describe('rides', () => {
  it('all put a ball back on the road, ready to go on', () => {
    let warps = 0;
    for (const seed of seeds) {
      const track = generateTrack(seed);
      track.hazards = [];
      expect(track.rides.length).toBeGreaterThan(1);
      const idle = new Race(track, [emptyLoadout()], seed);
      while (idle.time < 0.1) idle.step([noInput()]);
      track.rides.forEach((r, i) => {
        const race = new Race(track, [emptyLoadout()], seed);
        race.unpack(idle.pack());
        const b = race.balls[0];
        b.ride = i;
        b.rideT = 0;
        while (b.ride >= 0) race.step([noInput()]);
        expect(b.idx).toBe(r.s1);
        for (let k = 0; k < 240 && !b.grounded; k++) race.step([noInput()]);
        expect(b.grounded, `seed ${seed}, ${r.kind} ${i}`).toBe(true);
        expect(b.falls).toBe(0);
      });
      warps += track.gates.filter((g) => g.halfWidth < 2 && g.rides.length === 1).length;
    }
    expect(warps / seeds.length).toBeGreaterThan(2);
  });

  it('give a small boost through each flaming ring, and out of every hidden way in', () => {
    const track = generateTrack(seeds[0]);
    track.hazards = [];
    const secret = track.gates.filter((g) => g.up !== undefined);
    expect(secret.length).toBeGreaterThan(0);
    for (const g of secret) {
      const race = new Race(track, [emptyLoadout()], 1);
      while (race.time < 0.1) race.step([noInput()]);
      const b = race.balls[0];
      b.p = { ...track.rides[g.rides[0]].pts[0] };
      race['board'](b, g.rides[0]);
      expect(track.rides[b.ride].hoops.length).toBeGreaterThan(1);
      while (b.ride >= 0) race.step([noInput()]);
      expect(b.boostT).toBeGreaterThan(0.5);
      expect(b.boostPower).toBeCloseTo(0.4);
      expect(race.events.filter((e) => e.type === 'pad' && e.kind === 'boost')).toHaveLength(track.rides[g.rides[0]].hoops.length);
    }
  });

  it('from three mystery pipes go three ways, and take turns', () => {
    let seed = 0;
    let track = generateTrack(seed);
    while (!track.pieces.includes('mystery')) track = generateTrack(++seed);
    const gates = track.gates.filter((g) => g.rides.length > 1);
    expect(gates).toHaveLength(3);
    const went = new Set<number>();
    for (let t = 0; t < 12; t++) {
      const race = new Race(track, [emptyLoadout()], 1);
      race.time = t * 1.5;
      const now = gates.map((g) => {
        const b = race.balls[0];
        const s = track.samples[g.i0];
        b.ride = -1;
        b.p = { x: s.p.x + s.r.x * (g.slot - 1) * 3, y: s.p.y + 1, z: s.p.z + s.r.z * (g.slot - 1) * 3 };
        b.v = { x: s.t.x * 20, y: 0, z: s.t.z * 20 };
        b.idx = g.i0;
        race.step([noInput()]);
        race.time -= TICK;
        return b.ride;
      });
      expect(new Set(now).size).toBe(3);
      went.add(now[0]);
    }
    expect(went.size).toBe(3);
  });
});

describe('forks', () => {
  const drive = (seed: number, k: number, way: number) => {
    const track = generateTrack(seed);
    const fork = track.forks[k];
    track.hazards = [];
    const race = new Race(track, [emptyLoadout()], seed);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    race['place'](b, fork.i0 - 20);
    b.safeIdx = b.idx;
    b.v = { x: track.samples[b.idx].t.x * 25, y: 0, z: track.samples[b.idx].t.z * 25 };
    const bot = new Bot(0, seed, 'normal');
    bot['judgedFork'] = k;
    bot['way'] = way;
    bot['judgedGate'] = track.gates[0];
    const on = new Set<number>();
    let last = b.s;
    let jump = 0;
    let was = true;
    for (let t = 0; t < 40 * 120 && b.idx !== fork.i1 + 12 && !(track.samples[b.idx].strip === 0 && b.idx > fork.i1 + 12); t++) {
      race.step([bot.think(race, TICK)]);
      if (b.falls) break;
      // Landing on another road from a flight is a real change of place.
      if (b.grounded && was) jump = Math.max(jump, Math.abs(b.s - last));
      was = b.grounded;
      last = b.s;
      on.add(track.samples[b.idx].strip);
    }
    return { b, on, jump, fork, track };
  };

  it('come twice to a course, and every way leads through', () => {
    let runs = 0;
    let through = 0;
    for (const seed of seeds.slice(0, 20)) {
      const { forks } = generateTrack(seed);
      expect(forks, `seed ${seed}`).toHaveLength(2);
      forks.forEach((f, k) => {
        expect(f.ways.length).toBeGreaterThan(0);
        for (const way of [0, ...f.ways]) {
          const r = drive(seed, k, way);
          runs++;
          if (r.b.falls) continue;
          through++;
          expect(r.on.has(way), `seed ${seed}, fork ${k}, way ${way}`).toBe(true);
          expect(r.b.idx).toBeGreaterThan(r.fork.i1);
          // Changing from one road to another barely moves a ball in the standings.
          expect(r.jump).toBeLessThan(9);
        }
      });
    }
    expect(through / runs).toBeGreaterThan(0.8);
  }, 30000);

  it('put a ball that falls back at the checkpoint before them', () => {
    const track = generateTrack(5);
    const race = new Race(track, [emptyLoadout()], 5);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    const fork = track.forks[1];
    race['place'](b, track.strips[fork.ways[0]].i0 + 30);
    b.safeIdx = b.idx;
    b.marks = track.checkpoints.filter((m) => m < fork.i0).length;
    race['fall'](b);
    while (b.state === 'falling') race.step([noInput()]);
    expect(b.idx).toBe(track.checkpoints[b.marks - 1]);
  });

  it('never bring two roads closer than a car is tall, except where they meet', () => {
    for (const seed of seeds) {
      const track = generateTrack(seed);
      const S = track.samples;
      for (const f of track.forks) {
        const roads = [[f.i0, f.i1], ...f.ways.map((w) => [track.strips[w].i0, track.strips[w].i1])].map(([a, z]) => S.slice(a + 28, z - 28));
        roads.forEach((r, i) => roads.slice(i + 1).forEach((q) => {
          for (const a of r) for (const c of q) if (Math.hypot(a.p.x - c.p.x, a.p.z - c.p.z) < 8) expect(Math.abs(a.p.y - c.p.y), `seed ${seed}`).toBeGreaterThan(9);
        }));
      }
    }
  });
});

describe('wide roads', () => {
  it('come twice to a course, and everyone fits side by side', () => {
    const wide = ['speedway', 'plaza', 'lanes', 'dunes', 'hourglass', 'crossing', 'islands'];
    const seen = new Set<string>();
    for (const seed of seeds) {
      const t = generateTrack(seed);
      const here = t.pieces.filter((p) => wide.includes(p));
      expect(here.length, `seed ${seed}`).toBeGreaterThan(1);
      here.forEach((p) => seen.add(p));
      expect(Math.max(...t.samples.slice(0, t.mainLen).map((s) => s.hw))).toBeGreaterThan(8);
    }
    expect(seen.size).toBe(wide.length);
  });

  it('never have another road running through their edges', () => {
    for (const seed of seeds) {
      const t = generateTrack(seed);
      const S = t.samples;
      for (let i = 0; i < t.mainLen; i += 4) {
        if (S[i].hw < 8 || S[i].gap) continue;
        for (let j = 0; j < t.mainLen; j += 4) {
          if (Math.abs(i - j) < 60 || S[j].gap || Math.abs(S[i].p.y - S[j].p.y) > 4) continue;
          expect(Math.hypot(S[i].p.x - S[j].p.x, S[i].p.z - S[j].p.z), `seed ${seed}, ${i} and ${j}`).toBeGreaterThan(S[i].hw + S[j].hw - 1);
        }
      }
    }
  });
});

describe('fans', () => {
  it('push a ball sideways, but not off a road it is steering along', () => {
    const track = having((t) => t.winds.length);
    const w = track.winds[0];
    const race = new Race(track, [emptyLoadout()], 1);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    race['place'](b, w.i0 - 8);
    b.safeIdx = b.idx;
    b.shieldT = 0;
    const s = track.samples[b.idx];
    b.v = { x: s.t.x * 38, y: 0, z: s.t.z * 38 };
    while (b.idx < w.i1 - 2) race.step([{ ...noInput(), throttle: 1 }]);
    expect(b.lat * Math.sign(w.push)).toBeGreaterThan(1);
    expect(b.falls).toBe(0);
  });
});

describe('caves and alleys', () => {
  it('keep a ball between their walls and under their roof', () => {
    for (const kind of ['cave', 'alley'] as const) {
      const track = having((t) => t.covers.some((c) => c.kind === kind && c.i0 < t.mainLen))!;
      track.hazards = [];
      const c = track.covers.find((o) => o.kind === kind && o.i0 < track.mainLen)!;
      for (const side of [-1, 1]) {
        const race = new Race(track, [emptyLoadout()], 1);
        while (race.time < 0.1) race.step([noInput()]);
        const b = race.balls[0];
        race['place'](b, c.i0 + 6);
        b.safeIdx = b.idx;
        const s = track.samples[b.idx];
        b.v = { x: s.t.x * 30 + s.r.x * side * 25, y: 20, z: s.t.z * 30 + s.r.z * side * 25 };
        for (let i = 0; i < 400 && b.idx < c.i1 - 2; i++) {
          race.step([{ ...noInput(), throttle: 1, steer: side }]);
          if (b.idx >= c.i1) break;
          expect(Math.abs(b.lat)).toBeLessThan(c.half + 0.6);
          if (kind === 'cave') expect(b.p.y - track.samples[b.idx].p.y).toBeLessThan(c.high + 1);
        }
        expect(b.falls).toBe(0);
      }
    }
  }, 30000);
});

describe('reasons to brake', () => {
  /** One ball alone on the road, `back` metres before sample `idx`, rolling at `speed` and `lat` off centre. */
  function roll(track: ReturnType<typeof generateTrack>, idx: number, back: number, lat: number, speed: number) {
    const race = new Race(track, [emptyLoadout()], 1);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    race['place'](b, idx - back);
    b.safeIdx = b.idx;
    const s = track.samples[b.idx];
    b.p = { x: s.p.x + s.r.x * lat, y: s.p.y + s.r.y * lat + 1, z: s.p.z + s.r.z * lat };
    b.v = { x: s.t.x * speed, y: s.t.y * speed, z: s.t.z * speed };
    return { race, b };
  }
  const has = (p: string) => having((t) => (t.pieces as string[]).includes(p))!;

  it('are on every course: at least two slow stretches, with a bend too sharp for full speed', () => {
    for (const seed of seeds) {
      const t = generateTrack(seed);
      expect(t.pieces.filter((p) => ['hairpins', 'corners', 'chicane', 'corkscrew', 'trapdoors'].includes(p)).length).toBeGreaterThan(1);
      const { topSpeed, turn } = statsFor(emptyLoadout());
      expect(Math.max(...t.samples.slice(0, t.mainLen).map((s) => Math.abs(s.k)))).toBeGreaterThan((turn / topSpeed) * 1.15);
    }
  });

  it('trapdoors lead down to the next road, however fast you cross them', () => {
    const track = has('trapdoors');
    for (const h of track.holes.filter((x) => x.ride >= 0))
      for (const speed of [8, 25, 55]) {
        const { race, b } = roll(track, h.i0, 5, (h.l0 + h.l1) / 2, speed);
        for (let i = 0; i < 480 && !(b.idx > h.i1 + 16 && b.grounded); i++) race.step([noInput()]);
        expect(b.idx, `at ${speed}`).toBeGreaterThan(h.i1 + 16);
        expect(b.falls).toBe(0);
      }
  });

  it('red holes swallow a ball at any speed', () => {
    const track = has('cheese');
    track.gates = [];
    const h = track.holes.find((x) => x.ride < 0)!;
    for (const speed of [10, 45, 60]) {
      const { race, b } = roll(track, h.i0, 4, (h.l0 + h.l1) / 2, speed);
      for (let i = 0; i < 240 && b.state === 'racing'; i++) race.step([noInput()]);
      expect(b.state, `at ${speed}`).toBe('falling');
    }
  });

  it('walls stop a ball that misses the opening and pass one that finds it', () => {
    const track = has('slalom');
    const w = track.walls.find((x) => x.l0 < x.l1)!;
    const mid = (w.l0 + w.l1) / 2;
    const through = roll(track, w.i, 8, mid, 30);
    const missed = roll(track, w.i, 8, -mid, 30);
    for (const { race } of [through, missed]) for (let i = 0; i < 60; i++) race.step([noInput()]);
    expect(through.b.idx).toBeGreaterThan(w.i + 2);
    expect(missed.b.idx).toBeLessThan(w.i);
  });
});

describe('checkpoints', () => {
  const at = (seed = 5) => {
    const race = new Race(generateTrack(seed), [emptyLoadout()], seed);
    while (race.time < 0.1) race.step([noInput()]);
    return { race, b: race.balls[0], marks: race.track.checkpoints };
  };
  const land = (race: Race, idx: number) => {
    const b = race.balls[0];
    race['place'](b, idx - 6);
    b.safeIdx = b.idx;
    const { t } = race.track.samples[b.idx];
    b.v = { x: t.x * 20, y: 0, z: t.z * 20 };
    for (let i = 0; i < 90; i++) race.step([noInput()]);
  };

  it('line every course, on road with room to start again', () => {
    for (const seed of seeds) {
      const { race, marks } = at(seed);
      expect(marks.length, `seed ${seed}`).toBeGreaterThan(5);
      for (const m of marks) expect(race['respawnIdx'](m)).toBe(m);
    }
  });

  it('are never undone by dropping onto a road further back', () => {
    const { race, b, marks } = at();
    land(race, marks[2] + 1);
    expect(b.marks).toBe(3);
    expect(race.events.filter((e) => e.type === 'checkpoint')).toHaveLength(1);
    const back = b.safeIdx;
    race['place'](b, marks[0] + 1);
    while (b.state === 'racing') race.step([noInput()]);
    while (b.state === 'falling') race.step([noInput()]);
    expect(b.idx).toBeGreaterThan(back - 40);
  });

  it('do not count on a shortcut road, whose falls put you back before them', () => {
    const { race, b } = at();
    const strip = race.track.strips[1];
    // As if a checkpoint stood beside the shortcut, with none after it.
    race.track.checkpoints = [Math.round(strip.s0) + 2];
    land(race, Math.round(strip.s0) - 40);
    const s = race.track.samples[strip.i0 + 12];
    race['place'](b, strip.i0 + 12);
    b.s = strip.s0 + 10;
    b.p = { x: s.p.x, y: s.p.y + 1.2, z: s.p.z };
    for (let i = 0; i < 60; i++) race.step([noInput()]);
    expect(race.track.samples[b.idx].strip).toBe(1);
    expect(b.marks).toBe(0);
  });

  it('are not skipped by the handful by dropping onto a road far ahead', () => {
    const { race, b, marks } = at();
    land(race, marks[0] + 1);
    race['place'](b, marks[4] + 1);
    while (b.state === 'racing') race.step([noInput()]);
    while (b.state === 'falling') race.step([noInput()]);
    expect(b.idx).toBeLessThan(marks[1]);
  });

  it('are where a ball starts again, however far past them it fell or popped', () => {
    const { race, b, marks } = at();
    land(race, marks[2] + 1);
    for (const end of ['fall', 'pop']) {
      race['place'](b, marks[3] - 6);
      b.safeIdx = b.idx;
      b.shieldT = 0;
      if (end === 'fall') race['fall'](b);
      else race.damage(b, 1000, -1);
      expect(b.state).not.toBe('racing');
      while (b.state !== 'racing') race.step([noInput()]);
      expect(b.idx, end).toBe(marks[2]);
    }
  });

  it('count only when a ball goes through the hoop, not round it or over it', () => {
    for (const [out, up, counts] of [[0, 1, true], [1, 1, false], [0, 12, false]] as const) {
      const { race, b, marks } = at();
      const s = race.track.samples[marks[0] - 1];
      race['place'](b, marks[0] - 1);
      b.safeIdx = b.idx;
      const lat = out * (s.hw + 4);
      b.p = { x: s.p.x + s.r.x * lat, y: s.p.y + up, z: s.p.z + s.r.z * lat };
      b.v = { x: s.t.x * 30, y: 0, z: s.t.z * 30 };
      for (let i = 0; i < 12; i++) race.step([noInput()]);
      expect(b.marks).toBe(counts ? 1 : 0);
      expect(race.events.some((e) => e.type === 'missed')).toBe(!counts);
    }
  });

  it('and so does the finish', () => {
    const { race, b } = at();
    const { finishIdx, samples } = race.track;
    const s = samples[finishIdx - 1];
    const go = (up: number, way: number, from: number) => {
      race['place'](b, finishIdx + from);
      b.safeIdx = b.idx;
      b.p.y = samples[b.idx].p.y + up;
      b.v = { x: s.t.x * 30 * way, y: 0, z: s.t.z * 30 * way };
      for (let i = 0; i < 20; i++) race.step([noInput()]);
    };
    go(14, 1, -1);
    expect(b.state).toBe('racing');
    expect(b.idx).toBeGreaterThan(finishIdx);
    expect(race.events.some((e) => e.type === 'missed' && e.finish)).toBe(true);
    // Turning round and going back through is fine.
    go(1, -1, 2);
    expect(b.state).toBe('finished');
  });

  it('come often enough that a fall never costs a whole section', () => {
    for (const seed of seeds) {
      const { race, marks } = at(seed);
      const all = [race.track.startIdx, ...marks, race.track.finishIdx];
      const most = Math.max(...all.slice(1).map((m, i) => m - all[i]));
      expect(most, `seed ${seed}`).toBeLessThan(420);
      expect(marks.length, `seed ${seed}`).toBeGreaterThan(12);
    }
  });

  it('carry on anyone who keeps falling before the next one', () => {
    const { race, b, marks } = at();
    land(race, marks[1] + 1);
    for (let n = 0; n < 3; n++) {
      expect(b.idx).toBeLessThan(marks[2]);
      race['fall'](b);
      while (b.state === 'falling') race.step([noInput()]);
    }
    expect(b.idx).toBe(marks[2]);
  });
});

describe('races', () => {
  it('change their rules from the second one on', () => {
    expect(twistFor(5, 1)).toBe('none');
    const seen = new Set(seeds.map((s) => twistFor(s, 2)));
    expect(seen.has('none')).toBe(false);
    expect(seen.size).toBeGreaterThan(4);
    const giant = new Race(generateTrack(1), [emptyLoadout()], 1, 'giant');
    expect(giant.balls[0].stats.radius).toBeGreaterThan(1.5);
  });

  it('knock a ball away from whatever is in the road', () => {
    const track = having((t) => t.hazards.some((h) => h.kind === 'bumper'))!;
    const h = track.hazards.find((x) => x.kind === 'bumper')!;
    const race = new Race(track, [emptyLoadout()], 1);
    while (race.time < 0.1) race.step([noInput()]);
    const s = track.samples[h.idx];
    const b = race.balls[0];
    b.idx = h.idx - 3;
    b.p = { x: s.p.x + s.r.x * h.lat - s.t.x * 3, y: s.p.y + 1.4, z: s.p.z + s.r.z * h.lat - s.t.z * 3 };
    b.v = { x: s.t.x * 30, y: 0, z: s.t.z * 30 };
    for (let i = 0; i < 20; i++) race.step([noInput()]);
    expect(race.events.some((e) => e.type === 'bonk')).toBe(true);
    expect(b.v.x * s.t.x + b.v.z * s.t.z).toBeLessThan(0);
  });

  it('has plenty in the way on every course, but never right after a checkpoint', () => {
    const kinds = new Set<string>();
    for (const seed of seeds) {
      const { hazards, checkpoints, mainLen } = generateTrack(seed);
      expect(hazards.length, `seed ${seed}`).toBeGreaterThan(20);
      for (const h of hazards) {
        kinds.add(h.kind);
        if (h.idx < mainLen) for (const m of checkpoints) expect(m > h.to - 5 && m < h.idx + 1, `seed ${seed}, ${h.kind} at ${h.idx}`).toBe(false);
      }
    }
    for (const k of ['puncher', 'windmill', 'mole']) expect(kinds).toContain(k);
  });

  it('has a lift or a plinko wall and a moving floor on every course', () => {
    for (const seed of seeds) {
      const { pieces } = generateTrack(seed);
      expect(pieces.some((p) => p === 'lift' || p === 'plinko'), `seed ${seed}`).toBe(true);
      expect(pieces.some((p) => p === 'conveyors' || p === 'turntables'), `seed ${seed}`).toBe(true);
    }
  });

  it('lets a ball into a lift only while its doors are open, and takes it to the top', () => {
    const track = having((t) => t.lifts.length);
    const l = track.lifts[1];
    const race = new Race(track, [emptyLoadout()], 1);
    while (race.time < 0.1) race.step([noInput()]);
    const b = race.balls[0];
    race['place'](b, l.i - 8);
    b.safeIdx = b.idx;
    b.yaw = track.samples[l.i].heading;
    const bottom = b.p.y;
    let shut = false;
    while (race.time < 20 && b.ride < 0) {
      race.step([{ ...noInput(), throttle: 1 }]);
      if (liftClock(l, race.time) >= LIFT_OPEN) {
        expect(b.ride).toBe(-1);
        expect(b.idx).toBeLessThanOrEqual(l.i + 1);
        shut = true;
      }
    }
    expect(shut || liftClock(l, race.time) < LIFT_OPEN).toBe(true);
    while (b.ride >= 0) race.step([noInput()]);
    for (let i = 0; i < 60; i++) race.step([noInput()]);
    expect(b.p.y - bottom).toBeGreaterThan(l.high - 2);
    expect(b.falls).toBe(0);
  });

  it('lets anything drop down a plinko wall without falling off or getting stuck', () => {
    const track = having((t) => t.pieces.includes('plinko'));
    const c = track.covers.find((o) => o.kind === 'glass')!;
    for (const radius of [0.6, 1, 1.45, 2.2, 2.9])
      for (let k = -4; k <= 4; k++) {
        const race = new Race(track, [emptyLoadout()], 1);
        while (race.time < 0.1) race.step([noInput()]);
        const b = race.balls[0];
        b.stats.radius = radius;
        race['place'](b, c.i0 - 4);
        b.safeIdx = b.idx;
        const s = track.samples[b.idx];
        b.p = { x: s.p.x + s.r.x * k * 1.9, y: s.p.y + radius, z: s.p.z + s.r.z * k * 1.9 };
        b.yaw = s.heading;
        const until = race.time + 15;
        while (race.time < until && b.idx < c.i1 + 20) race.step([{ ...noInput(), throttle: 1 }]);
        expect(b.falls, `radius ${radius} from ${k}`).toBe(0);
        expect(b.idx, `radius ${radius} from ${k}`).toBeGreaterThanOrEqual(c.i1 + 20);
      }
  });

  it('moves a ball along on a belt and round on a turntable', () => {
    const drift = (kind: 'belts' | 'discs') => {
      const track = having((t) => t[kind].length);
      const race = new Race(track, [emptyLoadout()], 1);
      while (race.time < 0.1) race.step([noInput()]);
      const b = race.balls[0];
      const belt = track.belts[0];
      race['place'](b, kind === 'belts' ? belt.i0 + 20 : track.discs[0].idx);
      b.safeIdx = b.idx;
      if (kind === 'belts') {
        const s = track.samples[b.idx];
        const lat = (belt.l0 + belt.l1) / 2;
        b.p.x += s.r.x * lat;
        b.p.z += s.r.z * lat;
      }
      b.v = { x: 0, y: 0, z: 0 };
      while (!b.grounded) race.step([noInput()]);
      const [s, yaw] = [b.s, b.yaw];
      for (let i = 0; i < 60; i++) race.step([noInput()]);
      return { gone: (b.s - s) * (belt ? Math.sign(belt.push) : 1), turned: Math.abs(b.yaw - yaw) };
    };
    expect(drift('belts').gone).toBeGreaterThan(5);
    expect(drift('discs').turned).toBeGreaterThan(0.4);
  });

  it('can be finished on every course by plain, un-upgraded balls', () => {
    let home = 0;
    for (const seed of seeds) {
      const n = runRace(seed).balls.filter((b) => b.state === 'finished').length;
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      home += n;
    }
    // Hardly anyone is still out there when the time after the first one home runs out.
    expect(home / seeds.length / 4).toBeGreaterThan(0.8);
  }, 30000);

  it('put a fallen ball back on the road after a delay', () => {
    const race = new Race(generateTrack(2), [emptyLoadout(), emptyLoadout()], 1);
    const idle = [noInput(), noInput()];
    while (race.time < 0.1) race.step(idle);
    const b = race.balls[0];
    const side = race.track.samples[b.idx].r;
    b.p.x += side.x * 15;
    b.p.z += side.z * 15;
    let fell = 0;
    let back = 0;
    for (let i = 0; i < 1200 && !back; i++) {
      race.step(idle);
      for (const e of race.events) {
        if (e.type === 'fall') fell = race.time;
        if (e.type === 'respawn') back = race.time;
      }
      race.events.length = 0;
    }
    expect(fell).toBeGreaterThan(0);
    expect(back - fell).toBeGreaterThan(0.5);
    expect(Math.abs(b.lat)).toBeLessThan(1);
  });

  it('pop a ball that runs out of health and bring it back full', () => {
    const race = new Race(generateTrack(1), [emptyLoadout(), emptyLoadout()], 1);
    const idle = [noInput(), noInput()];
    while (race.time < 0.1) race.step(idle);
    race.damage(race.balls[1], 500, 0);
    expect(race.balls[1].state).toBe('popped');
    for (let i = 0; i < 300; i++) race.step(idle);
    expect(race.balls[1].state).toBe('racing');
    expect(race.balls[1].health).toBe(100);
  });

  it('run abilities on a cooldown', () => {
    const l = emptyLoadout();
    applyUpgrade(l, 'superjump');
    const race = new Race(generateTrack(1), [l, emptyLoadout()], 1);
    const fire = [{ ...noInput(), use: 0 }, noInput()];
    while (race.time < 3) race.step(fire);
    expect(race.events.filter((e) => e.type === 'use')).toHaveLength(1);
    expect(race.balls[0].cooldowns[0]).toBeGreaterThan(2.5);
  });
});

describe('scoring', () => {
  const after = (...orders: number[][]) => {
    const m = new Match(4, 1, 'races', 50);
    for (const o of orders) m.finishRace(o);
    return m;
  };

  it('pays every place', () => {
    const m = after([0, 1, 2, 3], [2, 1, 3, 0]);
    expect(m.scores()).toEqual([12, 14, 14, 6]);
    expect(m.champion()).toBe(-1);
  });

  it('splits equal points by wins, then by the latest race', () => {
    expect(after([0, 1, 2, 3], [2, 1, 3, 0]).standings()).toEqual([2, 1, 0, 3]);
    expect(after([0, 1, 2, 3], [1, 0, 3, 2]).standings()).toEqual([1, 0, 3, 2]);
  });

  it('crowns whoever has the most points, not whoever won the last race', () => {
    const m = after(...Array(3).fill([0, 1, 2, 3]), [1, 0, 2, 3], [0, 1, 2, 3], [1, 0, 2, 3]);
    expect(m.scores().slice(0, 2)).toEqual([54, 48]);
    expect(m.champion()).toBe(0);
    expect(Match.load(structuredClone(m.save())).champion()).toBe(0);
  });

  it('ends the match at the chosen target', () => {
    for (const target of TARGETS) {
      const m = new Match(4, 1, 'races', target);
      while (m.champion() < 0) m.finishRace([0, 1, 2, 3]);
      expect(m.history).toHaveLength(target / 10);
      expect(Match.load(structuredClone(m.save())).target).toBe(target);
    }
  });

  it('gives the Nutback Bonus for a win from 10 or more behind, and only then', () => {
    const m = after([0, 1, 2, 3]);
    // Racer 3 is 8 behind: not far enough.
    expect(m.trailing(3)).toBe(false);
    m.finishRace([1, 0, 2, 3]);
    expect(m.scores()).toEqual([17, 17, 8, 4]);
    expect([0, 1, 2, 3].map((i) => m.trailing(i))).toEqual([false, false, false, true]);
    m.finishRace([3, 0, 1, 2]);
    expect(m.scores()).toEqual([24, 21, 10, 19]);
    expect(m.nutbacks()).toEqual([-1, -1, 3]);
    // Exactly 14 behind and second: no bonus for that.
    m.finishRace([0, 2, 1, 3]);
    expect(m.nutbacks()).toEqual([-1, -1, 3, -1]);
    expect(Match.load(structuredClone(m.save())).scores()).toEqual([34, 25, 17, 21]);
  });
});

describe('sudden death', () => {
  const tied = () => {
    const m = new Match(4, 1, 'races', 30);
    for (const o of [[0, 1, 2, 3], [1, 0, 2, 3], [0, 1, 2, 3], [1, 0, 2, 3]]) m.finishRace(o);
    return m;
  };

  it('follows when two reach the target in the same round, and its winner takes the match', () => {
    let m = tied();
    expect(m.scores()).toEqual([34, 34, 16, 8]);
    expect([m.suddenDue, m.champion(), m.miniDue]).toEqual([true, -1, false]);
    const road = m.trackSeed();
    m.startSudden();
    m = Match.load(structuredClone(m.save()));
    expect(m.sudden).toEqual({ racers: [1, 0], order: null });
    expect(m.trackSeed()).not.toBe(road);
    expect([m.suddenDue, m.champion(), m.trailing(3)]).toEqual([false, -1, false]);
    m.finishRace([0, 1, 2, 3]);
    expect([m.suddenDue, m.champion()]).toEqual([false, 0]);
    expect([m.winners, m.losers]).toEqual([[0], [1]]);
    // No points for it, and the winner stands on top all the same.
    expect(m.scores()).toEqual([34, 34, 16, 8]);
    expect(m.standings()).toEqual([0, 1, 2, 3]);
  });

  it('is a race between those two alone, over as soon as one is home', () => {
    for (const seed of [3, 8]) {
      const race = runRace(seed, Array.from({ length: 4 }, emptyLoadout), [3, 1]);
      expect(race.balls.map((b) => b.state === 'out')).toEqual([true, false, true, false]);
      expect(new Set(race.order().slice(0, 2))).toEqual(new Set([1, 3]));
      const best = race.balls[race.order()[0]];
      expect(best.state).toBe('finished');
      expect(race.time - best.finishTime).toBeLessThan(4);
    }
  });

  it('from a host is checked', () => {
    const sync = (sudden: unknown) => {
      const m = tied();
      m.startSudden();
      return { t: 'sync', phase: 'race', you: 1, difficulty: 'normal', play: 'races', target: 30, maps: [], fill: true, raceId: 1, times: [], pickLeft: 0, spun: 0, record: null, seats: Array.from({ length: 4 }, () => ({ name: 'A', human: true })), match: { ...structuredClone(m.save()), sudden } } as unknown as Parameters<typeof checkSync>[0];
    };
    for (const ok of [null, { racers: [1, 0], order: null }, { racers: [1, 0], order: [0, 1] }]) expect(checkSync(sync(ok)).match.sudden).toEqual(ok);
    for (const bad of [{ racers: [1], order: null }, { racers: [1, 7], order: null }, { racers: [1, 1], order: null }, { racers: [1, 0], order: [2, 0] }]) expect(() => checkSync(sync(bad))).toThrow();
  });
});

describe('drafting', () => {
  it('goes last place first, and nobody can take a taken upgrade', () => {
    const m = new Match(4, 3);
    m.finishRace([2, 0, 3, 1]);
    const d = m.startDraft();
    expect(new Set(d.options).size).toBe(4);
    expect(m.picker()).toBe(1);
    expect(m.pick(d.options[0])).not.toBeNull();
    expect(m.picker()).toBe(3);
    expect(m.pick(d.options[0])).toBeNull();
    m.pick(d.options[1]);
    m.pick(d.options[2]);
    // Whoever picks last gets the one left over.
    expect(m.available()).toEqual([d.options[3]]);
    m.pick(d.options[3]);
    expect(m.picker()).toBe(-1);
  });

  it('fills at most five ability keys', () => {
    const l = emptyLoadout();
    for (const id of ['boost', 'missile', 'pull', 'pulse', 'reverse'] as const) applyUpgrade(l, id);
    applyUpgrade(l, 'boost');
    expect(draftEffect(l, 'superjump')).toEqual({ kind: 'replace', slot: 1, old: 'missile' });
    applyUpgrade(l, 'superjump');
    expect(l.actives).toHaveLength(MAX_SLOTS);
    applyUpgrade(l, 'size');
    expect(statsFor(l).radius).toBeGreaterThan(1);
  });

  it('plays a full match to the points target with upgraded bots', () => {
    const m = new Match(4, 77);
    const rng = new Rng(5);
    expect(rollDraft(rng, 4)).toHaveLength(4);
    let champ = -1;
    while (champ < 0) {
      const race = runRace(m.trackSeed(), m.loadouts, m.sudden?.racers);
      champ = m.finishRace(race.order());
      if (champ >= 0) break;
      if (m.suddenDue) {
        m.startSudden();
        continue;
      }
      m.startDraft();
      while (m.picker() >= 0) m.pick(botDraft(m.available(), m.loadouts[m.picker()], rng));
      m.nextRound();
    }
    expect(m.scores()[champ]).toBeGreaterThanOrEqual(m.target);
    if (!m.sudden) expect(m.scores()[champ]).toBe(Math.max(...m.scores()));
    expect(m.target).toBe(70);
    expect(m.round).toBeLessThanOrEqual(13);
  });
});

describe('item boxes on the road', () => {
  /** Two balls on their own, the first one with a weapon in hand and the other `gap` metres ahead. */
  function armed(id: WeaponId, gap: number) {
    const race = new Race(generateTrack(1), [emptyLoadout(), emptyLoadout()], 1);
    const idle = [noInput(), noInput()];
    while (race.time < 0.1) race.step(idle);
    race.balls.forEach((b, i) => race['place'](b, race.track.startIdx + 12 + i * gap));
    for (let i = 0; i < 90; i++) race.step(idle);
    const [me, foe] = race.balls;
    race['arm'](me, id, me.p);
    race.events.length = 0;
    return { race, me, foe, fire: () => race.step([{ ...noInput(), use: WEAPON_SLOT }, noInput()]), wait: (s: number) => { for (let i = 0; i < s * 120; i++) race.step(idle); } };
  }

  it('stand in rows on whole, open road on every course', () => {
    for (const seed of seeds) {
      const t = generateTrack(seed);
      expect(t.crates.length, `seed ${seed}`).toBeGreaterThanOrEqual(12);
      for (const c of t.crates) {
        const s = t.samples[c.idx];
        expect(s.gap).toBe(false);
        expect(Math.abs(c.lat)).toBeLessThan(s.hw - 0.8);
        expect(t.holes.some((h) => c.idx >= h.i0 && c.idx < h.i1)).toBe(false);
      }
    }
  });

  it('give one weapon to whoever drives in, and come back', () => {
    const { race, me, foe, wait } = armed('turbo', 10);
    me.weapon = -1;
    const c = race.track.crates[1];
    race['place'](me, c.idx);
    wait(0.5);
    expect(me.weapon).toBeGreaterThanOrEqual(0);
    expect(race.events.filter((e) => e.type === 'box' && e.ball === 0)).toHaveLength(1);
    foe.state = 'finished';
    expect(race.cratesTaken.has(1)).toBe(true);
    wait(CRATE_BACK);
    expect(race.cratesTaken.size).toBe(0);
  });

  it.each([['rockets', 14], ['glove', 6], ['bomb', 14]] as const)('%s hit a rival on the road', (id, gap) => {
    const d = armed(id, gap);
    expect(d.race['aim'](0, WEAPON_SLOT)).toEqual([1]);
    d.fire();
    d.wait(1.6);
    expect(d.race.events.some((e) => e.type === 'hit' && e.with === id && e.target === 1)).toBe(true);
    expect(d.foe.health).toBeLessThan(100);
  });

  it('mega and turbo help the one who fires them, for a while', () => {
    const big = armed('mega', 30);
    big.fire();
    expect(big.me.stats.radius).toBeGreaterThan(1.8);
    const copy = new Race(big.race.track, big.race.balls.map((b) => b.loadout), 1);
    copy.unpack(big.race.pack());
    expect(copy.balls[0].stats).toEqual(big.me.stats);
    big.wait(6.2);
    expect(big.me.stats.radius).toBe(1);
    const fast = armed('turbo', 30);
    fast.fire();
    expect(fast.me.boostT).toBeGreaterThan(2);
    expect(fast.me.weapon).toBe(-1);
  });
});

describe('abilities', () => {
  /** Ball 0 has the ability on key 1. Ball 1 sits `gap` samples ahead on a straight start. */
  function duel(ability: ActiveId, gap = 8, extra: UpgradeId[] = [], victim: UpgradeId[] = []) {
    const [a, b] = [emptyLoadout(), emptyLoadout()];
    applyUpgrade(a, ability);
    extra.forEach((u) => applyUpgrade(a, u));
    victim.forEach((u) => applyUpgrade(b, u));
    const race = new Race(generateTrack(1), [a, b], 1);
    const idle = [noInput(), noInput()];
    while (race.time < 0.1) race.step(idle);
    race.balls.forEach((o, i) => race['place'](o, race.track.startIdx + 2 + i * gap));
    for (let i = 0; i < 90; i++) race.step(idle);
    race.events.length = 0;
    return { race, me: race.balls[0], foe: race.balls[1], fire: () => race.step([{ ...noInput(), use: 0 }, noInput()]), wait: (s: number) => { for (let i = 0; i < s * 120; i++) race.step(idle); } };
  }
  const hits = (r: Race) => r.events.filter((e) => e.type === 'hit');

  it.each(['missile', 'pull', 'pulse', 'reverse', 'freeze', 'swap'] as const)('%s shows its target first, then says who hit whom', (id) => {
    const d = duel(id);
    expect(d.race.aim(0, 0)).toEqual([1]);
    d.fire();
    d.wait(1);
    expect(hits(d.race)[0]).toMatchObject({ by: 0, target: 1, with: id, blocked: false });
    expect(hits(d.race).filter((e) => e.with === id)).toHaveLength(1);
  });

  it.each(['missile', 'pull', 'pulse', 'reverse', 'freeze', 'swap'] as const)('%s is blocked by a bubble', (id) => {
    const d = duel(id);
    d.foe.bubbleT = 5;
    d.fire();
    d.wait(1);
    expect(hits(d.race).filter((e) => e.with === id)).toMatchObject([{ blocked: true, damage: 0 }]);
    expect(d.foe).toMatchObject({ health: 100, reversedT: 0, slowT: 0 });
    expect(d.foe.s).toBeGreaterThan(d.me.s);
  });

  it('swap trades places, and only with someone ahead', () => {
    const d = duel('swap', 20);
    const [mine, theirs] = [d.me.s, d.foe.s];
    d.fire();
    expect(d.me.s).toBeCloseTo(theirs, 0);
    expect(d.foe.s).toBeCloseTo(mine, 0);
    d.me.cooldowns[0] = 0;
    d.fire();
    expect(d.me.cooldowns[0]).toBe(0);
  });

  it('speed boost kicks off at once, and pull leaves whoever is behind alone', () => {
    const d = duel('boost');
    const before = Math.hypot(d.me.v.x, d.me.v.z);
    d.fire();
    expect(Math.hypot(d.me.v.x, d.me.v.z)).toBeGreaterThan(before + 10);
    expect(duel('pull', -5).race.aim(0, 0)).toEqual([]);
  });

  it('missile pops a plain ball in one hit, and more health survives it', () => {
    const plain = duel('missile');
    plain.fire();
    plain.wait(1);
    expect(plain.race.events.some((e) => e.type === 'pop' && e.ball === 1)).toBe(true);
    const tough = duel('missile', 8, [], ['health']);
    tough.fire();
    tough.wait(1);
    expect(tough.foe.state).toBe('racing');
  });

  it('reverse wears off long before it can be used again', () => {
    const d = duel('reverse');
    d.fire();
    expect(d.foe.reversedT).toBeGreaterThan(4);
    d.wait(5);
    expect(d.foe.reversedT).toBe(0);
    expect(d.me.cooldowns[0]).toBeGreaterThan(20);
  });

  it('wings fly over a long gap, but not for ever or ever faster', () => {
    const flight = (press: (tick: number) => boolean) => {
      const d = duel('wings');
      const y = d.me.p.y;
      d.race.balls[0].shieldT = 0;
      d.fire();
      expect(d.me.wingT).toBeGreaterThan(4.9);
      let top = 0;
      for (let i = 0; i < 4 * 120; i++) {
        d.race.step([{ ...noInput(), jump: press(i) }, noInput()]);
        top = Math.max(top, d.me.p.y - y);
        if (i > 240 && !d.me.grounded) expect(d.me.v.y).toBeGreaterThan(-6);
      }
      d.wait(1);
      expect(d.me.wingT).toBe(0);
      return top;
    };
    const glide = flight(() => false);
    const steady = flight((i) => i % 48 < 6);
    const mashing = flight((i) => i % 4 < 2);
    expect(steady).toBeGreaterThan(glide + 5);
    expect(mashing).toBeLessThan(45);
  });

  it('Turning builds up while you steer instead of kicking in at once', () => {
    /** Steers for a while, lets go, and returns the way turned and the biggest change in turning speed between two ticks. */
    const steer = (picks: number, seconds: number) => {
      const d = duel('boost', 8, Array<UpgradeId>(picks).fill('turn'));
      d.me.shieldT = 0;
      const from = d.me.yaw;
      let jolt = 0;
      let was = 0;
      for (let i = 0; i < (seconds + 0.4) * 120; i++) {
        d.race.step([{ ...noInput(), steer: i < seconds * 120 ? 1 : 0 }, noInput()]);
        jolt = Math.max(jolt, Math.abs(d.me.spin - was));
        was = d.me.spin;
      }
      expect(d.me.spin).toBe(0);
      return { turned: from - d.me.yaw, jolt };
    };
    const [tap, tapped] = [steer(0, 0.1), steer(3, 0.1)];
    // Hardly more than without it for a tap, and a lot more when held.
    expect(tap.turned).toBeCloseTo(0.26, 2);
    expect(tapped.turned).toBeLessThan(tap.turned * 1.6);
    expect(steer(3, 1).turned).toBeGreaterThan(steer(0, 1).turned * 1.9);
    // No sudden change is bigger than the one everybody has.
    expect(steer(3, 1).jolt).toBeLessThan(tap.jolt * 1.05);
  });

  it('goo catches a rival but not its owner', () => {
    const d = duel('goo', -5);
    d.fire();
    expect(d.race.goos).toHaveLength(1);
    d.wait(0.2);
    expect(d.race.goos).toHaveLength(1);
    d.foe.p = { ...d.race.goos[0].p, y: d.race.goos[0].p.y + 1 };
    d.foe.idx = d.me.idx;
    d.me.p.x += 500;
    d.foe.grounded = true;
    d.wait(0.1);
    expect(hits(d.race)).toMatchObject([{ by: 0, target: 1, with: 'goo' }]);
    expect(d.race.goos).toHaveLength(0);
    expect(d.foe.slowT).toBeGreaterThan(1);
  });

  it('passives change damage, healing and jumps', () => {
    const d = duel('boost', 8, ['airjump'], ['armor', 'regen']);
    d.race.damage(d.foe, 40, 0);
    expect(d.foe.health).toBeCloseTo(100 - 20);
    d.wait(2);
    expect(d.foe.health).toBeCloseTo(100, 0);
    const jump = { ...noInput(), jump: true };
    for (const i of [jump, noInput(), jump, noInput(), jump, noInput(), jump]) d.race.step([i, noInput()]);
    expect(d.race.events.filter((e) => e.type === 'jump')).toHaveLength(3);
  });
});
