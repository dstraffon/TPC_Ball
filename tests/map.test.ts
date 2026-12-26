import { describe, expect, it } from 'vitest';
import { generateTrack } from '../src/sim/track';
import { planOf } from '../src/ui/map';

describe('the course map', () => {
  const tracks = [1, 2, 3, 4, 5, 6].map((seed) => generateTrack(seed));

  it('fits every course, with the start in the lower half', () => {
    for (const t of tracks) {
      const { road, ways } = planOf(t);
      for (const [x, y] of [road, ...ways].flat()) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(160);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(300);
      }
      expect(road[0][1]).toBeGreaterThanOrEqual(150);
    }
  });

  it('is not a mirror image: a right turn on the road is a right turn on the map', () => {
    for (const t of tracks) {
      const { at } = planOf(t);
      const { p, t: on, r } = t.samples[t.startIdx];
      const [x, y] = at(p);
      const [fx, fy] = at({ x: p.x + on.x, y: p.y, z: p.z + on.z });
      const [rx, ry] = at({ x: p.x + r.x, y: p.y, z: p.z + r.z });
      expect((fx - x) * (ry - y) - (fy - y) * (rx - x)).toBeGreaterThan(0);
    }
  });

  it('shows every way of a fork and leaves the shortcuts for people to find', () => {
    for (const t of tracks) expect(planOf(t).ways).toHaveLength(t.forks.flatMap((f) => f.ways).length);
  });
});
