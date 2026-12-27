import { Rng } from './rng';
import { LEVEL } from './level';
import type { Track } from './track';
import { Vec3, addScaled } from './vec';

/** An item box standing on the road. It is always in the same place, and back a few seconds after someone takes it. */
export interface Crate {
  idx: number;
  lat: number;
  p: Vec3;
}

/** Rows of boxes along the main road, and one more on a side road of each fork. */
const ROWS = 6;
/** Boxes float this far above the road. */
const HOVER = 1.3;

/** Is this a quiet bit of road: straight, whole, and with nothing in the way? */
function quiet(t: Omit<Track, 'crates'>, i: number): boolean {
  const { strip, hw } = t.samples[i];
  const { i0, i1 } = t.strips[strip];
  if (hw < 3 || i < i0 + 20 || i > i1 - 20) return false;
  for (let k = i - 16; k <= i + 14; k++) if (t.samples[k].gap || Math.abs(t.samples[k].k) > 0.025) return false;
  const near = (a: number, b: number, room: number) => i > a - room && i < b + room;
  return !(
    t.pads.some((o) => near(o.i0, o.i1, 10)) || t.holes.some((o) => near(o.i0, o.i1, 14)) || t.walls.some((o) => near(o.i, o.i, 14)) ||
    t.belts.some((o) => near(o.i0, o.i1, 8)) || t.discs.some((o) => near(o.idx, o.idx, 16)) || t.gates.some((o) => near(o.i0, o.i1, 12)) || t.hazards.some((o) => near(Math.min(o.idx, o.to), Math.max(o.idx, o.to), 10)) ||
    t.forks.some((f) => near(f.i0, f.i0 + LEVEL, 4) || near(f.i1 - LEVEL, f.i1, 4))
  );
}

export function placeCrates(t: Omit<Track, 'crates'>, seed: number): Crate[] {
  const rng = new Rng(seed ^ 0x1b0c5);
  const out: Crate[] = [];
  /** The quiet spot closest to `want`, no further off than `reach`. */
  const row = (want: number, reach: number) => {
    for (let d = 0; d <= reach; d++)
      for (const idx of [want + d, want - d]) {
        if (idx < 40 || idx > t.samples.length - 40 || !quiet(t, idx)) continue;
        const s = t.samples[idx];
        for (const side of [-1, 0, 1]) {
          const lat = side * Math.min(2.6, s.hw * 0.62);
          const p = { ...s.p };
          addScaled(p, s.r, lat);
          addScaled(p, s.n, HOVER);
          out.push({ idx, lat, p });
        }
        return;
      }
  };
  const step = (t.finishIdx - t.startIdx) / (ROWS + 0.5);
  for (let n = 0; n < ROWS; n++) row(Math.round(t.startIdx + step * (n + 0.6 + rng.range(-0.15, 0.15))), Math.floor(step * 0.4));
  for (const f of t.forks) {
    const { i0, i1 } = t.strips[rng.pick(f.ways)];
    row((i0 + i1) >> 1, (i1 - i0) >> 1);
  }
  return out;
}
