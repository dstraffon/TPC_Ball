import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot';
import { FreeDrive } from '../src/sim/free';
import { TICK, noInput } from '../src/sim/race';
import { generateTrack } from '../src/sim/track';
import { emptyLoadout } from '../src/sim/upgrades';

const drive = (seed = 5) => new FreeDrive(generateTrack(seed), emptyLoadout(), seed);

describe('free drive', () => {
  it('starts at once, and starts over at the finish instead of ending', () => {
    const race = drive();
    const bot = new Bot(0, 5, 'normal');
    const [b] = race.balls;
    race.step([noInput()]);
    expect(race.events.map((e) => e.type)).toEqual(['go']);
    let laps = 0;
    while (laps < 2 && race.time < 900) {
      race.events = [];
      race.step([bot.think(race, TICK)]);
      if (race.events.some((e) => e.type === 'lap')) laps++;
      expect(race.events.some((e) => e.type === 'finish' || e.type === 'over')).toBe(false);
    }
    expect(laps).toBe(2);
    for (let i = 0; i < 4 / TICK; i++) race.step([noInput()]);
    expect(race.over).toBe(false);
    expect(b.state).toBe('racing');
    expect(b.marks).toBe(0);
    expect(race.progress(0)).toBeLessThan(0.1);
  });

  it('goes back and on by checkpoints, and not past either end', () => {
    const race = drive();
    const [b] = race.balls;
    const { checkpoints, startIdx } = race.track;
    const wait = (s: number) => { for (let i = 0; i < s / TICK; i++) race.step([noInput()]); };
    const at = (i: number) => expect(Math.abs(b.s - i)).toBeLessThan(40);
    race.step([noInput()]);
    race.back();
    at(startIdx);
    race.skip();
    race.skip();
    at(checkpoints[1]);
    wait(2.1);
    race.back();
    expect(b.marks).toBe(2);
    race.back();
    expect(b.marks).toBe(1);
    at(checkpoints[0]);
    for (let i = 0; i < 40; i++) race.skip();
    expect(b.marks).toBe(checkpoints.length);
  });

  it('never carries anyone past a tricky bit', () => {
    const race = drive();
    const [b] = race.balls;
    race.step([noInput()]);
    for (let i = 0; i < 5; i++) {
      b.shieldT = 0;
      race.damage(b, 1e6, -1);
      while (b.state !== 'racing') race.step([noInput()]);
    }
    expect(b.marks).toBe(0);
  });
});
