import { describe, expect, it } from 'vitest';
import { ENVIRONMENTS, pickTheme } from '../src/render/theme';

describe('environments', () => {
  it('visits every environment before any comes back, and never repeats one straight away', () => {
    for (let seed = 1; seed < 300; seed += 7) {
      const seen = Array.from({ length: ENVIRONMENTS.length * 4 }, (_, i) => pickTheme(seed, i + 1).env);
      for (let lap = 0; lap < 4; lap++) expect(new Set(seen.slice(lap * ENVIRONMENTS.length, (lap + 1) * ENVIRONMENTS.length)).size).toBe(ENVIRONMENTS.length);
      for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    }
  });
  it('gives the same answer to everyone in a match', () => {
    expect(pickTheme(12345, 6)).toBe(pickTheme(12345, 6));
  });
});
