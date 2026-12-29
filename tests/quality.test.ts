import { describe, expect, it } from 'vitest';
import { DETAIL, QUALITIES, hazeFor } from '../src/render/quality';
import { PLACES } from '../src/render/theme';

describe('graphics quality', () => {
  it('never gets heavier from one level to the next', () => {
    const [, ...levels] = QUALITIES.map((q) => DETAIL[q]);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i].ratio).toBeLessThan(levels[i - 1].ratio);
      expect(levels[i].sight).toBeLessThan(levels[i - 1].sight);
    }
  });

  it('keeps the haze of every place far enough away to read the road', () => {
    for (const { haze, name } of PLACES)
      for (const q of QUALITIES) {
        const [near, far] = hazeFor(q, haze);
        expect(far, name).toBeGreaterThanOrEqual(220);
        expect(far, name).toBeLessThanOrEqual(haze[1]);
        expect(near, name).toBeLessThan(far);
      }
  });

  it('leaves the picture as it was meant on auto and high', () => {
    for (const { haze } of PLACES) expect([hazeFor('auto', haze), hazeFor('high', haze)]).toEqual([haze, haze]);
  });
});
