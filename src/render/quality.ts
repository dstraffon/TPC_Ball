/** How good the picture looks against how much work it is. Each player picks their own. */
export const QUALITIES = ['auto', 'high', 'medium', 'low'] as const;
export type Quality = (typeof QUALITIES)[number];

interface Detail {
  /** The most pixels to draw for each one on the page. */
  ratio: number;
  /** Whether the sharpness may drop further on a computer that cannot keep up. */
  adapts: boolean;
  /** How far one can see, against the usual. */
  sight: number;
  /** Leaves out everything past the haze, snow and other specks in the air, and half the confetti. */
  bare: boolean;
}
export const DETAIL: Record<Quality, Detail> = {
  auto: { ratio: 2, adapts: true, sight: 1, bare: false },
  high: { ratio: 2, adapts: false, sight: 1, bare: false },
  medium: { ratio: 1.25, adapts: true, sight: 0.8, bare: false },
  low: { ratio: 0.75, adapts: true, sight: 0.6, bare: true },
};

/** Never less than this many metres, so that the road ahead can be read in time. */
const LEAST = 220;
/** Where the haze starts and where it has swallowed everything. */
export function hazeFor(q: Quality, [near, far]: readonly [number, number]): [number, number] {
  const to = Math.min(far, Math.max(LEAST, far * DETAIL[q].sight));
  return [(near * to) / far, to];
}
