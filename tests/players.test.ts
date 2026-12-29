import { describe, expect, it } from 'vitest';
import { Sync, checkSync } from '../src/net/protocol';
import { SNAPSHOT_EVERY, snapshot } from '../src/net/sync';
import { makeArena } from '../src/sim/arena';
import { Battle } from '../src/sim/battle';
import { BattleBot } from '../src/sim/battleBot';
import { Bot } from '../src/sim/bot';
import { MINI_IDS, MINIS, MiniBot, sidesFor } from '../src/sim/mini';
import { Tug } from '../src/sim/minis/tug';
import { MINI_POINTS, Match, POINTS, SIZES } from '../src/sim/match';
import { Race, TICK } from '../src/sim/race';
import { generateTrack } from '../src/sim/track';
import { ACTIVE_IDS, applyUpgrade, emptyLoadout } from '../src/sim/upgrades';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
const loadouts = (n: number) => Array.from({ length: n }, emptyLoadout);
/** A snapshot has to fit in one packet. */
const PACKET = 1150;

describe('matches of two to five', () => {
  it.each(SIZES)('%i racers start apart, on the road, close to the line', (n) => {
    for (const seed of [1, 2, 3]) {
      const race = new Race(generateTrack(seed), loadouts(n), seed);
      const { balls, track } = race;
      balls.forEach((a, i) => {
        expect(Math.abs(a.lat)).toBeLessThan(track.samples[a.idx].hw - a.stats.radius);
        for (const b of balls.slice(0, i)) {
          expect(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)).toBeGreaterThan(a.stats.radius + b.stats.radius);
          expect(Math.abs(a.s - b.s)).toBeLessThan(6);
        }
      });
    }
  });

  it.each(SIZES)('%i racers finish a race, and every snapshot fits in a packet', (n) => {
    const all = loadouts(n);
    // More abilities than anyone will draft, to fill the snapshots.
    all.forEach((l, i) => ids(5).forEach((k) => applyUpgrade(l, ACTIVE_IDS[(i * 3 + k) % ACTIVE_IDS.length])));
    const race = new Race(generateTrack(4), all, 4);
    const bots = ids(n).map((i) => new Bot(i, 4, 'normal'));
    let most = 0;
    while (!race.over && race.time < 240) {
      const inputs = bots.map((b) => b.think(race, TICK));
      race.step(inputs);
      race.events = [];
      if (race.tick % SNAPSHOT_EVERY === 0) most = Math.max(most, snapshot(race, 7, inputs, 0).byteLength);
    }
    expect(race.over).toBe(true);
    expect(most).toBeLessThan(PACKET);
  });

  it.each(SIZES)('%i racers battle to the end', (n) => {
    const b = new Battle(makeArena(6), loadouts(n), 6);
    const bots = ids(n).map((i) => new BattleBot(i, 6, 'normal'));
    let most = 0;
    while (!b.over && b.time < 200) {
      const inputs = bots.map((x) => x.think(b, TICK));
      b.step(inputs);
      b.events = [];
      if (b.tick % SNAPSHOT_EVERY === 0) most = Math.max(most, snapshot(b, 7, inputs, 0).byteLength);
    }
    expect(b.over).toBe(true);
    expect(b.order().slice().sort()).toEqual(ids(n));
    expect(most).toBeLessThan(PACKET);
  });

  it.each(MINI_IDS)('%s with five fits in a packet', (id) => {
    const m = MINIS[id].make(3, loadouts(5));
    const inputs = ids(5).map((i) => new MiniBot(i, 3, 'normal')).map((b) => b.think(m as never, TICK));
    expect(snapshot(m, 7, inputs, 0).byteLength).toBeLessThan(PACKET);
  });

  it('split into sides as even as they can be', () => {
    for (const n of SIZES)
      for (let seed = 0; seed < 20; seed++) {
        const right = sidesFor(seed, n).reduce((a, s) => a + s, 0);
        expect(Math.abs(n - right * 2)).toBeLessThanOrEqual(1);
      }
  });

  it('give a side that is a player short a fair chance', () => {
    for (const n of [3, 5]) {
      let won = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const m = new Tug(seed, n);
        const bots = ids(n).map((i) => new MiniBot(i, seed, 'normal'));
        while (!m.over && m.time < 200) {
          m.step(bots.map((b) => b.think(m, TICK)));
          m.events = [];
        }
        won += Number(m.sides.filter((s) => s === m.front).length * 2 < n);
      }
      expect(won).toBeGreaterThan(8);
      expect(won).toBeLessThan(32);
    }
  });

  it.each(SIZES)('%i racers each get points, a draft pick and a seat', (n) => {
    const match = new Match(n, 5);
    match.finishRace(ids(n));
    expect(match.scores()).toEqual(POINTS.slice(0, n));
    expect(MINI_POINTS.length).toBeGreaterThanOrEqual(n);
    const sync: Sync = {
      t: 'sync', phase: 'lobby', you: n - 1, difficulty: 'normal', play: 'both', target: 70, maps: [], fill: false, raceId: 1, times: ids(n).map(() => null), pickLeft: 3, spun: 0, record: null,
      seats: ids(n).map(() => ({ name: 'A', human: true })), match: new Match(n, 5).save(),
    };
    expect(checkSync(sync).seats).toHaveLength(n);
    expect(() => checkSync({ ...sync, you: n })).toThrow();
    expect(() => checkSync({ ...sync, phase: 'draft', seats: sync.seats.slice(1) })).toThrow();
  });
});
