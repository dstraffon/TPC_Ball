import { describe, expect, it } from 'vitest';
import { Bot, botDraft } from '../src/sim/bot';
import { Match, WINS_NEEDED, rollDraft } from '../src/sim/match';
import { Race, TICK, noInput } from '../src/sim/race';
import { Rng } from '../src/sim/rng';
import { generateTrack } from '../src/sim/track';
import { ActiveId, MAX_SLOTS, UpgradeId, applyUpgrade, draftEffect, emptyLoadout, statsFor } from '../src/sim/upgrades';

const seeds = Array.from({ length: 40 }, (_, i) => i * 7331 + 5);

function runRace(seed: number, loadouts = Array.from({ length: 4 }, emptyLoadout)) {
  const race = new Race(generateTrack(seed), loadouts, seed);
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
      expect(S.length).toBeGreaterThan(700);
      expect(t.gaps.length).toBeGreaterThan(2);
      expect(t.maxY - t.minY).toBeGreaterThan(10);
      for (let i = 0; i < S.length; i += 3)
        for (let j = i + 50; j < S.length; j += 3) {
          const flat = Math.hypot(S[i].p.x - S[j].p.x, S[i].p.z - S[j].p.z);
          if (flat < 9) expect(Math.abs(S[i].p.y - S[j].p.y)).toBeGreaterThan(6);
        }
    }
  });
});

describe('races', () => {
  it('can be finished on every course by plain, un-upgraded balls', () => {
    for (const seed of seeds) {
      const race = runRace(seed);
      expect(race.balls.filter((b) => b.state === 'finished').length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('put a fallen ball back on the road after a delay', () => {
    const race = new Race(generateTrack(1), [emptyLoadout(), emptyLoadout()], 1);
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
    expect(race.balls[0].cooldowns[0]).toBeGreaterThan(4);
  });
});

describe('drafting', () => {
  it('goes last place first, and nobody can take a taken upgrade', () => {
    const m = new Match(4, 3);
    m.finishRace([2, 0, 3, 1]);
    const d = m.startDraft();
    expect(new Set(d.options).size).toBe(5);
    expect(m.picker()).toBe(1);
    expect(m.pick(d.options[0])).not.toBeNull();
    expect(m.picker()).toBe(3);
    expect(m.pick(d.options[0])).toBeNull();
    for (const o of d.options.slice(1, 4)) m.pick(o);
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

  it('plays a full match to five wins with upgraded bots', () => {
    const m = new Match(4, 77);
    const rng = new Rng(5);
    expect(rollDraft(rng)).toHaveLength(5);
    let champ = -1;
    while (champ < 0) {
      const race = runRace(m.trackSeed(), m.loadouts);
      champ = m.finishRace(race.order());
      if (champ >= 0) break;
      m.startDraft();
      while (m.picker() >= 0) m.pick(botDraft(m.available(), m.loadouts[m.picker()], rng));
      m.nextRound();
    }
    expect(m.wins[champ]).toBe(WINS_NEEDED);
    expect(m.round).toBeLessThanOrEqual(17);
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
    expect(d.foe.health).toBeCloseTo(100 - 34);
    d.wait(2);
    expect(d.foe.health).toBeCloseTo(72, 0);
    const jump = { ...noInput(), jump: true };
    for (const i of [jump, noInput(), jump, noInput(), jump]) d.race.step([i, noInput()]);
    expect(d.race.events.filter((e) => e.type === 'jump')).toHaveLength(2);
  });
});
