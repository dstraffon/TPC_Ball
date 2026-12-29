import { describe, expect, it } from 'vitest';
import { cryOf } from '../src/cries';

describe('sound bites', () => {
  it('go by the whole name, whatever its capitals', () => {
    expect(cryOf('Cow')).toMatch(/^data:audio\/mpeg;base64,/);
    expect(cryOf(' COW ')).toBe(cryOf('Cow'));
    for (const name of ['Cowboy', 'Biscuit', '', 'constructor']) expect(cryOf(name)).toBeUndefined();
  });
});
