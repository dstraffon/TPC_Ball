import { describe, expect, it } from 'vitest';
import { COLORS, Style, USUAL, cleanStyle, ids, settle } from '../src/racers';

const bot = { human: false };
const person = (s: Partial<Style> | null) => ({ human: true, style: s && { ...USUAL[0], ...s } });

describe('who wears what', () => {
  it('leaves everyone in their usual look until they choose', () => {
    expect(settle([person(null), bot, bot, bot])).toEqual(USUAL.slice(0, 4));
    expect(settle([person(null), bot, bot, bot, bot])).toEqual(USUAL);
  });

  it('gives a person their pick and moves the bot that had it', () => {
    const out = settle([person({ car: 'van', hat: 'top', color: 'violet' }), bot, bot, bot]);
    expect(out[0]).toMatchObject({ car: 'van', hat: 'top', color: 'violet' });
    expect(new Set(out.map((s) => s.car)).size).toBe(4);
    expect(new Set(out.map((s) => s.hat)).size).toBe(4);
    expect(new Set(out.map((s) => s.color)).size).toBe(4);
  });

  it('never repeats a color, and the first seat keeps a contested one', () => {
    for (const color of ids(COLORS)) {
      const out = settle([person({ color }), person({ color }), bot, person({ color })]);
      expect(out[0].color).toBe(color);
      expect(new Set(out.map((s) => s.color)).size).toBe(4);
    }
    // Somebody bumped off their color does not take one that a later seat chose.
    const out = settle([person({ color: 'red' }), person({ color: 'red' }), bot, person({ color: 'amber' })]);
    expect(out[3].color).toBe('amber');
  });

  it('lets friends share a car, and gives a ball other balls to race', () => {
    expect(settle([person({ car: 'tub' }), person({ car: 'tub' }), bot, bot]).filter((s) => s.car === 'tub')).toHaveLength(2);
    expect(settle([person({ car: 'ball' }), bot, bot, bot]).every((s) => s.car === 'ball')).toBe(true);
  });

  it('repairs whatever arrives over the network', () => {
    expect(cleanStyle(undefined)).toBeNull();
    expect(cleanStyle('van')).toBeNull();
    expect(cleanStyle({ car: 'toString', hat: 7, skin: '<b>', color: 'teal' })).toEqual({ car: 'racer', hat: 'party', skin: 'star', color: 'teal' });
  });
});
