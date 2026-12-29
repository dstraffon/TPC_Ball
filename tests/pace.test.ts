import { describe, expect, it } from 'vitest';
import { Pace, fullRatio } from '../src/render/pace';

/** Plays `n` frames that take `ms(scale)` each. */
const play = (p: Pace, n: number, ms: (scale: number) => number) => {
  for (let i = 0; i < n; i++) p.note(ms(p.scale));
};

describe('sharpness', () => {
  it('stays full on a computer that keeps up, hiccups included', () => {
    const p = new Pace();
    for (let i = 0; i < 2000; i++) p.note(i % 30 ? 16.7 : 90);
    expect(p.scale).toBe(1);
  });

  it('drops until the game runs smoothly, and no further', () => {
    const p = new Pace();
    play(p, 1200, (s) => 30 * s * s);
    expect(p.scale).toBe(0.8);
    const slower = new Pace();
    play(slower, 1200, (s) => 60 * s * s);
    expect(slower.scale).toBe(0.5);
  });

  it('comes back when fewer pixels do not help, such as under a 30 frame limit', () => {
    const p = new Pace();
    play(p, 3000, () => 33.3);
    expect(p.scale).toBe(1);
  });

  it('finds out on a screen that only shows every other frame that far fewer pixels would do', () => {
    const p = new Pace();
    // Drawing takes 28 ms when sharp, and what misses a beat waits for the next.
    play(p, 600, (s) => (28 * s * s > 16 ? 33.3 : 16.7));
    expect(p.scale).toBe(0.5);
  });

  it('tries being sharper again in a new round, but not for ever', () => {
    const p = new Pace();
    let ups = 0;
    for (let round = 0; round < 6; round++) {
      play(p, 600, (s) => 30 * s * s);
      expect(p.scale).toBe(0.8);
      if (p.fresh()) ups++;
    }
    expect(ups).toBe(1);
  });

  it('ignores the time spent in another tab', () => {
    const p = new Pace();
    play(p, 500, () => 1000);
    expect(p.scale).toBe(1);
  });

  it('starts below full on very large screens only', () => {
    expect(fullRatio(1920, 1080, 1)).toBe(1);
    expect(fullRatio(1440, 900, 2)).toBe(2);
    expect(fullRatio(2560, 1440, 1.5)).toBeCloseTo(1.22, 2);
    expect(fullRatio(3840, 2160, 1)).toBe(1);
    expect(fullRatio(800, 600, 3)).toBe(2);
  });
});
