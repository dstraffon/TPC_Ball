import { describe, expect, it } from 'vitest';
import { ENVIRONMENTS, PLACES, pickTheme, themesLeft } from '../src/render/theme';

const n = PLACES.length;

describe('racecourses', () => {
  it('all come up before any comes back, and no kind comes up twice in a row', () => {
    for (let seed = 1; seed < 300; seed += 7) {
      const seen = Array.from({ length: n * 3 }, (_, i) => pickTheme(seed, i + 1));
      for (let lap = 0; lap < 3; lap++) expect(new Set(seen.slice(lap * n, (lap + 1) * n))).toEqual(new Set(ENVIRONMENTS.flat()));
      for (let i = 1; i < seen.length; i++) expect(seen[i].env).not.toBe(seen[i - 1].env);
    }
  });
  it('can each be the first of a match', () => {
    expect(new Set(Array.from({ length: 500 }, (_, seed) => pickTheme(seed * 7331, 1))).size).toBe(n);
  });
  it('are the same for everyone in a match', () => {
    expect(pickTheme(12345, 6)).toBe(pickTheme(12345, 6));
  });
  it('are all on the wheel until the match has been there', () => {
    for (let seed = 1; seed < 300; seed += 7) {
      expect(themesLeft(seed, 1)).toEqual(PLACES);
      for (let round = 1; round <= n * 2; round++) {
        const left = themesLeft(seed, round);
        expect(left).toContain(pickTheme(seed, round));
        expect(left).toHaveLength(n - ((round - 1) % n));
        if (round % n !== 1) expect(left).not.toContain(pickTheme(seed, round - 1));
      }
    }
  });
  it('stay within the chosen ones, and take turns', () => {
    const maps = ['Neon City', 'Limeade Loop', 'Bubblegum Bay'];
    for (let seed = 1; seed < 300; seed += 7) {
      const seen = Array.from({ length: 12 }, (_, i) => pickTheme(seed, i + 1, maps).name);
      for (let lap = 0; lap < 4; lap++) expect(seen.slice(lap * 3, lap * 3 + 3).sort()).toEqual([...maps].sort());
      expect(themesLeft(seed, 1, maps).map((t) => t.name).sort()).toEqual([...maps].sort());
      for (let i = 1; i < 12; i++) expect(pickTheme(seed, i + 1, maps)).not.toBe(pickTheme(seed, i, maps));
      expect(pickTheme(seed, 5, ['Neon City']).name).toBe('Neon City');
    }
  });
});
