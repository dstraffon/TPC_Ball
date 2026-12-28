import { describe, expect, it } from 'vitest';
import { curve, shuffled, towards } from '../src/music';
import { ENVIRONMENTS } from '../src/render/theme';
import { MINI_IDS } from '../src/sim/mini';
import { GAME_SONGS, MENU_SONGS, RACE_SONGS, SONGS } from '../src/songs';

describe('songs', () => {
  it('has one for every racecourse and every mini game', () => {
    expect(Object.keys(RACE_SONGS).sort()).toEqual(ENVIRONMENTS.flat().map((t) => t.name).sort());
    expect(Object.keys(GAME_SONGS).sort()).toEqual([...MINI_IDS].sort());
  });
  it('has a file for every song, and no files without one', () => {
    const files = Object.keys(import.meta.glob('../public/music/*')).map((f) => f.split('/').pop());
    expect(files.sort()).toEqual(Object.keys(SONGS).map((id) => `${id}.mp3`).sort());
  });
  it('plays every song somewhere', () => {
    expect(new Set([...MENU_SONGS, ...Object.values(RACE_SONGS), ...Object.values(GAME_SONGS)])).toEqual(new Set(Object.keys(SONGS)));
  });
  it('never opens the menu with the song that was on there last', () => {
    for (let i = 0; i < 100; i++) {
      const order = shuffled(MENU_SONGS, 'lightning');
      expect(order[0]).not.toBe('lightning');
      expect([...order].sort()).toEqual([...MENU_SONGS].sort());
    }
  });
});

describe('fades', () => {
  it('stop where they are going, and keep two crossing songs at an even loudness', () => {
    expect(towards(0.9, 1, 0.3)).toBe(1);
    expect(towards(0.2, 0, 0.3)).toBe(0);
    for (let f = 0; f <= 1; f += 0.1) expect(curve(f) ** 2 + curve(1 - f) ** 2).toBeCloseTo(1);
  });
});
