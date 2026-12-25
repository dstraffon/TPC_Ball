import { Candy } from './minis/candy';
import { Eggs } from './minis/eggs';
import { Mini } from './minis/base';
import { Paint } from './minis/paint';
import { Panic } from './minis/panic';
import { Potato } from './minis/potato';
import { Skip } from './minis/skip';
import { Rng } from './rng';

export { INTRO, Mini, MiniBot, isMini } from './minis/base';

/**
 * The mini games that can come up between rounds. To add one, put its rules and
 * its bots in `minis/`, its looks in `render/minis.ts`, and a line in here.
 */
export interface MiniDef {
  name: string;
  /** The whole idea in a sentence or two, read during the countdown. */
  how: string;
  jump: boolean;
  /** What is counted, for one and for more. Leave out when the last one left wins. */
  unit?: [string, string];
  make: (seed: number) => Mini;
}
export const MINIS = {
  panic: { name: 'Color Panic', how: 'Get to the color that is called before every other tile drops. Two lives.', jump: true, make: (s) => new Panic(s) },
  potato: { name: 'Hot Potato', how: 'Whoever holds the bomb when it blows is out. Touch someone to hand it over.', jump: true, make: (s) => new Potato(s) },
  skip: { name: 'Bar Hop', how: 'Jump the sweeping bar. It speeds up and turns back without asking. Two lives.', jump: true, make: (s) => new Skip(s) },
  paint: { name: 'Paint Party', how: 'Roll over tiles to paint them. Buckets make a big splash. Most tiles wins.', jump: true, unit: ['tile', 'tiles'], make: (s) => new Paint(s) },
  candy: { name: 'Candy Rain', how: 'Grab the candy. Stars are worth three. A bomb costs you three.', jump: true, unit: ['candy', 'candies'], make: (s) => new Candy(s) },
  eggs: { name: 'Egg Heist', how: 'Bring eggs home, one at a time. Rob other nests, and ram whoever robs yours.', jump: true, unit: ['point', 'points'], make: (s) => new Eggs(s) },
} as const satisfies Record<string, MiniDef>;
export type MiniId = keyof typeof MINIS;
export const MINI_IDS = Object.keys(MINIS) as MiniId[];
export const miniDef = (id: MiniId): MiniDef => MINIS[id];

/** Which game follows a round. A match plays each one before any comes back. */
export function miniFor(seed: number, round: number): MiniId {
  const n = MINI_IDS.length;
  const lap = Math.floor((round - 1) / n);
  const bag = (k: number) => new Rng(seed + k * 5179 + 77).shuffle(MINI_IDS);
  const now = bag(lap);
  // A new lap must not open with the game the last one closed on. Only the very first bag is never touched, and one swap keeps its last game in place.
  if (lap > 0 && now[0] === bag(lap - 1)[n - 1]) [now[0], now[1]] = [now[1], now[0]];
  return now[(round - 1) % n];
}
